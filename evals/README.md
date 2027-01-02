# Accuracy eval (evals)

Measures how well the extraction pipeline reads a tenancy packet into the 38
DLD new-contract fields, field by field, and separates OCR misses from
extraction misses so the next fix is chosen from evidence.

`evals/` holds only synthetic packets and scoring code. Real packets and their
answers live outside git (see "Real packets" below).

## What is measured

The field list is the 38 flat field names of
`docs/llamacloud/dld-new-contract.extract.json` (`tenant_name_en`,
`emirates_id`, `start_date`, `rent_amount`, ...). For every packet and every
field the truth file says either:

- a value: a correct extractor must return exactly this after normalisation, or
- `null`: no document in the packet prints this field, so a correct extractor
  must return nothing.

A value returned where the truth is `null` is a false positive: the failure that
breaks operator trust, because a blank field invites a check and an invented
one does not.

## Files

```
evals/
  packets.json           committed manifest of synthetic packets
  packets/<id>/*.pdf     synthetic PDFs (text layer, except syn-002 which is a
                         rotated raster scan) + truth.json
  score.py               scorer (this is the only code that reads results)
  truth_template.py      writes an empty 38-field truth file for a new packet
  local/                 NOT COMMITTED: real packets + their truth
  results/               NOT COMMITTED: runner output (contains extracted values)
tests/test_eval_score.py normalisers and scoring pinned by pytest
scripts/make_synthetic_packets.py regenerates evals/packets/ deterministically
web/src/eval/EvalRunner.tsx   browser runner, dev server only, at /eval
```

## Truth format (`quick-ejari-eval/truth@1`)

```json
{
  "schema": "quick-ejari-eval/truth@1",
  "packet": "syn-001-clean",
  "kind": "synthetic",
  "doc_class": "new_tenancy",
  "files": ["contract.pdf", "passport.pdf", "..."],
  "fields": {
    "tenant_name_en": {"value": "Mohammed Saeed AlMansoori", "doc": "contract.pdf",
                        "also_printed": ["Mohammad Saeed Al Mansoori"]},
    "eid_expiry_date": {"value": "2028-05-14", "doc": "eid.pdf", "conflict": "2028-06-30"},
    "dewa_premise_number": {"value": null, "why": "only a 10-digit DEWA account number is printed"}
  }
}
```

- `value` is a string, a number (only `rent_amount`, `count_of_payments`) or
  `null`. Dates are ISO `YYYY-MM-DD`: what a correct extractor must return, not
  what is printed.
- `conflict` is another value printed in the packet that a non-authoritative
  document carries. Returning it is scored `wrong_source`.
- `also_printed` lists other spellings of the same value (name transliterations
  between documents). Returning one is scored `near`, not a hit.
- `why` explains a deliberate `null`.

## Ground-truth policy

Authority decides which document's value is the truth when documents disagree:

| Fields | Authority |
|---|---|
| lease, property, tenant contact, licence | signed contract |
| `emirates_id`, `eid_expiry_date` | Emirates ID card |
| `passport_no`, `passport_expiry_date`, `passport_issuing_country` | passport |

A field is `null` when no document prints it, or when the only printed
candidate is a different thing: a 10-digit DEWA account number is not a 9-digit
premise number, and a printed telephone number is not a tenant number. Do not
fill a truth file from what an extractor returned; annotate from the papers.

## Normalisation (evals/score.py)

Exact match after: NFC, whitespace collapse, casefold, and light Arabic folding
(tatweel and harakat removed, alef hamza/madda to alef, alef maqsura to yeh).
Plus field classes: dates parsed to ISO from `YYYY-MM-DD`, `DD-MM-YYYY`,
`DD/MM/YYYY` and `DD-Mon-YYYY`; `rent_amount` and `count_of_payments` compared
as numbers (currency word, commas dropped); `emirates_id` and `mobile_no`
compared as digits only (Arabic-Indic digits folded); `floor` compared
numerically so `4.0` equals `4`; every other field as folded text. Arabic-Indic
digits in text fields such as `po_box` stay as printed and are not folded.

## Running

### Browser pipeline (PP-OCRv6 by default)

1. Start the dev server: `cd web && npx vite --port 4188 --host 127.0.0.1`
2. Open `http://127.0.0.1:4188/eval` (or `?model=pp-ocrv5-ar` / `?model=tesseract7`).
   Every packet in the manifest is rasterized by the real worker, OCR'd with
   the real engine and passed through `web/src/ocr/extract.ts`.
3. Results are POSTed to the dev middleware after every packet and written to
   `evals/results/browser_<model>.json`.
4. Score: `.venv/Scripts/python.exe evals/score.py --provider browser --detail`

The page is dev-only: `import.meta.env.DEV` gates the route and a production
build emits no eval chunk. The dev middleware (`vite.config.ts`) serves packets
read from disk and writes results; it is not part of the build.

Do not call `js()` on the page while OCR runs: the OCR runs on the main thread,
and the CDP evaluate times out while it is busy. Watch the result file instead.

### Real packets (local only)

Real tenant packets never enter the repo. Register them in
`evals/local/packets.json` (gitignored) with absolute file paths:

```json
{"packets": [{
  "id": "real-dt1213",
  "kind": "real",
  "doc_class": "new_tenancy",
  "truth": "evals/local/real-dt1213.truth.json",
  "files": [{"name": "contract.pdf", "path": "C:/Users/.../DT 1213 ... Signed TC.pdf"}],
  "expect_doc_types": [{"file": "contract.pdf", "doc_type": "TENANCY_CONTRACT"}]
}]}
```

`python evals/truth_template.py real-dt1213` writes the empty truth file; fill
it from the papers, on this machine only. The dev server reads the absolute
paths from this manifest, so the browser runner works on them unchanged. The
truth, the packet files and the results all stay on this machine: do not paste
their values into a chat, a PR or an issue, and do not upload them to a cloud
model to benchmark it (the operator's own consent-ticked production run is the
only route a real packet may take off the machine).

### LlamaCloud (or any other provider)

A provider result is one JSON file in `evals/results/` shaped as
`quick-ejari-eval/result@1`:

```json
{"schema": "quick-ejari-eval/result@1", "provider": "llamacloud", "model": "agentic",
 "packets": [{"id": "syn-001-clean", "fields": {"tenant_name_en": "...", "emirates_id": null}}]}
```

`fields` uses the same 38 flat names. Run it on the synthetic packets only until
an approved operator deliberately runs a real one. `score.py --provider llamacloud`
scores it the same way; attribution columns stay empty because the provider does
not expose OCR text.

## Reading the output

- `exact hits / printed-truth fields`: strict per-field accuracy.
- `OCR text contains N/M`: how many printed truth values appear verbatim in the
  OCR lines. When this is high and hits are low, the failure is the extractor,
  not the recogniser, and fine-tuning the recogniser would not move the number.
- `extract/ocr miss` per field: of the misses, how many had the value in the OCR
  text (extraction miss) and how many did not (recognition miss).
- `DOCUMENT TYPE CLASSIFICATION`: expected vs classified type per page. A
  contract read as a passport loses every lease field at once.
- False positives: values returned where truth is `null`.

## Baseline, 2 Jan 2027

7 synthetic packets, 31 pages, browser PP-OCRv6 tiny, `scale: 1.25`, max 4 pages
per file, via `web/src/eval/EvalRunner.tsx`:

- printed-truth fields 218, exact hits 19 (8.7%), expected-blank fields 48, kept
  blank 48 (0 false positives).
- OCR text contains 209/218 (95.9%) printed truth values. The 9 misses: the 7
  Arabic tenant names (PP-OCRv6 tiny has no Arabic recogniser) and the two
  Arabic-Indic / split-line fields.
- Document type: 19/31 pages. All 6 individual contracts were labelled
  `PASSPORT` (the word "Passport" appears three times on a contract, more than
  "Tenancy"), and all 6 residence visas were labelled `PASSPORT`. The one
  contract that classified correctly was the company contract, which prints no
  passport lines.
- Every lease field (`start_date`, `end_date`, `grace_*`, `rent_amount`, ...)
  was missing on those 6 contracts because extraction only runs for
  `TENANCY_CONTRACT`; the values were in the OCR text.
- `passport_expiry_date` 0/6: the misclassified contract emits an `expiry_date`
  (the EID expiry) that wins the first-wins mapping before the passport page.
- `rent_amount` on the company contract returned `66320`, the tail of
  "Property Rent Approval Number: RAN-66320".

The bottleneck is extraction and classification, not recognition. Re-run both
models after any change to `web/src/ocr/extract.ts` and record the numbers here.

### PP-OCRv5 mobile rec (Arabic): spot check, not a full baseline

`?model=pp-ocrv5-ar` swaps the recogniser for the Arabic fine-tune and keeps
the v6 detector. Both attempts stalled after 2 to 3 packets (root cause not
established; suspected ORT wasm memory growth with that model), so its full
7-packet numbers are unmeasured. On the 3 packets that finished:

- Latin OCR text read falls to 39/102 printed values (38.2%) against 95.9% for
  PP-OCRv6: the Arabic recogniser garbles English lines.
- The Arabic tenant name is recognised, but emitted in visual (left-to-right)
  order, e.g. `يلوصتملا ذيعس تمحم` for `محمد سعيد المنصوري` (reversed whole-line,
  with a few character confusions). Exact match scores 0/3; a bidi/order fix is
  the missing step, not a better model.

One engine is resident per run, so a per-script recogniser needs script routing
per line or per page before either model can be judged on Arabic names.
