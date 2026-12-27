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

  // Termination of a prior Ejari on the same unit (drives the second ETL file)
  needsTermination: boolean;
  termination: TerminationDetails;

  // DLD identifiers that the create template expects but the packet may not carry
  ownerNumber?: string;
  propertyRentApprovalNumber?: string;
  propertyReferenceNumber?: string;
  tenantNumber?: string;
}

export interface TerminationDetails {
  contractNumber: string;      // prior Ejari contract number being cancelled
  pmsReferenceNumber: string;  // PMS reference of that contract
  tenantNumber: string;        // tenant number as registered
  terminationReason: string;   // one of TERMINATION_REASONS
  reasonDescription: string;   // free text, required when reason is "Others"
  terminationDate: string;     // YYYY-MM-DD
}

export type FieldSource = 'manual' | 'ocr' | 'demo';

/** Where each contract value came from. Absent entry means the field is empty. */
export interface FieldProvenance {
  source: FieldSource;
  doc?: string;
  page?: number;
  confidence?: number;
}

export type ProvenanceMap = Record<string, FieldProvenance>;

/** What the intake hands back when a document writes into the contract draft. */
export interface ApplyMeta {
  keys: string[];
  fields: string[];
  doc?: string;
  page?: number;
  confidence: Record<string, number>;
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
