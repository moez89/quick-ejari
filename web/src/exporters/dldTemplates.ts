import * as XLSX from 'xlsx';
import { EjariContractDraft, TerminationDetails } from '../types/ejari';
import { TERMINATION_REASONS } from '../data/contractDefaults';
import { toDdMmmYyyy } from '../utils/dates';

/**
 * Writes the official DLD bulk workbook that ships with the app.
 *
 * The two v2 workbooks live in web/public/templates and are loaded at runtime;
 * the operator never has to hunt for a government file, and the layout cannot
 * drift from what was tested. Header rows are left untouched and data starts at
 * Excel row 7 (zero-based row index 6), which is where DLD's parser expects it.
 */

const FIRST_DATA_ROW = 6; // Excel row 7

type Cell = string | number | undefined;

function put(sheet: XLSX.WorkSheet, row: number, col: number, value: Cell): boolean {
  if (value === undefined || value === null || value === '') return false;
  const addr = XLSX.utils.encode_cell({ r: row, c: col });
  // Strings keep leading zeros (DEWA numbers, EIDs) out of Excel's numeric path.
  sheet[addr] = typeof value === 'number'
    ? { t: 'n', v: value }
    : { t: 's', v: String(value) };
  return true;
}

function readTemplate(buffer: ArrayBuffer): XLSX.WorkBook {
  return XLSX.read(buffer, { type: 'array', cellStyles: true, cellNF: true });
}

export interface ExportOutcome {
  filename: string;
  workbook: XLSX.WorkBook;
  filledColumns: string[];
  blankColumns: string[];
}

export function fillCreateTemplate(buffer: ArrayBuffer, contract: EjariContractDraft, sn = 1): ExportOutcome {
  const wb = readTemplate(buffer);
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const row = FIRST_DATA_ROW;

  const columns: Array<[string, number, Cell]> = [
    ['SN', 0, sn],
    ['Owner No.', 1, contract.ownerNumber],
    ['Property Rent Approval Number', 2, contract.propertyRentApprovalNumber],
    ['Property Reference Number', 3, contract.propertyReferenceNumber || contract.titleDeedNumber],
    ['Tenant Name (EN)', 4, contract.tenantNameContract],
    ['Tenant Name (AR)', 5, undefined],
    ['Tenant Number', 6, contract.tenantNumber],
    ['Nationality', 7, contract.tenantCountry],
    ['Nationality Code', 8, undefined],
    ['Passport No', 9, contract.tenantPassportNumber],
    ['Emirates ID', 10, contract.tenantEmiratesId],
    ['License Issuer', 11, undefined],
    ['License Issuer Code', 12, undefined],
    ['Trade.L.No', 13, contract.tenantTradeLicenseNumber],
    ['License State', 14, undefined],
    ['License State Code', 15, undefined],
    ['Mobile No', 16, undefined],
    ['Visa No', 17, undefined],
    ['P.O. Box', 18, undefined],
    ['Email', 19, undefined],
    ['Date of Birth', 20, undefined],
    ['EID Expiry Date', 21, toDdMmmYyyy(contract.tenantEmiratesIdExpiry)],
    ['Start Date', 22, toDdMmmYyyy(contract.startDate)],
    ['End Date', 23, toDdMmmYyyy(contract.endDate)],
    ['Grace Starting Date', 24, undefined],
    ['Grace Ending Date', 25, undefined],
    ['Count of Payments', 26, contract.declaredPaymentCount || undefined],
    ['Rent Amount', 27, contract.annualRent || undefined],
    ['Contract Reference Number', 28, undefined],
    ['Shell and Core Properties', 29, undefined],
    ['Code', 30, undefined],
    ['Move-In Date', 31, undefined],
    ['Move-Out Date', 32, undefined],
    ['Move-Out Contract Number', 33, undefined],
  ];

  const filledColumns: string[] = [];
  const blankColumns: string[] = [];
  for (const [label, col, value] of columns) {
    if (put(sheet, row, col, value)) filledColumns.push(label);
    else blankColumns.push(label);
  }

  const ref = sheet['!ref'];
  if (!ref) sheet['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: row, c: 33 } });

  return { filename: 'create_contract_ETL.xls', workbook: wb, filledColumns, blankColumns };
}

export function terminationCode(reason: string): number | undefined {
  return TERMINATION_REASONS.find((r) => r.label === reason)?.code;
}

export function fillTerminateTemplate(buffer: ArrayBuffer, details: TerminationDetails, sn = 1): ExportOutcome {
  const wb = readTemplate(buffer);
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const row = FIRST_DATA_ROW;

  const columns: Array<[string, number, Cell]> = [
    ['SN', 0, sn],
    ['Contract Number', 1, details.contractNumber],
    ['PMS reference number', 2, details.pmsReferenceNumber],
    ['Tenant Number', 3, details.tenantNumber],
    ['Termination Code', 4, terminationCode(details.terminationReason)],
    ['Termination Reason', 5, details.terminationReason],
    ['Reason Description', 6, details.reasonDescription],
    ['Termination Date', 7, toDdMmmYyyy(details.terminationDate)],
  ];

  const filledColumns: string[] = [];
  const blankColumns: string[] = [];
  for (const [label, col, value] of columns) {
    if (put(sheet, row, col, value)) filledColumns.push(label);
    else blankColumns.push(label);
  }

  return { filename: 'terminate_contract_ETL.xls', workbook: wb, filledColumns, blankColumns };
}

export function downloadWorkbook(outcome: ExportOutcome): void {
  XLSX.writeFile(outcome.workbook, outcome.filename, { bookType: 'biff8', compression: false });
}
