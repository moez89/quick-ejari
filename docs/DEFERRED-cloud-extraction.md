# Cloud extraction: transport fix (done), escalation and classify (parked)

Status: the 413 transport fix shipped on 2026-12-27 in #26. Escalation, classify
and split remain parked by Moez. Read this before changing the cloud path.

## What the transport fix changed

The browser now fits a run through the platform body limit instead of failing at
the edge:

- `web/src/ocr/resize.ts` re-encodes a page that is too large, longest edge 2800px,
  quality stepped down only when the bytes require it.
- `web/src/ocr/batch.ts` packs pages into requests against a 3.4 MB budget measured
  on base64 length, which is what the platform weighs, and flags a page that cannot
  fit alone.
- `web/src/ocr/llamacloud.ts` sends up to two requests in flight, renumbers pages to
  the whole run, merges fields in document order, keeps partial results with named
  warnings, and reports deletion as unconfirmed when any request failed.
- `api/extract-llamacloud.mjs` enforces the same budget on base64 length, so a client
  bug returns JSON rather than a platform error page.

Verified on production: a 2.7 MB three page payload reached the handler, a 3.6 MB
payload returned a JSON 413 naming the limit, and a real two page run completed with
deletion confirmed. Client-side batching, merging and the partial failure path are
covered by `web/src/ocr/llamacloud.batch.test.ts` against a stubbed transport. The
browser click-through was NOT verified: the browser backend returned 402 that day, so
the resize path in particular has no execution evidence yet.

## Fix order agreed with Moez

1. **Per-page upload.** One page per request, up to about 2.5 MB, several in
   flight. Each call stays under the platform limit and HD pages stay HD. A 50
   page file becomes possible: 8 pages is a code cap, 50 is a transport problem.
2. **Evidence-based escalation.** Run agentic for every page, then re-run only
   the pages whose fields came back blank or low confidence at agentic plus, and
   show that on the review screen ("page 4 re-read at the high-effort tier because
   the Emirates ID came back empty"). Spend the expensive tier on the page that
   failed, not on every page.
3. **Classify and split, only if the product changes.** Not now.

## Measured and published rates (2026-12-27)

Credits, from the LlamaParse pricing page, and confirmed against our own probes
(25 credits measured for a one page agentic extract, 8 for cost-effective):

| Service | Credits per page |
|---|---|
| Extract, cost-effective | 5 + 3 parse = 8 |
| Extract, agentic | 15 + 10 parse = 25 |
| Extract, agentic plus | 50 + 10 parse = 60 |
| Classify, multimodal | 2 + 1 = 3 |
| Split, default | 3 + 1 = 4 |

Credit price: $1.25 per 1,000 pay as you go, $1.00 per 1,000 on Pro. Pay as you go
includes 10,000 credits a month, so a single 50 page run costs nothing in cash
while that quota is unspent.

An 8 page lease packet: 200 credits agentic ($0.25), 256 with classify and split
($0.32), 270 with two pages escalated to agentic plus ($0.34). The routing
decision is about correctness, not cost, because the spread is cents.

## Why classify and split are parked

- **The schema already classifies.** `docs/llamacloud/dld-new-contract.extract.json`
  covers `tenant.*`, `identity.*`, `lease.*`, `property.*` and `licence.*` in one
  call, and returns `source_document`, `page`, `evidence` and `confidence` per
  field. A classify pass in front of that repeats what extraction reports.
- **It cannot route tiers.** An extract job runs at one tier per file, so a
  classification does not change what the expensive pages cost.
- **Split solves a case the product excludes.** Split separates a merged PDF into
  several documents, which protects against fields bleeding between leases. Intake
  is one lease per batch, so that risk is designed out. Split becomes worth its 4
  credits a page only if merged multi-lease uploads are introduced.

## Also parked

- `QE_LLAMA_TIER` is `cost_effective` in production. The escalated design above
  assumes agentic as the baseline tier; switch only together with step 2, because
  cost-effective is known to drop a 15 digit Emirates ID that its own evidence text
  quoted.
- LlamaCloud credentials are Production only. `vercel env add NAME preview`
  refuses stdin and demands `--value`, which would put the key in shell history,
  so preview deployments report `llamacloud: false` and that is expected.
