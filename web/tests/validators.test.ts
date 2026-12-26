import { describe, it, expect } from 'vitest';
import { validateContract } from '../src/validators';
import { validateDewaPremise } from '../src/validators/dewa';
import { SAMPLE_VALID_CONTRACT, SAMPLE_FAILING_CONTRACT } from '../src/data/sampleContracts';

describe('DEWA Premise Number validator', () => {
  it('normalizes dashed 9-digit premise and preserves leading zero', () => {
    const res = validateDewaPremise('039-31234-5');
    expect(res.normalized).toBe('039312345');
    expect(res.issues).toHaveLength(0);
  });

  it('rejects 10-digit DEWA Account/BP numbers', () => {
    const res = validateDewaPremise('2006114824');
    expect(res.normalized).toBeNull();
    expect(res.issues[0].code).toBe('DEWA_ACCOUNT_DETECTED');
  });
});

describe('Contract orchestrator', () => {
  it('passes valid sample and flags co-occupants warning', () => {
    const report = validateContract(SAMPLE_VALID_CONTRACT);
    expect(report.isValidForExport).toBe(true);
    expect(report.computedAnnualHousingFee).toBe(6000);
    expect(report.warnings.some((w) => w.code === 'CO_OCCUPANTS_REGISTRATION_REQUIRED')).toBe(true);
  });

  it('blocks export on failing sample', () => {
    const report = validateContract(SAMPLE_FAILING_CONTRACT);
    expect(report.isValidForExport).toBe(false);
    expect(report.errors.some((e) => e.code === 'DEWA_ACCOUNT_DETECTED')).toBe(true);
    expect(report.errors.some((e) => e.code === 'PRIOR_EJARI_ACTIVE')).toBe(true);
    expect(report.errors.some((e) => e.code === 'INSTALLMENT_SUM_MISMATCH')).toBe(true);
  });
});
