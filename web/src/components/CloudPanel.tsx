import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Cloud, Loader2, ShieldAlert } from 'lucide-react';
import { rasterizeFile } from '../ocr/client';
import { blobToBase64, cloudStatus, extractWithGemini, CloudExtraction } from '../ocr/cloud';
import { extractWithLlamaCloud } from '../ocr/llamacloud';
import { shrinkToBytes } from '../ocr/resize';
import { MAX_PAGE_BYTES } from '../ocr/batch';
import { EjariContractDraft } from '../types/ejari';
import type { ApplyMeta } from './DocumentIntake';
import { toIso } from '../utils/dates';

/** Cloud field -> contract field. Anything not listed is shown but not applied. */
const CLOUD_MAP: Record<string, { field: keyof EjariContractDraft; numeric?: boolean }> = {
  emirates_id: { field: 'tenantEmiratesId' },
  eid_expiry_date: { field: 'tenantEmiratesIdExpiry' },
  passport_no: { field: 'tenantPassportNumber' },
  visa_expiry_date: { field: 'tenantVisaExpiry' },
  nationality: { field: 'tenantCountry' },
  tenant_name_en: { field: 'tenantNameContract' },
  start_date: { field: 'startDate' },
  end_date: { field: 'endDate' },
  annual_rent: { field: 'annualRent', numeric: true },
  contract_value: { field: 'actualContractValue', numeric: true },
  security_deposit: { field: 'securityDeposit', numeric: true },
  payment_count: { field: 'declaredPaymentCount', numeric: true },
  dewa_premise_number: { field: 'dewaPremiseNumber' },
  community: { field: 'community' },
  property_type: { field: 'propertyType' },
  property_sub_type: { field: 'propertySubType' },
  floor: { field: 'floorLevel' },
  // LlamaCloud returns these and they are real template columns.
  tenant_number: { field: 'tenantNumber' },
  owner_number: { field: 'ownerNumber' },
  property_reference_number: { field: 'propertyReferenceNumber' },
  rent_approval_number: { field: 'propertyRentApprovalNumber' },
  trade_licence_no: { field: 'tenantTradeLicenseNumber' },
};

const MAX_PAGES = 6;

export default function CloudPanel({
  model,
  modelLabel,
  onApply,
}: {
  model: string;
  modelLabel: string;
  onApply: (patch: Partial<EjariContractDraft>, meta: ApplyMeta) => void;
}) {
  const isLlama = model === 'cloud:llamacloud';
  const [available, setAvailable] = useState<boolean | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<CloudExtraction | null>(null);
  const [error, setError] = useState('');
  const [applied, setApplied] = useState('');
  const [reduced, setReduced] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);

  useEffect(() => {
    let alive = true;
    void cloudStatus().then((s) => { if (alive) setAvailable(isLlama ? s.llamacloud : s.gemini); });
    return () => { alive = false; };
  }, [isLlama]);

  const rows = useMemo(() => {
    if (!result) return [];
    return Object.entries(result)
      .filter(([k, v]) => !k.startsWith('_') && k !== 'evidence' && k !== 'notes' && v !== null && v !== undefined && v !== '')
      .map(([k, v]) => ({
        key: k,
        value: Array.isArray(v) ? v.join(', ') : String(v),
        evidence: (result.evidence ?? []).find((e) => e.field === k)?.source_text ?? '',
        page: (result.evidence ?? []).find((e) => e.field === k)?.page,
        mapped: Boolean(CLOUD_MAP[k]),
      }));
  }, [result]);

  const run = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    if (!consent) {
      setError('Tick the consent box first. Nothing is sent without it.');
      return;
    }
    setError('');
    setResult(null);
    setApplied('');
    setReduced('');
    setWarnings([]);
    setBusy('Rasterizing pages in this tab');
    try {
      // Collect blobs first: rasterizeFile resolves after the worker finishes,
      // so converting to base64 inside its callback races the loop.
      const blobs: Blob[] = [];
      for (const file of Array.from(files)) {
        if (blobs.length >= MAX_PAGES) break;
        await rasterizeFile(file, { maxPages: MAX_PAGES - blobs.length, scale: 1.4 }, (p) => {
          if (blobs.length < MAX_PAGES) blobs.push(p.blob);
        });
      }
      const pages: Array<{ dataB64: string; mime: string }> = [];
      let reduced = 0;
      for (const blob of blobs) {
        // A phone photo is bigger than one request can carry, so it is reduced here
        // rather than failing at the platform edge with a 413 and no explanation.
        const fitted = await shrinkToBytes(blob, MAX_PAGE_BYTES);
        if (fitted.reencoded) reduced += 1;
        pages.push({ dataB64: await blobToBase64(fitted.blob), mime: fitted.blob.type || 'image/jpeg' });
      }
      if (reduced > 0) {
        setReduced(`${reduced} page${reduced === 1 ? '' : 's'} were reduced in size to fit a request.`);
      }
      if (pages.length === 0) {
        setError('No pages were produced from those files.');
        setBusy(null);
        return;
      }
      setBusy(`Sending ${pages.length} page${pages.length === 1 ? '' : 's'} to ${modelLabel}`);
      if (isLlama) {
        const out = await extractWithLlamaCloud(pages, 'new', (doneBatch, totalBatches) =>
          setBusy(`Reading with ${modelLabel}: request ${doneBatch} of ${totalBatches}`),
        );
        setResult(out.extraction);
        setWarnings(out.warnings);
        setApplied(
          out.deletion.verified
            ? `${pages.length} page(s) in ${out.batches} request(s). Files deleted and confirmed gone (${out.deletion.files.length}).`
            : `Warning: ${out.deletion.files.filter((f) => !f.verified).length} uploaded file(s) could not be confirmed deleted.`,
        );
      } else {
        setResult(await extractWithGemini(pages));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const applyAll = () => {
    if (!result) return;
    const patch: Partial<EjariContractDraft> = {};
    const fields: string[] = [];
    const labels: string[] = [];
    for (const row of rows) {
      const target = CLOUD_MAP[row.key];
      if (!target) continue;
      if (target.numeric) {
        const num = Number(row.value.replace(/[^0-9.]/g, ''));
        if (!num) continue;
        (patch as Record<string, unknown>)[target.field as string] = num;
      } else if (row.key.endsWith('_date')) {
        const iso = toIso(row.value);
        if (!iso) continue;
        (patch as Record<string, unknown>)[target.field as string] = iso;
      } else {
        (patch as Record<string, unknown>)[target.field as string] = row.value;
      }
      fields.push(target.field as string);
      labels.push(`${row.key} = ${row.value}`);
    }
    if (fields.length === 0) {
      setApplied('Nothing applied: none of the returned values map to a contract field.');
      return;
    }
    onApply(patch, { keys: rows.map((r) => r.key), fields, doc: `${modelLabel} (cloud)`, page: undefined, confidence: {} });
    setApplied(`Applied ${fields.length}: ${labels.join('; ')}`);
  };

  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50/40 p-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-amber-900">
        <Cloud size={15} /> Cloud extraction · {modelLabel}
      </h2>

      <div className="mt-2 rounded-md border border-amber-300 bg-white p-3 text-xs text-slate-700">
        <p className="flex items-start gap-1 font-medium text-amber-900">
          <ShieldAlert size={13} className="mt-0.5 shrink-0" />
          This leaves your machine. Read before ticking.
        </p>
        <ul className="mt-1 list-disc space-y-0.5 pl-5">
          <li>
            Page images of the files you add here are posted to this app's own server function, then to{' '}
            {isLlama ? 'LlamaCloud (LlamaIndex)' : 'Google (Gemini)'}.
          </li>
          <li>
            {isLlama
              ? 'LlamaCloud requires a stored file: each page is uploaded, extracted, then deleted, and the deletion is verified before the result is returned. Until that delete, LlamaCloud holds the file under its own terms.'
              : "Pages are sent as inline request data. No file is created in Google's Files API, so there is nothing for us to delete afterwards. Google's own handling of API requests is governed by their terms, not ours."}
          </li>
          <li>
            Up to {MAX_PAGES} pages per run. Large photos are reduced in this tab, and the run is split into
            requests that fit the upload limit, so a phone photo does not fail at the server edge.
          </li>
          <li>The server keeps no copy and logs no page content. This app still never stores tenant documents.</li>
          <li>Local models stay the default. Use them if the lease must not leave this machine.</li>
        </ul>
        <label className="mt-2 flex items-start gap-2 font-medium text-slate-800">
          <input type="checkbox" className="mt-0.5" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          I confirm I may send these tenant documents to {isLlama ? 'LlamaCloud' : 'Google'} for extraction.
        </label>
      </div>

      {available === false && (
        <p className="mt-2 flex items-center gap-1 text-xs text-red-700">
          <AlertTriangle size={12} /> The server has no{' '}
          {isLlama ? 'LLAMA_CLOUD_API_KEY' : 'GEMINI_API_KEY'} configured, so this will fail.
        </p>
      )}

      <label className={`mt-3 flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-5 text-center ${consent ? 'border-amber-400 bg-white hover:border-amber-500' : 'cursor-not-allowed border-slate-300 bg-slate-100 opacity-60'}`}>
        <Cloud size={20} className="text-amber-700" />
        <span className="mt-1 text-sm font-medium text-slate-700">Add this lease's files for cloud extraction</span>
        <span className="mt-0.5 text-xs text-slate-500">Contract, passport, Emirates ID, visa. One run per lease.</span>
        <input
          type="file"
          className="hidden"
          multiple
          disabled={!consent}
          accept="application/pdf,image/*"
          onChange={(e) => void run(e.target.files)}
        />
      </label>

      {busy && (
        <p className="mt-2 flex items-center gap-2 text-xs text-slate-600">
          <Loader2 size={13} className="animate-spin" /> {busy}
        </p>
      )}
      {error && (
        <p className="mt-2 flex items-start gap-1 text-xs text-red-700">
          <AlertTriangle size={12} className="mt-0.5 shrink-0" /> {error}
        </p>
      )}

      {result && (
        <div className="mt-3 rounded-md border border-slate-200 bg-white p-3">
          <p className="text-xs text-slate-600">
            Type: <span className="font-mono">{result.document_type}</span>
            {result._meta && (
              <span className="text-slate-400"> · {result._meta.model} · {result._meta.ms} ms</span>
            )}
          </p>
          {result.notes && <p className="mt-1 text-xs text-slate-500">{result.notes}</p>}
          <table className="mt-2 w-full text-xs">
            <thead>
              <tr className="text-left text-slate-400">
                <th className="pb-1 font-normal">Field</th>
                <th className="pb-1 font-normal">Value</th>
                <th className="pb-1 font-normal">Printed text</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} className="border-t border-slate-100">
                  <td className="py-1 pr-2 align-top text-slate-500">
                    {r.key}
                    {!r.mapped && <span className="ml-1 text-[10px] uppercase text-slate-400">not applied</span>}
                  </td>
                  <td className="py-1 pr-2 align-top font-mono text-slate-900">{r.value}</td>
                  <td className="py-1 align-top text-slate-500">
                    {r.evidence || 'no evidence returned'}
                    {r.page ? ` · p${r.page}` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <button
            onClick={applyAll}
            className="mt-2 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700"
          >
            Apply mapped fields to the contract draft
          </button>
          {applied && <p className="mt-1 text-[11px] text-emerald-700">{applied}</p>}
          {reduced && <p className="mt-1 text-[11px] text-slate-600">{reduced}</p>}
          {warnings.length > 0 && (
            <ul className="mt-1 space-y-1">
              {warnings.map((w) => (
                <li key={w} className="flex items-start gap-1 text-[11px] text-amber-800">
                  <AlertTriangle size={11} className="mt-0.5 shrink-0" /> {w}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
