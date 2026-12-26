export type UsageType = 'RESIDENTIAL' | 'COMMERCIAL' | 'INDUSTRIAL';
export type NationalityGroup = 'UAE' | 'GCC' | 'NON_GCC';
export type ActorRole = 'INDIVIDUAL_OWNER' | 'OWNER_COMPANY' | 'PMC' | 'REPRESENTATIVE';

export type Severity = 'ERROR' | 'WARNING' | 'INFO';

export interface ValidationIssue {
  code: string;
  field: string;
  severity: Severity;
  message: string;
  recommendation?: string;
}

export interface Installment {
  number: number;
  dueDate: string; // YYYY-MM-DD
  amount: number;
  method: 'CHEQUE' | 'CASH' | 'BANK_TRANSFER';
  chequeNumber?: string;
  bankName?: string;
}

export interface CoOccupant {
  fullName: string;
  emiratesId: string;
  dateOfBirth: string; // YYYY-MM-DD
  stayMonths: number;
}

export interface EjariContractDraft {
  // Property & Utility
  dewaPremiseNumber: string;
  titleDeedNumber: string;

  // DLD template value lists (checked against the official template)
  community: string;
  propertyType: string;
  propertySubType: string;
  floorLevel: string;
  tenantCountry: string;
  propertyStatus: 'APPROVED' | 'PENDING' | 'REJECTED' | 'BLOCKED' | 'APPROVAL_NOT_REQUESTED';
  hasPriorActiveEjari: boolean;
  priorEjariCancelled: boolean;

  // Actor & Authorization
  actorRole: ActorRole;
  isJointOwnership: boolean;
  primaryOwnerDesignated: boolean;
  poaValidUntil?: string; // YYYY-MM-DD
  managementContractActive?: boolean;

  // Parties & Identity
  ownerNameContract: string;
  ownerNameTitleDeed: string;
  tenantNameContract: string;
  tenantNameEmiratesId: string;
  tenantNationalityGroup: NationalityGroup;
  tenantEmiratesId?: string;
  tenantEmiratesIdExpiry?: string;
  tenantPassportNumber?: string;
  tenantVisaExpiry?: string;
  tenantTradeLicenseNumber?: string;
  tenantTradeLicenseExpiry?: string;
  dedInitialApprovalRef?: string;
  tenantMrzLine1?: string;
  tenantMrzLine2?: string;

  // Lease & Financials
  usageType: UsageType;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  annualRent: number;
  actualContractValue: number;
  securityDeposit: number;
  declaredPaymentCount: number;
  installments: Installment[];

  // 2026 Compliance
  coOccupants: CoOccupant[];
}

export interface ValidationReport {
  isValidForExport: boolean;
  dewaPremiseNormalized: string | null;
  computedAnnualHousingFee: number;
  computedInstallmentSum: number;
  estimatedOnlineRegistrationFee: number;
  estimatedTrusteeRegistrationFee: number;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  info: ValidationIssue[];
}
