import { useMemo, useState } from 'react';
import { EjariContractDraft, ProvenanceMap } from './types/ejari';
import { validateContract } from './validators';
import { blankContract, demoContract } from './data/contractDefaults';
import ContractForm from './components/ContractForm';
import DocumentIntake, { ApplyMeta } from './components/DocumentIntake';
import ValidationReport from './components/ValidationReport';
import ReviewStep from './components/ReviewStep';
import { Lock, Trash2, FlaskConical } from 'lucide-react';

type Step = 'intake' | 'review';

export default function App() {
  const [contract, setContract] = useState<EjariContractDraft>(blankContract);
  const [provenance, setProvenance] = useState<ProvenanceMap>({});
  const [step, setStep] = useState<Step>('intake');
  const report = useMemo(() => validateContract(contract), [contract]);

  /** Every write records where the value came from. No provenance, no value. */
  const patch = (p: Partial<EjariContractDraft>, meta?: string | ApplyMeta) => {
    setContract((c) => ({ ...c, ...p }));
    if (!meta) return;
    setProvenance((prev) => {
      const next = { ...prev };
      if (typeof meta === 'string') {
        next[meta] = { source: 'manual' };
        return next;
      }
      const scores = Object.values(meta.confidence);
      const mean = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : undefined;
      for (const field of meta.fields) {
        next[field] = { source: 'ocr', doc: meta.doc, page: meta.page, confidence: mean };
      }
      return next;
    });
  };

  const loadDemo = () => {
    const demo = demoContract();
    setContract(demo);
    const map: ProvenanceMap = {};
    for (const key of Object.keys(demo)) map[key] = { source: 'demo' };
    setProvenance(map);
  };

  const clearAll = () => {
    setContract(blankContract());
    setProvenance({});
  };

  const ocrFields = Object.values(provenance).filter((p) => p.source === 'ocr').length;
  const typedFields = Object.values(provenance).filter((p) => p.source === 'manual').length;

  return (
    <div className="text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
          <div>
            <h1 className="text-lg font-bold">
              quick-ejari <span className="font-normal text-slate-500">/ Check the packet, then export the DLD bulk upload workbook</span>
            </h1>
            <p className="flex items-center gap-1 text-xs text-emerald-700">
              <Lock size={12} /> Documents stay in your browser by default. Cloud extraction sends pages only after a consent tick
            </p>
          </div>
          <nav className="flex flex-wrap items-center gap-1 text-sm">
            <button onClick={() => setStep('intake')}
              className={`rounded-md px-3 py-1.5 ${step === 'intake' ? 'bg-slate-900 text-white' : 'bg-slate-100 hover:bg-slate-200'}`}>
              1 · Intake and draft
            </button>
            <button onClick={() => setStep('review')}
              className={`rounded-md px-3 py-1.5 ${step === 'review' ? 'bg-slate-900 text-white' : 'bg-slate-100 hover:bg-slate-200'}`}>
              2 · Review and export
            </button>
            <button onClick={loadDemo} title="Loads synthetic demo values, clearly marked"
              className="flex items-center gap-1 rounded-md bg-fuchsia-50 px-3 py-1.5 text-fuchsia-800 hover:bg-fuchsia-100">
              <FlaskConical size={13} /> Demo
            </button>
            <button onClick={clearAll} title="Back to an empty contract"
              className="flex items-center gap-1 rounded-md bg-slate-100 px-3 py-1.5 text-slate-600 hover:bg-slate-200">
              <Trash2 size={13} /> Clear
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
        {step === 'intake' ? (
          <>
            <DocumentIntake onApply={patch} />
            <div className="grid gap-6 md:grid-cols-2">
              <section className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Contract draft</h2>
                  <span className="text-[11px] text-slate-500">
                    {ocrFields} from documents · {typedFields} typed
                  </span>
                </div>
                <ContractForm contract={contract} onChange={patch} provenance={provenance} />
              </section>
              <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">Validation report</h2>
                <ValidationReport report={report} />
                <button onClick={() => setStep('review')}
                  className="mt-4 w-full rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700">
                  Review before export
                </button>
              </section>
            </div>
          </>
        ) : (
          <ReviewStep contract={contract} provenance={provenance} report={report} />
        )}
      </main>

      <footer className="mx-auto max-w-5xl px-4 pb-8 text-xs text-slate-400">
        Batch production tooling (bulk intake, document parity, resume-safe ledger, official DLD bulk
        template fill): <span className="font-mono">quick-ejari</span> Python engine at repository root.
        Rules: Dec 2026 DLD reality, see docs/COMPLIANCE.md.
        <br />
        Created by{' '}
        <a className="text-slate-500 underline" href="https://github.com/moez89">Moez Shabbir</a>{' '}
        ·{' '}
        <a className="text-slate-500 underline" href="https://www.linkedin.com/in/moezshabbir">LinkedIn</a>.
        Attribution notice travels with every copy (MIT, LICENSE file).
      </footer>
    </div>
  );
}
