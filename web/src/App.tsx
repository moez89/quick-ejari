import { useMemo, useState } from 'react';
import { EjariContractDraft } from './types/ejari';
import { validateContract } from './validators';
import { exportValidatedWorkbook } from './exporters/excelExporter';
import { SAMPLE_VALID_CONTRACT, SAMPLE_FAILING_CONTRACT } from './data/sampleContracts';
import ContractForm from './components/ContractForm';
import DocumentIntake from './components/DocumentIntake';
import ValidationReport from './components/ValidationReport';
import { FileDown, Lock } from 'lucide-react';

type Sample = 'VALID' | 'FAILING' | 'EDITED';

export default function App() {
  const [sample, setSample] = useState<Sample>('VALID');
  const [contract, setContract] = useState<EjariContractDraft>(SAMPLE_VALID_CONTRACT);
  const report = useMemo(() => validateContract(contract), [contract]);

  const pick = (s: Sample) => {
    setSample(s);
    if (s === 'VALID') setContract(structuredClone(SAMPLE_VALID_CONTRACT));
    if (s === 'FAILING') setContract(structuredClone(SAMPLE_FAILING_CONTRACT));
  };

  const patch = (p: Partial<EjariContractDraft>) => {
    setSample('EDITED');
    setContract((c) => ({ ...c, ...p }));
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
          <div>
            <h1 className="text-lg font-bold">quick-ejari <span className="font-normal text-slate-500">/ browser validator demo</span></h1>
            <p className="flex items-center gap-1 text-xs text-emerald-700">
              <Lock size={12} /> 100% client-side · nothing you type leaves this tab
            </p>
          </div>
          <nav className="flex flex-wrap gap-1 text-sm">
            {(['VALID', 'FAILING', 'EDITED'] as Sample[]).map((s) => (
              <button key={s} onClick={() => pick(s)}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 ${sample === s ? 'bg-slate-900 text-white' : 'bg-slate-100 hover:bg-slate-200'}`}
                disabled={s === 'EDITED'}>
                {s === 'VALID' ? 'Valid sample' : s === 'FAILING' ? 'Failing sample' : 'Your edits'}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
        <DocumentIntake onApply={patch} />
        <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">Contract draft</h2>
          <ContractForm contract={contract} onChange={patch} />
          <button
            onClick={() => exportValidatedWorkbook([{ contract, report }])}
            disabled={!report.isValidForExport}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-md bg-emerald-600 px-4 py-2 text-sm font-semibold text-white enabled:hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            <FileDown size={16} /> Export validated .xlsx
          </button>
          <p className="mt-2 text-xs text-slate-500">
            The staging export contains validated rows only. The operator uploads it to MyDLD
            manually under UAE PASS. This app never submits anything.
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">Validation report</h2>
          <ValidationReport report={report} />
        </section>
        </div>
      </main>

      <footer className="mx-auto max-w-5xl px-4 pb-8 text-xs text-slate-400">
        Batch production tooling (bulk intake, document parity, resume-safe ledger, official DLD bulk
        template fill): <span className="font-mono">quick-ejari</span> Python engine at repository root.
        Rules: Dec 2026 DLD reality, see docs/COMPLIANCE.md.
        <br />
        Created by{" "}
        <a className="text-slate-500 underline" href="https://github.com/moez89">Moez Shabbir</a>{" "}
        ·{" "}
        <a className="text-slate-500 underline" href="https://www.linkedin.com/in/moezshabbir">LinkedIn</a>.
        Attribution notice travels with every copy (MIT, LICENSE file).
      </footer>
    </div>
  );
}
