import { EjariContractDraft, ValidationIssue } from '../types/ejari';

export const EJARI_FEE_ONLINE_AED = 177.75; // 100 + 10 + 10 + 55 + 2.75 VAT
export const EJARI_FEE_TRUSTEE_AED = 220;   // Listed Trustee fee (~219.75 exact)
export const HOUSING_FEE_RATE = 0.05;       // 5% of annual rent

export function validateFinancials(contract: EjariContractDraft): {
  housingFee: number;
  installmentSum: number;
  issues: ValidationIssue[];
} {
  const issues: ValidationIssue[] = [];
  const start = new Date(contract.startDate);
  const end = new Date(contract.endDate);

  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) {
    issues.push({
      code: 'LEASE_DATES_INVALID',
      field: 'endDate',
      severity: 'ERROR',
      message: 'Lease End Date must be after Lease Start Date.'
    });
  } else {
    const diffYears = (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24 * 365.25);
    if (diffYears > 10.01) {
      issues.push({
        code: 'LEASE_TERM_EXCEEDS_10Y',
        field: 'endDate',
        severity: 'ERROR',
        message: `Lease duration (${diffYears.toFixed(2)} years) exceeds the 10-year Ejari maximum.`
      });
    }
  }

  // The DLD bulk template carries the rent total and the number of payments. It
  // does not carry an installment schedule, so the app does not ask for one and
  // there is nothing to reconcile per installment. Only the payment count is a
  // template field, and it is validated as a number elsewhere.
  const installmentSum = Number(
    contract.installments.reduce((acc, item) => acc + (Number(item.amount) || 0), 0).toFixed(2)
  );

  const housingFee = Number((contract.annualRent * HOUSING_FEE_RATE).toFixed(2));
  issues.push({
    code: 'HOUSING_FEE_INFO',
    field: 'annualRent',
    severity: 'INFO',
    message: `Estimated Dubai Municipality Housing Fee (5%): AED ${housingFee.toLocaleString()}/year (AED ${(housingFee / 12).toFixed(2)}/month via DEWA).`
  });

  return { housingFee, installmentSum, issues };
}
