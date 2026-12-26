import { useCallback, useEffect, useRef, useState } from "react";
import { FileText, Loader2, ShieldCheck, AlertTriangle, CheckCircle2 } from "lucide-react";
import { processFile } from "../ocr/client";
import type { OcrEngine } from "../ocr/types";
import type { OcrLine } from "../ocr/types";
import type { ExtractedDoc } from "../ocr/extract";
import { EjariContractDraft } from "../types/ejari";
import ModelSelector from "./ModelSelector";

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

export default function DocumentIntake({
  onApply,
}: {
  onApply: (patch: Partial<EjariContractDraft>) => void;
}) {
  const [results, setResults] = useState<FileResult[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [showBoxes, setShowBoxes] = useState(true);
  const [engine, setEngine] = useState<OcrEngine | null>(null);
  const urls = useRef<string[]>([]);
  const byName = useRef<Map<string, FileResult>>(new Map());

  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const publish = (entry: FileResult) => {
    byName.current.set(entry.name, { ...entry, pages: [...entry.pages] });
    setResults(Array.from(byName.current.values()));
  };

  const handleFiles = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    for (const file of Array.from(files)) {
      setBusy(`Reading ${file.name}`);
      const entry: FileResult = { name: file.name, size: file.size, pages: [] };
      try {
        await processFile(
          file,
          { maxPages: 6, scale: 1.25 },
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
    }
    setBusy(null);
  }, [engine]);

  const applyPage = (page: PageResult) => {
    const get = (k: string) => page.doc.fields.find((f) => f.key === k)?.value ?? "";
    const patch: Partial<EjariContractDraft> = {};
    const eid = get("emirates_id");
    const passport = get("passport_no");
    const mrz2 = get("mrz_line2");
    const start = get("start_date");
    const end = get("end_date");
    if (eid) patch.tenantEmiratesId = eid;
    if (passport) patch.tenantPassportNumber = passport;
    if (mrz2) patch.tenantMrzLine2 = mrz2;
    if (start) patch.startDate = start;
    if (end) patch.endDate = end;
    if (Object.keys(patch).length === 0) return;
    onApply(patch);
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="mb-3 flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Documents (OCR runs in this tab)</h2>
        <span className="flex items-center gap-1 text-xs text-emerald-700">
          <ShieldCheck size={14} /> Files never leave this browser
        </span>
      </div>

      <div className="mb-3">
        <ModelSelector onEngineChange={setEngine} />
      </div>

      <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center hover:border-slate-400">
        <FileText size={22} className="text-slate-400" />
        <span className="mt-2 text-sm font-medium text-slate-700">Drop passports, Emirates IDs, visas, contracts or PDFs</span>
        <span className="mt-1 text-xs text-slate-500">Engine and models load from this site once, then stay cached. Inbound only, no uploads</span>
        <input
          type="file"
          className="hidden"
          multiple
          accept="application/pdf,image/*"
          onChange={(e) => void handleFiles(e.target.files)}
        />
      </label>

      {busy && (
        <div className="mt-3 flex items-center gap-2 text-sm text-slate-600">
          <Loader2 size={16} className="animate-spin" /> {busy}
        </div>
      )}

      {results.length > 0 && (
        <label className="mt-3 flex items-center gap-2 text-xs text-slate-500">
          <input type="checkbox" checked={showBoxes} onChange={(e) => setShowBoxes(e.target.checked)} />
          Show OCR boxes on page previews
        </label>
      )}

      <div className="mt-3 space-y-4">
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
                  {p.doc.fields.length > 0 && (
                    <button
                      onClick={() => applyPage(p)}
                      className="mt-2 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700"
                    >
                      Use in contract draft
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
