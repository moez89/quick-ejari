import { EjariContractDraft, ValidationIssue } from '../types/ejari';
import { verifyTd3MrzLine2 } from './mrz';

function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function validateParityAndCompliance(contract: EjariContractDraft): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const start = new Date(contract.startDate);

  // Property status gate
  if (contract.propertyStatus !== 'APPROVED') {
    issues.push({
      code: 'PROPERTY_NOT_APPROVED',
      field: 'propertyStatus',
      severity: 'ERROR',
      message: `Property status is "${contract.propertyStatus}". Tenancy contracts are allowed only on APPROVED properties.`
    });
  }

  // Prior active Ejari gate
  if (contract.hasPriorActiveEjari && !contract.priorEjariCancelled) {
    issues.push({
      code: 'PRIOR_EJARI_ACTIVE',
      field: 'priorEjariCancelled',
      severity: 'ERROR',
      message: 'A prior active Ejari exists on this unit and must be cancelled before new registration.'
    });
  }

  // PMC / Representative checks
  if (contract.actorRole === 'PMC' && !contract.managementContractActive) {
    issues.push({
      code: 'PMC_CONTRACT_MISSING',
      field: 'managementContractActive',
      severity: 'ERROR',
      message: 'PMC registration requires an active Management Contract (M).'
    });
  }

  if (contract.actorRole === 'REPRESENTATIVE') {
    if (!contract.poaValidUntil || new Date(contract.poaValidUntil) < start) {
      issues.push({
        code: 'POA_EXPIRED_OR_MISSING',
        field: 'poaValidUntil',
        severity: 'ERROR',
        message: 'Representative Power of Attorney (POA) is missing or expires before the lease start date.'
      });
    }
  }

  // Joint ownership
  if (contract.isJointOwnership && !contract.primaryOwnerDesignated) {
    issues.push({
      code: 'JOINT_OWNER_PRIMARY_MISSING',
      field: 'primaryOwnerDesignated',
      severity: 'ERROR',
      message: 'Joint ownership requires a designated Primary Owner.'
    });
  }

  // Name parity checks
  if (normalizeName(contract.ownerNameContract) !== normalizeName(contract.ownerNameTitleDeed)) {
    issues.push({
      code: 'OWNER_NAME_MISMATCH',
      field: 'ownerNameContract',
      severity: 'WARNING',
      message: 'Owner name on contract does not exactly match Title Deed.'
    });
  }

  if (normalizeName(contract.tenantNameContract) !== normalizeName(contract.tenantNameEmiratesId)) {
    issues.push({
      code: 'TENANT_NAME_MISMATCH',
      field: 'tenantNameContract',
      severity: 'WARNING',
      message: 'Tenant name on contract does not exactly match Emirates ID.'
    });
  }

  // Nationality-gated ID & expiry checks
  if (contract.tenantEmiratesIdExpiry && new Date(contract.tenantEmiratesIdExpiry) < start) {
    issues.push({
      code: 'EMIRATES_ID_EXPIRED',
      field: 'tenantEmiratesIdExpiry',
      severity: 'ERROR',
      message: 'Tenant Emirates ID expires before the lease start date.'
    });
  }

  if (contract.tenantNationalityGroup === 'NON_GCC' && contract.tenantVisaExpiry) {
    if (new Date(contract.tenantVisaExpiry) < start) {
      issues.push({
        code: 'VISA_EXPIRED',
        field: 'tenantVisaExpiry',
        severity: 'ERROR',
        message: 'Non-GCC tenant residence visa expires before the lease start date.'
      });
    }
  }

  // Commercial DED check
  if (contract.usageType === 'COMMERCIAL' && !contract.dedInitialApprovalRef?.trim()) {
    issues.push({
      code: 'DED_APPROVAL_MISSING',
      field: 'dedInitialApprovalRef',
      severity: 'WARNING',
      message: 'Commercial lease missing DED initial approval or trade license reference.'
    });
  }

  // Optional MRZ check
  if (contract.tenantMrzLine2) {
    const mrz = verifyTd3MrzLine2(contract.tenantMrzLine2);
    if (!mrz.valid) {
      issues.push({
        code: 'MRZ_INVALID',
        field: 'tenantMrzLine2',
        severity: 'ERROR',
        message: `MRZ check failed: ${mrz.reason}`
      });
    }
  }

  // 2026 Co-occupant compliance prompt
  const longTermOccupants = contract.coOccupants.filter((o) => o.stayMonths >= 1);
  if (longTermOccupants.length > 0) {
    issues.push({
      code: 'CO_OCCUPANTS_REGISTRATION_REQUIRED',
      field: 'coOccupants',
      severity: 'WARNING',
      message: `${longTermOccupants.length} co-occupant(s) staying 1+ month must be registered via DLD's free "Manage Occupants Data" service (Emirates ID + DOB under UAE PASS).`
    });
  }

  return issues;
}
