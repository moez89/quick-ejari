import { EjariContractDraft } from '../types/ejari';

function Field({
  label, value, onChange, type = 'text',
}: { label: string; value: string | number | boolean; onChange: (v: string) => void; type?: string }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-600">{label}</span>
      <input
        type={type}
        className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm focus:border-slate-500 focus:outline-none"
        value={String(value)}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

export default function ContractForm({
  contract, onChange,
}: { contract: EjariContractDraft; onChange: (patch: Partial<EjariContractDraft>) => void }) {
  return (
    <div className="space-y-3">
      <Field label="DEWA Premise Number" value={contract.dewaPremiseNumber}
        onChange={(v) => onChange({ dewaPremiseNumber: v })} />
      <div className="grid grid-cols-2 items-end gap-3">
        <Field label="Start date" type="date" value={contract.startDate}
          onChange={(v) => onChange({ startDate: v })} />
        <Field label="End date" type="date" value={contract.endDate}
          onChange={(v) => onChange({ endDate: v })} />
      </div>
      <div className="grid grid-cols-2 items-end gap-3">
        <Field label="Annual rent (AED)" type="number" value={contract.annualRent}
          onChange={(v) => onChange({ annualRent: Number(v) })} />
        <Field label="Contract value (AED)" type="number" value={contract.actualContractValue}
          onChange={(v) => onChange({ actualContractValue: Number(v) })} />
      </div>
      <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
        <Field label="Declared payments" type="number" value={contract.declaredPaymentCount}
          onChange={(v) => onChange({ declaredPaymentCount: Number(v) })} />
        <Field label="Installments (comma-separated)"
          value={contract.installments.map((i) => i.amount).join(', ')}
          onChange={(v) => onChange({
            installments: v.split(',').map((s) => s.trim()).filter(Boolean).map((s, idx) => ({
              number: idx + 1, dueDate: contract.startDate, amount: Number(s), method: 'CHEQUE' as const
            }))
          })} />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={contract.hasPriorActiveEjari && !contract.priorEjariCancelled}
          onChange={(e) => onChange({
            hasPriorActiveEjari: true, priorEjariCancelled: !e.target.checked
          })} />
        Prior active Ejari NOT cancelled on this unit
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium text-slate-600">Property status</span>
        <select
          className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
          value={contract.propertyStatus}
          onChange={(e) => onChange({ propertyStatus: e.target.value as EjariContractDraft['propertyStatus'] })}
        >
          {['APPROVED', 'PENDING', 'REJECTED', 'BLOCKED', 'APPROVAL_NOT_REQUESTED'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </label>
    </div>
  );
}
