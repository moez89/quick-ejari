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

  const installmentSum = Number(
    contract.installments.reduce((acc, item) => acc + (Number(item.amount) || 0), 0).toFixed(2)
  );

  if (contract.declaredPaymentCount !== contract.installments.length) {
    issues.push({
      code: 'INSTALLMENT_COUNT_MISMATCH',
      field: 'declaredPaymentCount',
      severity: 'ERROR',
      message: `Declared payment count (${contract.declaredPaymentCount}) does not match installment rows (${contract.installments.length}).`
    });
  }

  if (Math.abs(installmentSum - contract.actualContractValue) > 0.01) {
    issues.push({
      code: 'INSTALLMENT_SUM_MISMATCH',
      field: 'actualContractValue',
      severity: 'ERROR',
      message: `Sum of installments (AED ${installmentSum.toLocaleString()}) does not equal Actual Contract Value (AED ${contract.actualContractValue.toLocaleString()}).`
    });
  }

  const housingFee = Number((contract.annualRent * HOUSING_FEE_RATE).toFixed(2));
  issues.push({
    code: 'HOUSING_FEE_INFO',
    field: 'annualRent',
    severity: 'INFO',
    message: `Estimated Dubai Municipality Housing Fee (5%): AED ${housingFee.toLocaleString()}/year (AED ${(housingFee / 12).toFixed(2)}/month via DEWA).`
  });

  return { housingFee, installmentSum, issues };
}
