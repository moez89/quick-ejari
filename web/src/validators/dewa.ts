import { ValidationIssue } from '../types/ejari';

export interface DewaResult {
  normalized: string | null;
  issues: ValidationIssue[];
}

/**
 * Enforces DLD's 2026 requirement: exact 9-digit DEWA Premise Number.
 * Strips dashes/spaces, preserves leading zeros, rejects Account/BP numbers.
 */
export function validateDewaPremise(raw: string): DewaResult {
  const issues: ValidationIssue[] = [];
  if (!raw || !raw.trim()) {
    issues.push({
      code: 'DEWA_MISSING',
      field: 'dewaPremiseNumber',
      severity: 'ERROR',
      message: 'DEWA Premise Number is required.',
      recommendation: 'Use the fixed 9-digit Premise Number from the DEWA bill or unit plate.'
    });
    return { normalized: null, issues };
  }

  const cleaned = raw.replace(/[\s-]/g, '');

  if (!/^\d+$/.test(cleaned)) {
    issues.push({
      code: 'DEWA_NON_NUMERIC',
      field: 'dewaPremiseNumber',
      severity: 'ERROR',
      message: `DEWA Premise Number "${raw}" contains non-numeric characters.`,
      recommendation: 'Enter digits only (dashes are automatically stripped).'
    });
    return { normalized: null, issues };
  }

  if (cleaned.length === 10) {
    issues.push({
      code: 'DEWA_ACCOUNT_DETECTED',
      field: 'dewaPremiseNumber',
      severity: 'ERROR',
      message: `Length is 10 digits ("${cleaned}"). This looks like a DEWA Account/BP number, not a Premise Number.`,
      recommendation: 'Replace with the fixed 9-digit DEWA Premise Number; Account Numbers are rejected by Ejari.'
    });
    return { normalized: null, issues };
  }

  if (cleaned.length !== 9) {
    issues.push({
      code: 'DEWA_INVALID_LENGTH',
      field: 'dewaPremiseNumber',
      severity: 'ERROR',
      message: `DEWA Premise Number must be exactly 9 digits (got ${cleaned.length}).`,
      recommendation: 'Verify leading zeros were not stripped by Excel.'
    });
    return { normalized: null, issues };
  }

  return { normalized: cleaned, issues };
}
