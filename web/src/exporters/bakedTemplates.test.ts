import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { fillCreateTemplate, fillTerminateTemplate } from './dldTemplates';
import { demoContract } from '../data/contractDefaults';

/**
 * The two DLD workbooks now ship with the app, so these tests fill the real
 * files from web/public/templates rather than a synthetic stand-in. If DLD
 * changes a column or a sheet name, these fail instead of the operator finding
 * out at upload time.
 *
 * The files are government forms, not tenant data: nothing here is personal.
 */
const template = (name: string): ArrayBuffer => {
  const path = fileURLToPath(new URL(`../../public/templates/${name}`, import.meta.url));
  const bytes = readFileSync(path);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
};

const readCell = (workbook: XLSX.WorkBook, sheetName: string, row: number, col: number) => {
  const sheet = workbook.Sheets[sheetName] ?? workbook.Sheets[workbook.SheetNames[0]];
  const cell = sheet[XLSX.utils.encode_cell({ r: row, c: col })];
  return cell ? cell.v : undefined;
};

describe('shipped DLD workbooks', () => {
  it('fills the real create-contract template from row 7 with dd-mmm-yyyy dates', () => {
    const contract = {
      ...demoContract(),
      tenantNameContract: 'Synthetic Tenant',
      tenantEmiratesId: '784-1990-1234567-1',
      startDate: '2027-01-01',
      endDate: '2027-12-31',
      annualRent: 120000,
      declaredPaymentCount: 4,
    };

    const outcome = fillCreateTemplate(template('create_contract_template-v2.xls'), contract);
    const sheet = outcome.workbook.SheetNames[0];

    expect(outcome.filename).toBe('create_contract_ETL.xls');
    expect(outcome.filledColumns.length).toBeGreaterThan(5);
    // Serial number sits in the first data row, which is Excel row 7.
    expect(String(readCell(outcome.workbook, sheet, 6, 0))).toBe('1');
    // Scan the whole data row: values, not column labels.
    const row = Array.from({ length: 34 }, (_, c) => readCell(outcome.workbook, sheet, 6, c)).map((v) => String(v ?? ''));
    expect(row).toContain('Synthetic Tenant');
    expect(row.some((v) => v === '01-Jan-2027')).toBe(true);
    // Dates must be text in the DLD format, not a serial number.
    expect(row.some((v) => /^\d{5}$/.test(v))).toBe(false);
    expect(outcome.filledColumns.some((c) => c.toLowerCase().includes('terminate'))).toBe(false);
  });

  it('fills the real termination template and maps the reason code', () => {
    const outcome = fillTerminateTemplate(template('terminate_contract_template-v2.xls'), {
      contractNumber: 'TD-2026-88412',
      pmsReferenceNumber: 'PMS-2026-0001',
      tenantNumber: 'T-556677',
      terminationReason: 'By the tenant',
      reasonDescription: '',
      terminationDate: '2026-12-31',
    });

    expect(outcome.filename).toBe('terminate_contract_ETL.xls');
    expect(outcome.filledColumns.length).toBeGreaterThan(2);
    const sheet = outcome.workbook.SheetNames[0];
    const row = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => readCell(outcome.workbook, sheet, 6, c));
    expect(row.some((v) => String(v) === '31-Dec-2026')).toBe(true);
    // Reason 2 is "By the tenant" in the DLD termination list.
    expect(row.some((v) => String(v) === '2')).toBe(true);
  });
});
