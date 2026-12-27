import { describe, it, expect } from 'vitest';
import { validateContract } from '../src/validators';
import { validateDewaPremise } from '../src/validators/dewa';
import { demoContract } from '../src/data/contractDefaults';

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
    const report = validateContract(demoContract());
    expect(report.isValidForExport).toBe(true);
    expect(report.computedAnnualHousingFee).toBe(6000);
    expect(report.warnings.some((w) => w.code === 'CO_OCCUPANTS_REGISTRATION_REQUIRED')).toBe(true);
  });

  it('blocks export on failing sample', () => {
    const failing = {
      ...demoContract(),
      dewaPremiseNumber: '2006114824', // 10-digit account number, must reject
      hasPriorActiveEjari: true,
      priorEjariCancelled: false,
      needsTermination: false, // no termination block, so the gate stays a blocker
      declaredPaymentCount: 2,
      installments: [
        { number: 1, dueDate: '2027-01-01', amount: 30000, method: 'CHEQUE' as const },
        { number: 2, dueDate: '2027-07-01', amount: 30000, method: 'CHEQUE' as const },
      ],
    };
    const report = validateContract(failing);
    expect(report.isValidForExport).toBe(false);
    expect(report.errors.some((e) => e.code === 'DEWA_ACCOUNT_DETECTED')).toBe(true);
    expect(report.errors.some((e) => e.code === 'PRIOR_EJARI_ACTIVE')).toBe(true);
    // The DLD bulk template carries the rent total and the payment count, not an
    // installment schedule, so a sum mismatch must not block an export.
    expect(report.errors.some((e) => e.code === 'INSTALLMENT_SUM_MISMATCH')).toBe(false);
    expect(report.errors.some((e) => e.code === 'INSTALLMENT_COUNT_MISMATCH')).toBe(false);
  });
});
