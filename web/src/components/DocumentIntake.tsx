import { useCallback, useEffect, useRef, useState } from "react";
import { FileText, Loader2, ShieldCheck, AlertTriangle, CheckCircle2 } from "lucide-react";
import { processFile } from "../ocr/client";
import { logRun } from "../telemetry";
import type { OcrEngine } from "../ocr/types";
import type { OcrLine } from "../ocr/types";
import type { ExtractedDoc } from "../ocr/extract";
import type { ModelId } from "../ocr/types";
import { modelOption } from "../ocr/engines";
import CloudPanel from "./CloudPanel";
import { EjariContractDraft, ApplyMeta } from "../types/ejari";
import ModelSelector from "./ModelSelector";
import { consumeQuota, getQuota } from "../auth/api";

interface PageResult {
  doc: ExtractedDoc;
  imageUrl: string;
  width: number;
  height: number;
  lines: OcrLine[];
  ms?: number;
}

interface FileResult {
  name: string;
  size: number;
  pages: PageResult[];
  error?: string;
}

const TYPE_LABEL: Record<string, string> = {
  PASSPORT: "Passport",
  EMIRATES_ID: "Emirates ID",
  VISA: "Visa",
  TENANCY_CONTRACT: "Tenancy contract",
  TITLE_DEED: "Title deed",
  BANK_STATEMENT: "Bank statement",
  UNKNOWN: "Unknown",
};

export type { ApplyMeta } from "../types/ejari";

/** Which extracted keys may write to which contract field. Nothing else is auto-filled. */
const APPLY_MAP: Record<string, { field: keyof EjariContractDraft; numeric?: boolean }> = {
  emirates_id: { field: "tenantEmiratesId" },
  passport_no: { field: "tenantPassportNumber" },
  mrz_line2: { field: "tenantMrzLine2" },
  start_date: { field: "startDate" },
  end_date: { field: "endDate" },
  rent_amount: { field: "annualRent", numeric: true },
  expiry_date: { field: "tenantEmiratesIdExpiry" },
};

export default function DocumentIntake({
  onApply,
}: {
  onApply: (patch: Partial<EjariContractDraft>, meta: ApplyMeta) => void;
}) {
  const [results, setResults] = useState<FileResult[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [showBoxes, setShowBoxes] = useState(true);
  const [engine, setEngine] = useState<OcrEngine | null>(null);
  const [model, setModel] = useState<ModelId>("pp-ocrv6");
  const [quotaError, setQuotaError] = useState("");
  const urls = useRef<string[]>([]);
  const byName = useRef<Map<string, FileResult>>(new Map());

  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const publish = (entry: FileResult) => {
    byName.current.set(entry.name, { ...entry, pages: [...entry.pages] });
    setResults(Array.from(byName.current.values()));
  };

  const handleFiles = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0) return;

    const quota = await getQuota().catch(() => null);
    const remainingFiles = quota?.filesLimit === null || quota === null
      ? Number.POSITIVE_INFINITY
      : Math.max(0, quota.filesLimit - quota.filesUsed);
    if (files.length > remainingFiles) {
      setQuotaError(
        remainingFiles === 0
          ? 'This account has used its lease allowance. Ask the owner for an upgrade.'
          : `This account can process ${remainingFiles} more lease${remainingFiles === 1 ? '' : 's'}, and ${files.length} were added.`,
      );
      return;
    }

    let pageBudget = quota?.pagesPerRun ?? 50;
    let leasesProcessed = 0;
    for (const file of Array.from(files)) {
      if (pageBudget <= 0) {
        setQuotaError(`A run is capped at ${quota?.pagesPerRun ?? 50} pages. Remove a file or start a new run.`);
        break;
      }
      setBusy(`Reading ${file.name}`);
      const entry: FileResult = { name: file.name, size: file.size, pages: [] };
      const startedAt = performance.now();
      const pageLimit = pageBudget;
      try {
        await processFile(
          file,
          { maxPages: pageLimit, scale: 1.25 },
          {
            onProgress: (page, total) => setBusy(`OCR page ${page} of ${total} · ${file.name}`),
            onPage: (p) => {
              const url = URL.createObjectURL(p.blob);
              urls.current.push(url);
              entry.pages.push({
                doc: p.doc,
                imageUrl: url,
                width: p.width,
                height: p.height,
                lines: p.lines,
                ms: p.ms,
              });
              publish(entry);
            },
          },
          engine
        );
      } catch (err) {
        entry.error = err instanceof Error ? err.message : String(err);
      }
      publish(entry);
      pageBudget -= entry.pages.length;
      if (entry.pages.length > 0) leasesProcessed += 1;
      // Local models run in this tab, so only the browser can report timing.
      // The dashboard labels these rows as client asserted, not server measured.
      // Counts only: the file name and its contents never leave the page.
      void logRun({
        provider: 'local',
        model,
        source: 'client_asserted',
        pages: entry.pages.length,
        bytes: file.size,
        durationMs: Math.round(performance.now() - startedAt),
        status: entry.error ? 'error' : 'ok',
        errorCode: entry.error ? 'LOCAL_OCR_FAILED' : undefined,
      });
    }
    setBusy(null);
    if (leasesProcessed > 0) {
      // Server side count, so a reload cannot flatter the allowance.
      void consumeQuota(leasesProcessed).catch(() => undefined);
    }
  }, [engine, model]);

  const isCloud = modelOption(model).cloud === true;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="mb-3 flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">This lease · documents</h2>
        <span className="flex items-center gap-1 text-xs text-emerald-700">
          <ShieldCheck size={14} /> Files never leave this browser
        </span>
      </div>

      {quotaError && (
        <p className="mb-2 flex items-start gap-1 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-xs text-amber-900">
          <AlertTriangle size={12} className="mt-0.5 shrink-0" /> {quotaError}
        </p>
      )}

      <div className="mb-3">
        <ModelSelector onEngineChange={setEngine} onModelChange={setModel} />
      </div>

      {isCloud && <CloudPanel model={model} modelLabel={modelOption(model).label} onApply={onApply} />}

      <label className={`${isCloud ? "hidden" : "flex"} cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center hover:border-slate-400`}>
        <FileText size={22} className="text-slate-400" />
        <span className="mt-2 text-sm font-medium text-slate-700">Add every file for one lease: contract, passport, Emirates ID, visa, cheques</span>
        <span className="mt-1 text-xs text-slate-500">
          Select or drop several files at once, and add more later. Everything here belongs to the lease
          currently open. Engine and models cache after first load. Inbound only, no uploads
        </span>
        <input
          type="file"
          className="hidden"
          multiple
          accept="application/pdf,image/*"
          onChange={(e) => void handleFiles(e.target.files)}
        />
      </label>

      {busy && !isCloud && (
        <div className="mt-3 flex items-center gap-2 text-sm text-slate-600">
          <Loader2 size={16} className="animate-spin" /> {busy}
        </div>
      )}

      {results.length > 0 && !isCloud && (
        <label className="mt-3 flex items-center gap-2 text-xs text-slate-500">
          <input type="checkbox" checked={showBoxes} onChange={(e) => setShowBoxes(e.target.checked)} />
          Show OCR boxes on page previews
        </label>
      )}

      <div className={isCloud ? "hidden" : "mt-3 space-y-4"}>
        {results.map((file) => (
          <div key={file.name} className="rounded-lg border border-slate-200 p-3">
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="truncate font-medium text-slate-800">{file.name}</span>
              <span className="shrink-0 text-xs text-slate-400">{Math.round(file.size / 1024)} KB</span>
            </div>
            {file.error && (
              <p className="mt-2 flex items-center gap-1 text-xs text-red-600">
                <AlertTriangle size={12} /> {file.error}
              </p>
            )}
            {file.pages.map((p) => (
              <div key={`${file.name}-${p.doc.page}`} className="mt-3 grid gap-3 md:grid-cols-2">
                <div>
                  <div className="mb-1 flex flex-wrap items-center gap-1 text-xs">
                    <span className="rounded bg-slate-900 px-1.5 py-0.5 text-white">
                      {TYPE_LABEL[p.doc.docType] ?? p.doc.docType}
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">
                      page {p.doc.page} · {p.doc.lineCount} lines · mean {p.doc.meanScore.toFixed(2)}
                      {p.ms ? ` · ${(p.ms / 1000).toFixed(2)} s` : ''}
                    </span>
                  </div>
                  <div className="relative inline-block max-w-full overflow-hidden rounded border border-slate-200">
                    <img src={p.imageUrl} alt={`page ${p.doc.page}`} className="block max-w-full" />
                    {showBoxes &&
                      p.width > 0 &&
                      p.lines.map((l, i) => (
                        <span
                          key={i}
                          title={l.text}
                          className="absolute border border-emerald-500/70 bg-emerald-400/10"
                          style={{
                            left: `${(l.x / p.width) * 100}%`,
                            top: `${(l.y / p.height) * 100}%`,
                            width: `${(l.w / p.width) * 100}%`,
                            height: `${(l.h / p.height) * 100}%`,
                          }}
                        />
                      ))}
                  </div>
                </div>
                <div>
                  {p.doc.warnings.map((w, i) => (
                    <p key={i} className="mb-1 flex items-start gap-1 text-xs text-amber-700">
                      <AlertTriangle size={12} className="mt-0.5 shrink-0" /> {w}
                    </p>
                  ))}
                  {p.doc.fields.length === 0 ? (
                    <p className="text-xs text-slate-500">No patterned fields found on this page.</p>
                  ) : (
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-left text-slate-400">
                          <th className="pb-1 font-normal">Field</th>
                          <th className="pb-1 font-normal">Value</th>
                          <th className="pb-1 font-normal">Conf.</th>
                        </tr>
                      </thead>
                      <tbody>
                        {p.doc.fields.map((f) => (
                          <tr key={f.key} className="border-t border-slate-100">
                            <td className="py-1 pr-2 text-slate-600">{f.label}</td>
                            <td className="py-1 pr-2 font-mono text-slate-800">
                              {f.needsReview ? <span className="text-amber-700">{f.value}</span> : f.value}
                            </td>
                            <td className="py-1">
                              {f.confidence >= 0.85 ? (
                                <CheckCircle2 size={13} className="text-emerald-600" />
                              ) : (
                                <AlertTriangle size={13} className="text-amber-600" />
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  <ApplyFieldPicker page={p} docName={file.name} onApply={onApply} />
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function ApplyFieldPicker({
  page, docName, onApply,
}: {
  page: PageResult;
  docName: string;
  onApply: (patch: Partial<EjariContractDraft>, meta: ApplyMeta) => void;
}) {
  const mapped = page.doc.fields.filter((f) => APPLY_MAP[f.key]);
  const [selected, setSelected] = useState<string[]>(mapped.map((f) => f.key));
  const [result, setResult] = useState<string>("");

  if (mapped.length === 0) {
    const found = page.doc.fields.map((f) => f.label).join(", ");
    return (
      <p className="mt-2 text-[11px] text-slate-500">
        Nothing on this page writes to the contract.
        {found ? ` Detected fields: ${found}.` : " No fields matched a contract pattern."}
      </p>
    );
  }

  const apply = () => {
    const patch: Partial<EjariContractDraft> = {};
    const confidence: Record<string, number> = {};
    const appliedLabels: string[] = [];
    for (const f of mapped) {
      if (!selected.includes(f.key)) continue;
      const target = APPLY_MAP[f.key];
      const value = target.numeric ? (Number(f.value.replace(/[^0-9.]/g, "")) || 0) : f.value;
      (patch as Record<string, unknown>)[target.field as string] = value;
      confidence[f.key] = f.confidence;
      appliedLabels.push(`${f.label} = ${f.value}`);
    }
    if (appliedLabels.length === 0) {
      setResult("Nothing selected.");
      return;
    }
    onApply(patch, {
      keys: selected,
      fields: selected.map((k) => APPLY_MAP[k].field as string),
      doc: docName,
      page: page.doc.page,
      confidence,
    });
    setResult(`Applied ${appliedLabels.length}: ${appliedLabels.join("; ")}`);
  };

  return (
    <div className="mt-2 rounded-md border border-slate-200 bg-slate-50 p-2">
      <p className="mb-1 text-[11px] font-medium text-slate-600">Use in contract draft</p>
      <ul className="space-y-1">
        {mapped.map((f) => (
          <li key={f.key}>
            <label className="flex items-start gap-2 text-[11px] text-slate-700">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={selected.includes(f.key)}
                onChange={(e) =>
                  setSelected((s) => (e.target.checked ? [...s, f.key] : s.filter((k) => k !== f.key)))
                }
              />
              <span>
                <span className="font-medium">{f.label}</span>
                <span className="font-mono"> {f.value}</span>
                <span className="text-slate-500"> · {Math.round(f.confidence * 100)}%</span>
                {f.needsReview && <span className="text-amber-700"> · check</span>}
              </span>
            </label>
          </li>
        ))}
      </ul>
      <button
        onClick={apply}
        disabled={selected.length === 0}
        className="mt-2 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white enabled:hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-300"
      >
        Apply {selected.length} field{selected.length === 1 ? "" : "s"}
      </button>
      {result && <p className="mt-1 text-[11px] text-emerald-700">{result}</p>}
    </div>
  );
}
