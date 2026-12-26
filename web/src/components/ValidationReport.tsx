import { ValidationReport as Report } from '../types/ejari';
import { AlertOctagon, AlertTriangle, Info, BadgeCheck, ShieldX } from 'lucide-react';

function IssueList({
  title, items, color, Icon
}: { title: string; items: Report['errors']; color: string; Icon: typeof Info }) {
  if (items.length === 0) return null;
  return (
    <section className="mb-4">
      <h3 className={`mb-2 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide ${color}`}>
        <Icon size={16} /> {title} ({items.length})
      </h3>
      <ul className="space-y-2">
        {items.map((i, idx) => (
          <li key={`${i.code}-${idx}`} className="rounded-md border border-slate-200 bg-white p-3 text-sm">
            <div className="font-mono text-xs text-slate-500">{i.code} · {i.field}</div>
            <div className="mt-1 text-slate-800">{i.message}</div>
            {i.recommendation && (
              <div className="mt-1 text-xs text-slate-500">Fix: {i.recommendation}</div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function ValidationReport({ report }: { report: Report }) {
  return (
    <div>
      <div
        className={`mb-4 flex items-center gap-3 rounded-lg p-4 text-white ${
          report.isValidForExport ? 'bg-emerald-600' : 'bg-red-600'
        }`}
      >
        {report.isValidForExport ? <BadgeCheck size={28} /> : <ShieldX size={28} />}
        <div>
          <div className="text-lg font-bold">
            {report.isValidForExport ? 'READY FOR BULK UPLOAD' : 'BLOCKED'}
          </div>
          <div className="text-xs opacity-90">
            {report.dewaPremiseNormalized
              ? `Normalized DEWA Premise Number: ${report.dewaPremiseNormalized}`
              : 'DEWA Premise Number invalid'}
          </div>
        </div>
      </div>

      <div className="mb-4 grid grid-cols-3 gap-2 text-center text-sm">
        <div className="rounded-md bg-slate-100 p-2">
          <div className="font-bold">AED {report.computedAnnualHousingFee.toLocaleString()}</div>
          <div className="text-xs text-slate-500">Housing fee 5% / yr</div>
        </div>
        <div className="rounded-md bg-slate-100 p-2">
          <div className="font-bold">AED {report.estimatedOnlineRegistrationFee}</div>
          <div className="text-xs text-slate-500">Online registration fee</div>
        </div>
        <div className="rounded-md bg-slate-100 p-2">
          <div className="font-bold">AED {report.estimatedTrusteeRegistrationFee}</div>
          <div className="text-xs text-slate-500">Trustee registration fee</div>
        </div>
      </div>

      <IssueList title="Hard errors" items={report.errors} color="text-red-700" Icon={AlertOctagon} />
      <IssueList title="Warnings" items={report.warnings} color="text-amber-700" Icon={AlertTriangle} />
      <IssueList title="Info" items={report.info} color="text-sky-700" Icon={Info} />
    </div>
  );
}
