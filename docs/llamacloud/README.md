# LlamaCloud extraction for the DLD bulk templates

Configuration and pipeline specification for the LlamaCloud stage of quick-ejari. Read
this before wiring any code to the two JSON files in this directory.

Scope of this directory:

- `dld-new-contract.extract.json`: Extract configuration for one row of
  `create_contract_template-v2.xls`.
- `dld-termination.extract.json`: Extract configuration for one row of
  `terminate_contract_template-v2.xls`.
- this file: the stage order, the document classes, how a class selects a config, and
  the retention obligations.

Nothing here has been executed against LlamaCloud. No API key exists in this
environment and the service was not reachable while these files were written. Every
API detail below carries a status of either "documented" or "to confirm with a key";
section 8 lists everything in the second group. Nothing in this directory is a claim
that the pipeline has been run.

## 1. Stage order

Three stages, always in this order, one document packet at a time:

```
packet (N PDFs) -> Classify -> Parse (fast) -> Extract (turbo) -> local record
```

### 1.1 Classify

Receives: the packet as a whole, that is the uploaded files belonging to one tenancy,
in the operator's original order, with the primary document first (the file the
operator dropped onto the form).

Classify is a rules comparison, not a free choice. The rules are evaluated in order
and the first satisfied rule wins:

| Order | Rule | Resulting class |
|---|---|---|
| 1 | A page carries a termination, cancellation or eviction instrument (termination notice, mutual cancellation addendum, rental committee or court decision) that names an existing Ejari contract number | `termination` |
| 2 | A page carries the unified tenancy contract form (bilingual, "TENANCY CONTRACT") or a signed lease with a contract period | `new_tenancy` |
| 3 | Neither is present, or the packet is identity documents only | `unknown` |

Returns: `{ class, confidence, secondary_classes[], evidence_pages[] }`. A packet may
satisfy rules 1 and 2 at once, which is the normal renewal case where a new tenancy is
registered against a prior tenancy being terminated. That packet is dual: the primary
class is `new_tenancy` and `termination` is listed in `secondary_classes`. Both configs
then run over the same parse, and the two outputs feed two separate workbook rows. The
first-match order above decides every single-class packet. `unknown` produces no
extraction at all: the row is routed to the operator with the reason recorded. Never
run an extract config against a packet whose class is `unknown`, and never let the
classifier pick a class from the operator's form state; the class must come from the
documents.

The classifier must not read values out of the packet. It labels the packet and cites
the pages it used; the values themselves come from Extract, once, so there is a single
source of field values.

### 1.2 Parse

Receives: the file ids from the classify step, parse tier `fast`, the full page range
and the page markers enabled.

Returns: per page, the parsed markdown or text, the 1-based `page_number`, and the
document's metadata. Two consequences matter downstream:

- The `page` member of every extracted field envelope refers to this parse's page
  numbering, so parse the packet as one document set and keep the page numbers. A
  re-parse that renumbers pages invalidates every `page` value already stored.
- Extract sees only the parse output. Text that Parse drops cannot be recovered by
  Extract, so a field that comes back null on a text-layer PDF is a parse problem or
  a prompt problem, and the two must be told apart before the prompt is changed.

### 1.3 Extract, Turbo tier

Receives: the parse job, the `data_schema` from the selected config, that config's
`system_prompt` and `field_prompts`, `extraction_target: per_doc`, and citation
output enabled.

Returns: one JSON object per document in the packet, shaped by `data_schema`. Every
leaf is a five-member envelope:

| Member | Meaning |
|---|---|
| `value` | the value in the declared type, or null |
| `evidence` | the printed text it was read from, quoted in the source script and digits |
| `source_document` | file name the value came from |
| `page` | 1-based page in that document |
| `confidence` | 0 to 1, per field, the extractor's own certainty |

Requiring evidence per field is deliberate: the operator reviews rows, and a reviewer
cannot verify a value without the text it came from. It also makes a fabricated value
visible, because the quoted text is missing from the page.

`per_doc` means a multi-PDF packet yields several partial objects. Merge them before
writing a row:

1. For each field path, take the non-null value with the highest `confidence`.
2. Break a tie by document authority: identity fields from the passport or the
   Emirates ID, contract fields from the signed contract, and move-in or move-out
   fields from the DEWA document. The envelope already records `source_document`, so
   the merge keeps its citation.
3. Never concatenate two values into one field and never average a numeric field.
4. If two sources disagree, keep the authoritative one and carry the other into the
   review file as a conflict, not into the workbook.
5. A field that is null in every document stays null. That is a finding, not a gap to
   fill.

## 2. Config selection

Selection is by document class, and only by document class:

| Document class | Config | Template | Fields | Template columns covered |
|---|---|---|---|---|
| `new_tenancy` | `dld-new-contract.extract.json` | `create_contract_template-v2.xls` | 38 | 29 of 34 |
| `termination` | `dld-termination.extract.json` | `terminate_contract_template-v2.xls` | 11 | 6 of 8 |
| `unknown` | none | none | 0 | 0 |

The columns that are not extraction fields are all derivations: on the new-contract
template, `SN` (write-time sequence) plus the four code columns I, M, P and AE, which
come from the workbook's lookup sheets; on the termination template, `SN` plus the
termination code in E, which comes from the reason. Sections 4 and 5 map every column.

Both files share one wrapper shape, so the caller has one code path:

```json
{
  "config_version": "1.0.0",
  "name": "dld-new-contract",
  "document_class": "new_tenancy",
  "target_template": { "file": "...", "sheet": "Sheet1", "columns": 34,
                       "header_row_excel": 5, "first_data_row_excel": 7 },
  "field_count": 38,
  "template_columns_covered": 29,
  "template_columns_derived_at_export": [ "..." ],
  "llamacloud": {
    "extraction_target": "per_doc",
    "tier": "turbo",
    "parse_tier": "fast",
    "citation_options": { "enabled": true },
    "system_prompt": "...",
    "field_prompts": { "tenant.nationality": "..." }
  },
  "data_schema": { "type": "object", "properties": { ... } }
}
```

The `llamacloud` object maps onto the extraction request `configuration`; `data_schema`
goes in as `configuration.data_schema`. The wrapper keys outside `llamacloud` and
`data_schema` are repo metadata for the exporter and are not sent.

`required` is deliberately absent at every level. Every leaf is nullable, and a
mandatory-column check belongs in the exporter, where it can be reported per column
with the DLD template's own labels. A provider-side required field would turn a blank
column into a failed job, which hides the finding the operator needs.

## 3. Field policy

The policy lives in each config's `system_prompt`, and both files repeat it so neither
depends on the other. The rules, in the order the prompt applies them:

1. Null beats a guess. A value that is not literally printed is null, with the rest of
   the envelope null. Never a placeholder, a zero, today's date, or a value carried
   over from a neighbouring field.
2. One printed field, one value. No assembling, no concatenation, no completion of a
   partly printed value.
3. No digit normalisation. Arabic-Indic digits, grouping separators and spacing stay
   as printed. Dates are the single exception, because the schema requires ISO 8601;
   the printed form must appear in `evidence` so a human can check the conversion.
4. No expanding abbreviations and no transliteration between scripts. A Latin-script
   field is null when the packet prints the name in Arabic only.
5. Dates are `YYYY-MM-DD` or null. The exporter renders `dd-mmm-yyyy` for DLD; no
   stage before it writes a display format.
6. DLD codes are not extraction fields. Nationality code, issuer code, licence state
   code, shell-and-core code and termination code are all derived at export from the
   workbook's lookup sheets, so the extractor never has an opportunity to invent one.
7. Conflicts resolve by document authority, and the losing value is kept in the
   review file.
8. `confidence` is per field and per field only. Handwriting, stamps, rotated scans and
   cross-page matches cap it at 0.5.

Suggested handling of `confidence` in the exporter, to be tuned against real runs:
0.85 and above fills silently, 0.6 to 0.85 fills with a review flag, below 0.6 fills
with a review flag and appears first in the review queue. Any null in a column the DLD
template marks mandatory blocks the row rather than failing the batch.

## 4. New-contract schema, field by field

38 fields in five groups. `value` types: 26 strings, 9 ISO dates, 1 integer, 1 number,
and 1 enumerated Yes/No (`shell_and_core`).

- `tenant` (9): `tenant_name_en`, `tenant_name_ar`, `tenant_number`, `nationality`,
  `date_of_birth`, `mobile_no`, `email`, `po_box`, `visa_no`
- `identity` (5): `emirates_id`, `eid_expiry_date`, `passport_no`,
  `passport_expiry_date`, `passport_issuing_country`
- `lease` (12): `contract_number`, `start_date`, `end_date`, `grace_start_date`,
  `grace_end_date`, `count_of_payments`, `rent_amount`, `contract_reference_number`,
  `shell_and_core`, `move_in_date`, `move_out_date`, `move_out_contract_number`
- `property` (9): `owner_number`, `property_rent_approval_number`,
  `property_reference_number`, `community`, `building_name`, `property_type`,
  `property_sub_type`, `floor`, `dewa_premise_number`
- `licence` (3): `licence_issuer`, `trade_licence_no`, `licence_state`

Nine of the 38 carry no DLD column and exist for review or validation only:
`contract_number` (prior-Ejari sequencing), `passport_expiry_date` and
`passport_issuing_country` (identity checks), and `community`, `building_name`,
`property_type`, `property_sub_type`, `floor`, `dewa_premise_number` (the DLD lookup
lists, which the new-contract template does not have columns for, plus the DEWA
premises rule: nine digits, and a ten-digit account number is not a premises number).

Column coverage, `create_contract_template-v2.xls`:

| Col | Header | Field | Status |
|---|---|---|---|
| A | SN | none | derived: exporter sequence |
| B | Owner No. | `property.owner_number` | extracted |
| C | Property Rent Approval Number | `property.property_rent_approval_number` | extracted |
| D | Property Reference Number | `property.property_reference_number` | extracted |
| E | Tenant Name (EN) | `tenant.tenant_name_en` | extracted |
| F | Tenant Name (AR) | `tenant.tenant_name_ar` | extracted |
| G | Tenant Number | `tenant.tenant_number` | extracted |
| H | Nationality | `tenant.nationality` | extracted |
| I | Nationality Code | none | derived: Countries to Nationality Code lookup |
| J | Passport No | `identity.passport_no` | extracted |
| K | Emirates ID | `identity.emirates_id` | extracted |
| L | License Issuer | `licence.licence_issuer` | extracted |
| M | License Issuer Code | none | derived: Issuer to Issuer Code lookup |
| N | Trade.L.No | `licence.trade_licence_no` | extracted |
| O | License State | `licence.licence_state` | extracted |
| P | License State Code | none | derived: Initial Approval 0, License 1 |
| Q | Mobile No | `tenant.mobile_no` | extracted |
| R | Visa No | `tenant.visa_no` | extracted |
| S | P.O. Box | `tenant.po_box` | extracted |
| T | Email | `tenant.email` | extracted |
| U | Date of Birth | `tenant.date_of_birth` | extracted |
| V | EID Expiry Date | `identity.eid_expiry_date` | extracted |
| W | Start Date | `lease.start_date` | extracted |
| X | End Date | `lease.end_date` | extracted |
| Y | Grace Starting Date | `lease.grace_start_date` | extracted |
| Z | Grace Ending Date | `lease.grace_end_date` | extracted |
| AA | Count of Payments | `lease.count_of_payments` | extracted |
| AB | Rent Amount | `lease.rent_amount` | extracted |
| AC | Contract Reference Number | `lease.contract_reference_number` | extracted |
| AD | Shell and Core Properties (Yes/No) | `lease.shell_and_core` | extracted |
| AE | Code | none | derived: shell and core, Yes 1 No 0 |
| AF | Move-In Date | `lease.move_in_date` | extracted |
| AG | Move-Out Date | `lease.move_out_date` | extracted |
| AH | Move-Out Contract Number | `lease.move_out_contract_number` | extracted |

## 5. Termination schema, field by field

11 fields in two groups:

- `contract` (6): `contract_number`, `pms_reference_number`, `tenant_number`,
  `termination_reason`, `reason_description`, `termination_date`
- `verify` (5): `tenant_name_en`, `tenant_name_ar`, `emirates_id`, `passport_no`,
  `property_reference_number`

`termination_reason` is one of the two enumerated values in the pair of schemas, the
other being `lease.shell_and_core` with `Yes`, `No` and null. Its `enum` is the
seven DLD reasons plus null: `By the owner`, `By the tenant`, `By the trial court`,
`Case`, `Maintenance of the building`, `Demolished`, `Others`. The prompt requires the
reason to map to exactly one of the seven; where the wording does not map cleanly, the
reason is null, the wording goes into `reason_description`, and the evidence says a
human must choose the code. Choosing `Others` to avoid a null is explicitly forbidden,
because it changes the code written into the workbook.

`contract_number` is the number of the tenancy being cancelled, not the new one and
not the PMS reference. This is the field an operator gets wrong, so the prompt and its
`field_prompts` entry both say it.

Column coverage, `terminate_contract_template-v2.xls`:

| Col | Header | Field | Status |
|---|---|---|---|
| A | SN | none | derived: exporter sequence |
| B | Contract Number | `contract.contract_number` | extracted |
| C | PMS reference number | `contract.pms_reference_number` | extracted |
| D | Tenant Number | `contract.tenant_number` | extracted |
| E | Termination Code | none | derived: reason to code, 1 to 6 and -1 for Others |
| F | Termination Reason | `contract.termination_reason` | extracted |
| G | Reason Description | `contract.reason_description` | extracted |
| H | Termination Date | `contract.termination_date` | extracted |

## 6. Retention and deletion

The packets are real tenant documents: passports, Emirates IDs, signed contracts. Once
a packet is uploaded to the LlamaCloud project it exists in a third-party store, so
deletion is part of processing, not housekeeping.

Obligations:

1. Every file uploaded during a run is deleted after processing that packet, in the
   same run, once the extraction result has been persisted to the local record.
2. Keep the uploaded file ids in a list that outlives the request handler, and delete
   from that list in a `finally` block. A run must never end with an untracked upload,
   including when classify or extract throws.
3. A failed delete is a failed job. Do not mark the row exported, retry the delete, and
   surface the file id to the operator. Leaving the row exported with the file still
   stored is the worst outcome of the three.
4. Do not rely on project-level retention settings or an expiry window as the control.
   They are a backstop; the API delete is the policy.
5. The extraction job's own artifacts are also in scope: retrieve the result, then
   delete the job if the API exposes a delete for it.
6. Evidence strings and source text are personal data. Keep them in the local review
   file only. Never log them, never send them to telemetry, never paste them into a
   chat or an issue.

Delete call, per file, documented from the public API reference and NOT yet executed
here:

```bash
curl -X DELETE "https://api.cloud.llamaindex.ai/api/v1/files/${FILE_ID}" \
  -H "Authorization: Bearer ${LLAMA_CLOUD_API_KEY}"
```

Success is 200 with the deleted file object; 404 means the file is already gone and is
treated as success. Anything else is a retryable failure.

Confirm the delete by reading the file back and expecting 404:

```bash
curl -s -o /dev/null -w '%{http_code}\n' \
  -H "Authorization: Bearer ${LLAMA_CLOUD_API_KEY}" \
  "https://api.cloud.llamaindex.ai/api/v1/files/${FILE_ID}"
```

SDK equivalent, same call:

```python
from llama_cloud import LlamaCloud

client = LlamaCloud(api_key=os.environ["LLAMA_CLOUD_API_KEY"])
client.files.delete(file_id=file_id)
```

This needs a real API key to verify. Until someone runs it against a live project,
treat the path, the status codes and the SDK method name as unconfirmed, and do not
report the retention obligation as met on the strength of code review alone. Verify in
this order: upload one synthetic file, delete it, read it back expecting 404, then
check the project file list in the console shows nothing left.

## 7. Validation performed on these files

Both files parse as JSON, and their column coverage is complete:

```bash
python -c "import json;json.load(open('docs/llamacloud/dld-new-contract.extract.json'))"
python -c "import json;json.load(open('docs/llamacloud/dld-termination.extract.json'))"
```

Beyond syntax, these were checked: every leaf carries the five-member envelope; every
`value` type is nullable; every date leaf carries `format: date` and the `YYYY-MM-DD`
pattern; the termination reason enum has the seven DLD reasons and null, and the
shell-and-core enum has `Yes`, `No` and null; every one of
the 34 and 8 template columns is either an extracted field or a documented derivation;
and both files are pure ASCII with no em dashes.

Not checked, because it needs a live key: that LlamaCloud accepts the schema shape, the
`turbo` tier string, the `per_doc` behaviour on a multi-file packet, and the delete
call. Section 8 lists these.

## 8. To confirm with a real key

1. `tier`: `"turbo"` is the console name. The request body's tier enum string must be
   confirmed against the live reference before wiring; if the accepted value differs,
   change it in one place, the `llamacloud.tier` member of both configs.
2. `extraction_target: per_doc`: confirm that a multi-file packet returns one object per
   file and not a single merged object. If it merges, section 1.3's merge step becomes
   a no-op and `source_document` carries the whole burden of provenance.
3. Classify endpoint: the classify surface is versioned separately from parse and
   extract. Confirm the path and the rule payload shape on the first run.
4. `DELETE /api/v1/files/{file_id}` and the 404 read-back, per section 6.
5. Whether extraction job artifacts need an explicit delete or expire on their own.
6. Whether the extractor honours `format: date` and the pattern, or only the prompt.
   If it honours neither, the exporter's date parser is the only guard.
