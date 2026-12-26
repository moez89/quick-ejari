import { EjariContractDraft, FieldProvenance, ProvenanceMap, TerminationDetails } from '../types/ejari';
import { lookupOptions } from '../validators/lookups';
import { TERMINATION_REASONS } from '../data/contractDefaults';

const OPTS = lookupOptions();

type Patch = (patch: Partial<EjariContractDraft>, provenanceKey?: string) => void;

function Chip({ p }: { p?: FieldProvenance }) {
  if (!p) return <span className="text-[10px] uppercase tracking-wide text-slate-400">empty</span>;
  if (p.source === 'demo') {
    return <span className="text-[10px] font-semibold uppercase tracking-wide text-fuchsia-700">demo data</span>;
  }
  if (p.source === 'ocr') {
    const conf = p.confidence !== undefined ? ` · ${Math.round(p.confidence * 100)}%` : '';
    return (
      <span className="text-[10px] uppercase tracking-wide text-emerald-700">
        ocr{p.doc ? ` · ${p.doc}` : ''}{p.page ? ` p${p.page}` : ''}{conf}
      </span>
    );
  }
  return <span className="text-[10px] uppercase tracking-wide text-slate-500">typed</span>;
}

function Field({
  label, value, onChange, type = 'text', provenance, hint, placeholder,
}: {
  label: string;
  value: string | number;
  onChange: (v: string) => void;
  type?: string;
  provenance?: FieldProvenance;
  hint?: string;
  placeholder?: string;
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1 flex items-baseline justify-between gap-2">
        <span className="font-medium text-slate-600">{label}</span>
        <Chip p={provenance} />
      </span>
      <input
        type={type}
        className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm focus:border-slate-500 focus:outline-none"
        value={value === 0 && type === 'number' ? '' : String(value)}
        placeholder={placeholder ?? 'not provided'}
        onChange={(e) => onChange(e.target.value)}
      />
      {hint && <span className="mt-1 block text-[10px] text-amber-700">{hint}</span>}
    </label>
  );
}

function ListField({
  label, value, onChange, options, provenance,
}: {
  label: string; value: string; onChange: (v: string) => void; options: string[]; provenance?: FieldProvenance;
}) {
  const id = `dl-${label.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`;
  return (
    <label className="block text-sm">
      <span className="mb-1 flex items-baseline justify-between gap-2">
        <span className="font-medium text-slate-600">{label}</span>
        <Chip p={provenance} />
      </span>
      <input
        list={id}
        className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm focus:border-slate-500 focus:outline-none"
        value={value}
        placeholder="not provided"
        onChange={(e) => onChange(e.target.value)}
      />
      <datalist id={id}>
        {options.map((o) => <option key={o} value={o} />)}
      </datalist>
    </label>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-slate-200 p-3">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</h3>
      {note && <p className="mb-2 text-[11px] text-slate-500">{note}</p>}
      <div className="space-y-3">{children}</div>
    </div>
  );
}

export default function ContractForm({
  contract, onChange, provenance,
}: { contract: EjariContractDraft; onChange: Patch; provenance: ProvenanceMap }) {
  const pv = (k: string) => provenance[k];
  const setT = (patch: Partial<TerminationDetails>) => {
    onChange({ termination: { ...contract.termination, ...patch } }, 'termination');
  };

  return (
    <div className="space-y-3">
      <Section title="Contract" note="Nothing here is prefilled. A value appears only because a document supplied it or you typed it.">
        <Field label="DEWA Premise Number" value={contract.dewaPremiseNumber} provenance={pv('dewaPremiseNumber')}
          onChange={(v) => onChange({ dewaPremiseNumber: v }, 'dewaPremiseNumber')} />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Start date" type="date" value={contract.startDate} provenance={pv('startDate')}
            onChange={(v) => onChange({ startDate: v }, 'startDate')} />
          <Field label="End date" type="date" value={contract.endDate} provenance={pv('endDate')}
            onChange={(v) => onChange({ endDate: v }, 'endDate')} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Annual rent (AED)" type="number" value={contract.annualRent} provenance={pv('annualRent')}
            onChange={(v) => onChange({ annualRent: Number(v) || 0 }, 'annualRent')} />
          <Field label="Contract value (AED)" type="number" value={contract.actualContractValue} provenance={pv('actualContractValue')}
            onChange={(v) => onChange({ actualContractValue: Number(v) || 0 }, 'actualContractValue')} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Declared payments" type="number" value={contract.declaredPaymentCount} provenance={pv('declaredPaymentCount')}
            onChange={(v) => onChange({ declaredPaymentCount: Number(v) || 0 }, 'declaredPaymentCount')} />
          <Field label="Installments (comma-separated)" value={contract.installments.map((i) => i.amount).join(', ')}
            placeholder="not provided"
            onChange={(v) => {
              const amounts = v.split(',').map((x) => Number(x.trim())).filter((n) => n > 0);
              onChange({
                installments: amounts.map((amount, idx) => ({
                  number: idx + 1, amount, dueDate: '', method: 'CHEQUE' as const,
                })),
              }, 'installments');
            }} />
        </div>
        <label className="block text-sm">
          <span className="flex items-baseline justify-between gap-2">
            <span className="font-medium text-slate-600">Property status</span>
            <Chip p={pv('propertyStatus')} />
          </span>
          <select
            className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
            value={contract.propertyStatus}
            onChange={(e) => onChange({ propertyStatus: e.target.value as EjariContractDraft['propertyStatus'] }, 'propertyStatus')}
          >
            {['APPROVAL_NOT_REQUESTED', 'PENDING', 'APPROVED', 'REJECTED', 'BLOCKED'].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>
      </Section>

      <Section title={`DLD template values (${OPTS.communities.length} communities, ${OPTS.nationalities.length} nationalities)`}>
        <div className="grid grid-cols-2 gap-3">
          <ListField label="Community" value={contract.community} options={OPTS.communities} provenance={pv('community')}
            onChange={(v) => onChange({ community: v }, 'community')} />
          <ListField label="Nationality" value={contract.tenantCountry} options={OPTS.nationalities} provenance={pv('tenantCountry')}
            onChange={(v) => onChange({ tenantCountry: v }, 'tenantCountry')} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <ListField label="Property type" value={contract.propertyType} options={OPTS.propertyTypes} provenance={pv('propertyType')}
            onChange={(v) => onChange({ propertyType: v }, 'propertyType')} />
          <ListField label="Property sub type" value={contract.propertySubType} options={OPTS.propertySubTypes} provenance={pv('propertySubType')}
            onChange={(v) => onChange({ propertySubType: v }, 'propertySubType')} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <ListField label="Floor" value={contract.floorLevel} options={OPTS.floors} provenance={pv('floorLevel')}
            onChange={(v) => onChange({ floorLevel: v }, 'floorLevel')} />
          <Field label="Title deed / property reference" value={contract.titleDeedNumber} provenance={pv('titleDeedNumber')}
            onChange={(v) => onChange({ titleDeedNumber: v }, 'titleDeedNumber')} />
        </div>
      </Section>

      <Section title="Parties">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Owner name on contract" value={contract.ownerNameContract} provenance={pv('ownerNameContract')}
            onChange={(v) => onChange({ ownerNameContract: v }, 'ownerNameContract')} />
          <Field label="Owner name on title deed" value={contract.ownerNameTitleDeed} provenance={pv('ownerNameTitleDeed')}
            onChange={(v) => onChange({ ownerNameTitleDeed: v }, 'ownerNameTitleDeed')} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Tenant name (EN)" value={contract.tenantNameContract} provenance={pv('tenantNameContract')}
            onChange={(v) => onChange({ tenantNameContract: v }, 'tenantNameContract')} />
          <Field label="Tenant name on Emirates ID" value={contract.tenantNameEmiratesId} provenance={pv('tenantNameEmiratesId')}
            onChange={(v) => onChange({ tenantNameEmiratesId: v }, 'tenantNameEmiratesId')} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Emirates ID" value={contract.tenantEmiratesId ?? ''} provenance={pv('tenantEmiratesId')}
            onChange={(v) => onChange({ tenantEmiratesId: v }, 'tenantEmiratesId')} />
          <Field label="EID expiry" type="date" value={contract.tenantEmiratesIdExpiry ?? ''} provenance={pv('tenantEmiratesIdExpiry')}
            onChange={(v) => onChange({ tenantEmiratesIdExpiry: v }, 'tenantEmiratesIdExpiry')} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Passport no" value={contract.tenantPassportNumber ?? ''} provenance={pv('tenantPassportNumber')}
            onChange={(v) => onChange({ tenantPassportNumber: v }, 'tenantPassportNumber')} />
          <Field label="Tenant number" value={contract.tenantNumber ?? ''} provenance={pv('tenantNumber')}
            onChange={(v) => onChange({ tenantNumber: v }, 'tenantNumber')} />
        </div>
      </Section>

      <Section title="DLD identifiers" note="Not on most packets. Left blank in the ETL file rather than guessed.">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Owner No." value={contract.ownerNumber ?? ''} provenance={pv('ownerNumber')}
            onChange={(v) => onChange({ ownerNumber: v }, 'ownerNumber')} />
          <Field label="Property rent approval number" value={contract.propertyRentApprovalNumber ?? ''} provenance={pv('propertyRentApprovalNumber')}
            onChange={(v) => onChange({ propertyRentApprovalNumber: v }, 'propertyRentApprovalNumber')} />
        </div>
        <Field label="Property reference number" value={contract.propertyReferenceNumber ?? ''} provenance={pv('propertyReferenceNumber')}
          onChange={(v) => onChange({ propertyReferenceNumber: v }, 'propertyReferenceNumber')} />
      </Section>

      <Section title="Prior tenancy on this unit">
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={contract.needsTermination}
            onChange={(e) => {
              const checked = e.target.checked;
              onChange({
                needsTermination: checked,
                hasPriorActiveEjari: checked,
                priorEjariCancelled: !checked,
              }, 'needsTermination');
            }}
          />
          <span>
            <span className="font-medium text-slate-700">Prior active Ejari NOT cancelled on this unit</span>
            <span className="mt-0.5 block text-[11px] text-slate-500">
              Ticked: the prior tenancy is still live, so a termination ETL file is required before the new
              registration can go through. Unticked: no termination file is produced.
            </span>
          </span>
        </label>

        {contract.needsTermination && (
          <div className="space-y-3 rounded-lg border border-amber-300 bg-amber-50/50 p-3">
            <p className="text-[11px] font-medium text-amber-800">
              Termination details. These populate terminate_contract_template-v2.xls.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Prior contract number" value={contract.termination.contractNumber}
                onChange={(v) => setT({ contractNumber: v })} />
              <Field label="PMS reference number" value={contract.termination.pmsReferenceNumber}
                onChange={(v) => setT({ pmsReferenceNumber: v })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Tenant number" value={contract.termination.tenantNumber}
                onChange={(v) => setT({ tenantNumber: v })} />
              <Field label="Termination date" type="date" value={contract.termination.terminationDate}
                onChange={(v) => setT({ terminationDate: v })} />
            </div>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-600">Termination reason</span>
              <select
                className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
                value={contract.termination.terminationReason}
                onChange={(e) => setT({ terminationReason: e.target.value })}
              >
                <option value="">not provided</option>
                {TERMINATION_REASONS.map((r) => (
                  <option key={r.label} value={r.label}>{r.label} (code {r.code})</option>
                ))}
              </select>
            </label>
            <Field label="Reason description" value={contract.termination.reasonDescription}
              hint={contract.termination.terminationReason === 'Others' ? 'Required when the reason is Others.' : undefined}
              onChange={(v) => setT({ reasonDescription: v })} />
          </div>
        )}
      </Section>
    </div>
  );
}
