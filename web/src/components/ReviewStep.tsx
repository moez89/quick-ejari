import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileDown, FileText, Loader2 } from 'lucide-react';
import { EjariContractDraft, ProvenanceMap, ValidationReport } from '../types/ejari';
import { toDdMmmYyyy } from '../utils/dates';
import {
  fillCreateTemplate, fillTerminateTemplate, downloadWorkbook, ExportOutcome,
} from '../exporters/dldTemplates';

/**
 * The step between validation and export: every value the operator is about to
 * submit, where it came from, and the two DLD workbooks built from their own
 * templates. Nothing downloads until this step is reached.
 */

interface Props {
  contract: EjariContractDraft;
  provenance: ProvenanceMap;
  report: ValidationReport;
}

function sourceLabel(provenance: ProvenanceMap, key: string): string {
  const p = provenance[key];
  if (!p) return '';
  if (p.source === 'demo') return 'demo data';
  if (p.source === 'ocr') return `${p.doc ?? 'document'} p${p.page ?? '?'}`;
  return 'typed';
}

function Row({ label, value, source }: { label: string; value: string; source: string }) {
  return (
    <tr className="border-t border-slate-100">
      <td className="py-1 pr-3 align-top text-slate-500">{label}</td>
      <td className={`py-1 pr-3 align-top font-mono ${value ? 'text-slate-900' : 'text-slate-400'}`}>
        {value || 'blank'}
      </td>
      <td className="py-1 align-top text-slate-500">{source}</td>
    </tr>
  );
}

export default function ReviewStep({ contract, provenance, report }: Props) {
  const [createTemplate, setCreateTemplate] = useState<{ name: string; buffer: ArrayBuffer } | null>(null);
  const [terminateTemplate, setTerminateTemplate] = useState<{ name: string; buffer: ArrayBuffer } | null>(null);
  const [outcomes, setOutcomes] = useState<ExportOutcome[]>([]);
  const [error, setError] = useState('');

  const rows = useMemo(() => {
    const pairs: Array<[string, string, string]> = [
      ['DEWA premise number', contract.dewaPremiseNumber, 'dewaPremiseNumber'],
      ['Community', contract.community, 'community'],
      ['Property type', contract.propertyType, 'propertyType'],
      ['Property sub type', contract.propertySubType, 'propertySubType'],
      ['Floor', contract.floorLevel, 'floorLevel'],
      ['Property status', contract.propertyStatus, 'propertyStatus'],
      ['Nationality', contract.tenantCountry, 'tenantCountry'],
      ['Owner (contract)', contract.ownerNameContract, 'ownerNameContract'],
      ['Tenant name (EN)', contract.tenantNameContract, 'tenantNameContract'],
      ['Emirates ID', contract.tenantEmiratesId ?? '', 'tenantEmiratesId'],
      ['EID expiry', toDdMmmYyyy(contract.tenantEmiratesIdExpiry), 'tenantEmiratesIdExpiry'],
      ['Passport no', contract.tenantPassportNumber ?? '', 'tenantPassportNumber'],
      ['Start date', toDdMmmYyyy(contract.startDate), 'startDate'],
      ['End date', toDdMmmYyyy(contract.endDate), 'endDate'],
      ['Annual rent', contract.annualRent ? String(contract.annualRent) : '', 'annualRent'],
      ['Declared payments', contract.declaredPaymentCount ? String(contract.declaredPaymentCount) : '', 'declaredPaymentCount'],
      ['Installments', contract.installments.map((i) => i.amount).join(', '), 'installments'],
    ];
    return pairs.map(([label, value, key]) => ({ label, value, source: sourceLabel(provenance, key) }));
  }, [contract, provenance]);

  const readTemplate = async (file: File, setter: (v: { name: string; buffer: ArrayBuffer }) => void) => {
    setError('');
    setter({ name: file.name, buffer: await file.arrayBuffer() });
  };

  const build = () => {
    setError('');
    setOutcomes([]);
    if (!createTemplate) {
      setError('Load create_contract_template-v2.xls first. The app does not ship DLD workbooks.');
      return;
    }
    try {
      const built: ExportOutcome[] = [fillCreateTemplate(createTemplate.buffer, contract)];
      if (contract.needsTermination) {
        if (!terminateTemplate) {
          setError('This lease needs a termination file. Load terminate_contract_template-v2.xls as well.');
          return;
        }
        built.push(fillTerminateTemplate(terminateTemplate.buffer, contract.termination));
      }
      setOutcomes(built);
      built.forEach(downloadWorkbook);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const blocked = !report.isValidForExport;

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Review before export</h2>
        <p className="mt-1 text-xs text-slate-500">
          Every value below is either blank or traceable to a document page or your own typing. Blank means
          the packet did not carry it, not that we filled it in.
        </p>
        <table className="mt-3 w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-400">
              <th className="pb-1 font-normal">Field</th>
              <th className="pb-1 font-normal">Value</th>
              <th className="pb-1 font-normal">Source</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => <Row key={r.label} {...r} />)}
          </tbody>
        </table>
      </div>

      {contract.needsTermination && (
        <div className="rounded-xl border border-amber-300 bg-amber-50/60 p-4">
          <h3 className="text-sm font-semibold text-amber-900">Termination file queued</h3>
          <p className="mt-1 text-xs text-amber-800">
            A prior Ejari on this unit is still live, so two ETL files are produced: one new contract and one
            termination. Submit the termination first.
          </p>
          <ul className="mt-2 space-y-0.5 font-mono text-xs text-amber-900">
            <li>contract: {contract.termination.contractNumber || 'blank'}</li>
            <li>pms ref: {contract.termination.pmsReferenceNumber || 'blank'}</li>
            <li>tenant no: {contract.termination.tenantNumber || 'blank'}</li>
            <li>reason: {contract.termination.terminationReason || 'blank'}</li>
            <li>date: {toDdMmmYyyy(contract.termination.terminationDate) || 'blank'}</li>
          </ul>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">DLD templates</h3>
        <p className="mt-1 text-xs text-slate-500">
          Point at your own template files. Header rows stay untouched, values are written from row 7, and
          dates are written as dd-mmm-yyyy.
        </p>
        <div className="mt-3 space-y-2">
          <label className="flex items-center gap-2 text-sm">
            <FileText size={14} className="text-slate-400" />
            <span className="w-56 shrink-0 text-slate-600">create_contract_template-v2.xls</span>
            <input type="file" accept=".xls,.xlsx" onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void readTemplate(f, setCreateTemplate);
            }} className="text-xs" />
          </label>
          {createTemplate && <p className="text-[11px] text-emerald-700">loaded {createTemplate.name}</p>}
          <label className="flex items-center gap-2 text-sm">
            <FileText size={14} className="text-slate-400" />
            <span className="w-56 shrink-0 text-slate-600">terminate_contract_template-v2.xls</span>
            <input type="file" accept=".xls,.xlsx" onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void readTemplate(f, setTerminateTemplate);
            }} className="text-xs" />
          </label>
          {terminateTemplate && <p className="text-[11px] text-emerald-700">loaded {terminateTemplate.name}</p>}
          {contract.needsTermination && !terminateTemplate && (
            <p className="flex items-center gap-1 text-[11px] text-amber-700">
              <AlertTriangle size={12} /> required for this lease
            </p>
          )}
        </div>

        <button
          onClick={build}
          disabled={blocked}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-md bg-emerald-600 px-4 py-2 text-sm font-semibold text-white enabled:hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {blocked ? <AlertTriangle size={16} /> : <FileDown size={16} />}
          {blocked ? 'Fix validation errors first' : contract.needsTermination ? 'Export both ETL files' : 'Export new contract ETL'}
        </button>
        {blocked && (
          <p className="mt-2 text-xs text-red-700">
            {report.errors.length} blocking issue{report.errors.length === 1 ? '' : 's'} in the validation report.
          </p>
        )}
        {error && (
          <p className="mt-2 flex items-center gap-1 text-xs text-red-700">
            <Loader2 size={12} /> {error}
          </p>
        )}
        {outcomes.map((o) => (
          <div key={o.filename} className="mt-2 flex items-start gap-2 text-xs text-slate-600">
            <CheckCircle2 size={13} className="mt-0.5 text-emerald-600" />
            <span>
              <span className="font-mono">{o.filename}</span>: {o.filledColumns.length} columns filled,{' '}
              {o.blankColumns.length} left blank
              {o.blankColumns.length > 0 && (
                <span className="block text-slate-400">blank: {o.blankColumns.join(', ')}</span>
              )}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
