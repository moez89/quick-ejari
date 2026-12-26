const CHAR_WEIGHTS = [7, 3, 1];

function charValue(ch: string): number {
  if (ch >= '0' && ch <= '9') return ch.charCodeAt(0) - 48;
  if (ch >= 'A' && ch <= 'Z') return ch.charCodeAt(0) - 55; // A=10 .. Z=35
  if (ch === '<') return 0;
  return 0;
}

export function computeMrzCheckDigit(input: string): string {
  let sum = 0;
  for (let i = 0; i < input.length; i++) {
    sum += charValue(input[i].toUpperCase()) * CHAR_WEIGHTS[i % 3];
  }
  return String(sum % 10);
}

/**
 * Validates TD3 Passport MRZ Line 2 check digits (ICAO Doc 9303).
 */
export function verifyTd3MrzLine2(line2: string): { valid: boolean; reason?: string } {
  const normalized = line2.trim().toUpperCase();
  if (normalized.length !== 44) {
    return { valid: false, reason: `TD3 MRZ line 2 must be 44 characters (got ${normalized.length}).` };
  }
  const docNum = normalized.slice(0, 9);
  const docNumCheck = normalized[9];
  const dob = normalized.slice(13, 19);
  const dobCheck = normalized[19];
  const expiry = normalized.slice(21, 27);
  const expiryCheck = normalized[27];

  if (computeMrzCheckDigit(docNum) !== docNumCheck) {
    return { valid: false, reason: 'Passport number MRZ check digit mismatch.' };
  }
  if (computeMrzCheckDigit(dob) !== dobCheck) {
    return { valid: false, reason: 'Date of birth MRZ check digit mismatch.' };
  }
  if (computeMrzCheckDigit(expiry) !== expiryCheck) {
    return { valid: false, reason: 'Expiry date MRZ check digit mismatch.' };
  }
  return { valid: true };
}
