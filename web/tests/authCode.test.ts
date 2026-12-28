import { describe, expect, it } from 'vitest';
import { isValidSignInCode, normaliseSignInCode, safeNext } from '../src/auth/codeValidation';

describe('sign-in code validation', () => {
  it('accepts a 6-digit authenticator code', () => {
    expect(isValidSignInCode('123456')).toBe(true);
    expect(isValidSignInCode(' 123456 ')).toBe(true);
  });

  it('accepts a 10-character hex recovery code in either case', () => {
    expect(isValidSignInCode('A1B2C3D4E5')).toBe(true);
    expect(isValidSignInCode('a1b2c3d4e5')).toBe(true);
    expect(normaliseSignInCode('a1b2c3d4e5')).toBe('A1B2C3D4E5');
  });

  it('rejects short, non-numeric and wrong-length codes before submit', () => {
    for (const bad of ['', '123', '12345', '1234567', 'abcdef', 'abcdefghij', 'ABCDE12345F', '12 34 56']) {
      expect(isValidSignInCode(bad), bad).toBe(false);
    }
  });

  it('rejects lowercase-only 6 hex letters, which is neither shape', () => {
    expect(isValidSignInCode('abcdef')).toBe(false);
  });
});
describe('post sign-in destination', () => {
  it('keeps same-site paths and refuses external ones', () => {
    expect(safeNext('/dashboard')).toBe('/dashboard');
    expect(safeNext('/admin?x=1')).toBe('/admin?x=1');
    expect(safeNext('//evil.example')).toBe('/dashboard');
    expect(safeNext('https://evil.example')).toBe('/dashboard');
    expect(safeNext(null)).toBe('/dashboard');
  });
});
