import * as XLSX from 'xlsx';
import { EjariContractDraft, ValidationReport } from '../types/ejari';

/**
 * Generates a DLD-ready Bulk Upload staging workbook (.xlsx) client-side.
 * Leading zeros in DEWA Premise Number are preserved by forcing string cell type.
 */
export function exportValidatedWorkbook(
  contracts: Array<{ contract: EjariContractDraft; report: ValidationReport }>,
  filename = 'quick-ejari-validated-bulk-2026.xlsx'
): void {
  const rows = contracts
    .filter((entry) => entry.report.isValidForExport)
    .map(({ contract, report }) => ({
      DEWA_Premise_Number: report.dewaPremiseNormalized ?? '',
      Title_Deed_Number: contract.titleDeedNumber,
      Usage_Type: contract.usageType,
      Owner_Name: contract.ownerNameContract,
      Tenant_Name: contract.tenantNameContract,
      Tenant_Emirates_ID: contract.tenantEmiratesId ?? '',
      Start_Date: contract.startDate,
      End_Date: contract.endDate,
      Annual_Rent_AED: contract.annualRent,
      Actual_Contract_Value_AED: contract.actualContractValue,
      Security_Deposit_AED: contract.securityDeposit,
      No_Of_Payments: contract.declaredPaymentCount,
      Housing_Fee_5Pct_AED: report.computedAnnualHousingFee,
      Online_Fee_AED: report.estimatedOnlineRegistrationFee,
      Co_Occupants_Count: contract.coOccupants.length
    }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Ejari_Bulk_New');
  XLSX.writeFile(workbook, filename);
}
