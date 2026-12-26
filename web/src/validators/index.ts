import { EjariContractDraft, ValidationReport } from '../types/ejari';
import { validateDewaPremise } from './dewa';
import {
  validateFinancials,
  EJARI_FEE_ONLINE_AED,
  EJARI_FEE_TRUSTEE_AED
} from './financials';
import { validateParityAndCompliance } from './parity';
import { validateLookups } from './lookups';

export function validateContract(contract: EjariContractDraft): ValidationReport {
  const dewa = validateDewaPremise(contract.dewaPremiseNumber);
  const fin = validateFinancials(contract);
  const parityIssues = validateParityAndCompliance(contract);
  const lookupIssues = validateLookups(contract);

  const all = [...dewa.issues, ...fin.issues, ...parityIssues, ...lookupIssues];
  const errors = all.filter((i) => i.severity === 'ERROR');
  const warnings = all.filter((i) => i.severity === 'WARNING');
  const info = all.filter((i) => i.severity === 'INFO');

  return {
    isValidForExport: errors.length === 0,
    dewaPremiseNormalized: dewa.normalized,
    computedAnnualHousingFee: fin.housingFee,
    computedInstallmentSum: fin.installmentSum,
    estimatedOnlineRegistrationFee: EJARI_FEE_ONLINE_AED,
    estimatedTrusteeRegistrationFee: EJARI_FEE_TRUSTEE_AED,
    errors,
    warnings,
    info
  };
}
