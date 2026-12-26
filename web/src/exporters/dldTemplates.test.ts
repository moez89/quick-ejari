import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { fillCreateTemplate, fillTerminateTemplate, terminationCode } from '../exporters/dldTemplates';
import { blankContract, demoContract } from '../data/contractDefaults';
import { validateContract } from '../validators';

/** Builds the shape of a DLD workbook: bilingual headers on rows 4-5, data from row 7. */
function templateBuffer(headers: string[], extraSheet?: Record<string, unknown[][]>): ArrayBuffer {
  // SheetJS drops all-empty rows, so rows 1-4 carry a placeholder the way the
  // real template carries its Arabic/English header block.
  const rows: unknown[][] = [['r1'], ['r2'], ['r3'], ['AR'], headers];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
  for (const [name, data] of Object.entries(extraSheet ?? {})) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(data), name);
  }
  return XLSX.write(wb, { type: 'array', bookType: 'biff8' }) as ArrayBuffer;
}

const CREATE_HEADERS = [
  'SN', 'Owner No.', 'Property Rent Approval Number', 'Property Reference Number',
  'Tenant Name (EN)', 'Tenant Name (AR)', 'Tenant Number', 'Nationality', 'Nationality Code',
  'Passport No', 'Emirates ID', 'License Issuer', 'License Issuer Code', 'Trade.L.No',
  'License State', 'License State Code', 'Mobile No', 'Visa No', 'P.O. Box', 'Email',
  'Date of Birth', 'EID Expiry Date', 'Start Date', 'End Date', 'Grace Starting Date',
  'Grace Ending Date', 'Count of Payments', 'Rent Amount', 'Contract Reference Number',
  'Shell and Core Properties', 'Code', 'Move-In Date', 'Move-Out Date', 'Move-Out Contract Number',
];

const TERMINATE_HEADERS = [
  'SN', 'Contract Number', 'PMS reference number', 'Tenant Number',
  'Termination Code', 'Termination Reason', 'Reason Description', 'Termination Date',
];

function cell(wb: XLSX.WorkBook, row: number, col: number): XLSX.CellObject | undefined {
  return wb.Sheets[wb.SheetNames[0]][XLSX.utils.encode_cell({ r: row, c: col })] as XLSX.CellObject | undefined;
}

describe('create template fill', () => {
  const contract = demoContract();

  it('starts writing at Excel row 7 and leaves headers alone', () => {
    const out = fillCreateTemplate(templateBuffer(CREATE_HEADERS), contract);
    expect(cell(out.workbook, 4, 0)?.v).toBe('SN');
    expect(cell(out.workbook, 5, 0)).toBeUndefined();
    expect(cell(out.workbook, 6, 0)?.v).toBe(1);
    expect(cell(out.workbook, 6, 4)?.v).toBe('Tariq Al Mansoori');
  });

  it('writes dates as dd-mmm-yyyy strings, not Excel serials', () => {
    const out = fillCreateTemplate(templateBuffer(CREATE_HEADERS), contract);
    const start = cell(out.workbook, 6, 22);
    expect(start?.t).toBe('s');
    expect(start?.v).toBe('01-Jan-2027');
    expect(cell(out.workbook, 6, 23)?.v).toBe('31-Dec-2027');
  });

  it('keeps the EID as a string so leading zeros survive', () => {
    const out = fillCreateTemplate(templateBuffer(CREATE_HEADERS), contract);
    const eid = cell(out.workbook, 6, 10);
    expect(eid?.t).toBe('s');
    expect(eid?.v).toBe('784-1990-1234567-1');
  });

  it('reports the columns it could not fill instead of inventing values', () => {
    const out = fillCreateTemplate(templateBuffer(CREATE_HEADERS), contract);
    expect(out.blankColumns).toContain('Owner No.');
    expect(out.blankColumns).toContain('Nationality Code');
    expect(out.filledColumns).toContain('Tenant Name (EN)');
    expect(cell(out.workbook, 6, 1)).toBeUndefined();
  });

  it('keeps the lookup sheets intact', () => {
    const out = fillCreateTemplate(
      templateBuffer(CREATE_HEADERS, { DATA: [['Community'], ['AL Asbaq']], LookupValues: [['Country', 'Code'], ['India', 'IN']] }),
      contract,
    );
    expect(out.workbook.SheetNames).toContain('DATA');
    expect(out.workbook.SheetNames).toContain('LookupValues');
  });

  it('blank contract produces an empty data row, not a row of defaults', () => {
    const out = fillCreateTemplate(templateBuffer(CREATE_HEADERS), blankContract());
    expect(cell(out.workbook, 6, 27)).toBeUndefined();
    expect(out.filledColumns).toEqual(['SN']);
  });
});

describe('termination template fill', () => {
  it('maps the reason to the DLD code', () => {
    expect(terminationCode('By the owner')).toBe(1);
    expect(terminationCode('By the tenant')).toBe(2);
    expect(terminationCode('Others')).toBe(-1);
    expect(terminationCode('not a reason')).toBeUndefined();
  });

  it('writes code, reason and dd-mmm-yyyy date from row 7', () => {
    const out = fillTerminateTemplate(templateBuffer(TERMINATE_HEADERS), {
      contractNumber: '2026-99312',
      pmsReferenceNumber: 'PMS-77120',
      tenantNumber: 'T-556677',
      terminationReason: 'By the tenant',
      reasonDescription: '',
      terminationDate: '2026-12-31',
    });
    expect(cell(out.workbook, 6, 1)?.v).toBe('2026-99312');
    expect(cell(out.workbook, 6, 4)?.v).toBe(2);
    expect(cell(out.workbook, 6, 5)?.v).toBe('By the tenant');
    expect(cell(out.workbook, 6, 7)?.v).toBe('31-Dec-2026');
  });
});

describe('prior Ejari gating', () => {
  const codes = (c: ReturnType<typeof demoContract>) => validateContract(c).warnings.concat(validateContract(c).errors).map((i) => i.code);

  it('blocks when the prior tenancy is live and no termination is recorded', () => {
    const c = demoContract();
    c.needsTermination = true;
    c.hasPriorActiveEjari = true;
    c.priorEjariCancelled = false;
    expect(codes(c)).toContain('PRIOR_EJARI_ACTIVE');
    expect(validateContract(c).isValidForExport).toBe(false);
  });

  it('allows export once the termination block is complete, as a sequencing warning', () => {
    const c = demoContract();
    c.needsTermination = true;
    c.hasPriorActiveEjari = true;
    c.priorEjariCancelled = false;
    c.termination = {
      contractNumber: '2026-99312',
      pmsReferenceNumber: 'PMS-77120',
      tenantNumber: 'T-556677',
      terminationReason: 'By the tenant',
      reasonDescription: '',
      terminationDate: '2026-12-31',
    };
    expect(codes(c)).toContain('PRIOR_EJARI_TERMINATION_QUEUED');
    expect(validateContract(c).isValidForExport).toBe(true);
  });

  it('fails when the termination date lands after the new start date', () => {
    const c = demoContract();
    c.needsTermination = true;
    c.hasPriorActiveEjari = true;
    c.priorEjariCancelled = false;
    c.termination = {
      contractNumber: '2026-99312',
      pmsReferenceNumber: '',
      tenantNumber: '',
      terminationReason: 'By the owner',
      reasonDescription: '',
      terminationDate: '2027-06-01',
    };
    expect(codes(c)).toContain('TERMINATION_AFTER_START');
    expect(validateContract(c).isValidForExport).toBe(false);
  });
});
