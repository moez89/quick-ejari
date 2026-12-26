import { EjariContractDraft } from '../types/ejari';

/** Every contract starts empty. No demo data is ever loaded implicitly. */
export function blankContract(): EjariContractDraft {
  return {
    dewaPremiseNumber: '',
    titleDeedNumber: '',
    community: '',
    propertyType: '',
    propertySubType: '',
    floorLevel: '',
    tenantCountry: '',
    propertyStatus: 'APPROVAL_NOT_REQUESTED',
    hasPriorActiveEjari: false,
    priorEjariCancelled: true,
    actorRole: 'INDIVIDUAL_OWNER',
    isJointOwnership: false,
    primaryOwnerDesignated: true,
    managementContractActive: false,
    ownerNameContract: '',
    ownerNameTitleDeed: '',
    tenantNameContract: '',
    tenantNameEmiratesId: '',
    tenantNationalityGroup: 'UAE',
    usageType: 'RESIDENTIAL',
    startDate: '',
    endDate: '',
    annualRent: 0,
    actualContractValue: 0,
    securityDeposit: 0,
    declaredPaymentCount: 0,
    installments: [],
    coOccupants: [],
    needsTermination: false,
    termination: {
      contractNumber: '',
      pmsReferenceNumber: '',
      tenantNumber: '',
      terminationReason: '',
      reasonDescription: '',
      terminationDate: '',
    },
  };
}

/** Explicitly loaded demo only. Synthetic, never derived from a real packet. */
export function demoContract(): EjariContractDraft {
  return {
    ...blankContract(),
    dewaPremiseNumber: '039-31234-5',
    titleDeedNumber: 'TD-2026-88412',
    community: 'AL BARSHA SOUTH FOURTH',
    propertyType: 'Building',
    propertySubType: '2 bed rooms+hall',
    floorLevel: '3.0',
    tenantCountry: 'Emirates',
    propertyStatus: 'APPROVED',
    hasPriorActiveEjari: false,
    priorEjariCancelled: true,
    actorRole: 'PMC',
    managementContractActive: true,
    ownerNameContract: 'Al Noor Properties LLC',
    ownerNameTitleDeed: 'Al Noor Properties LLC',
    tenantNameContract: 'Tariq Al Mansoori',
    tenantNameEmiratesId: 'Tariq Al Mansoori',
    tenantEmiratesId: '784-1990-1234567-1',
    tenantEmiratesIdExpiry: '2028-05-01',
    startDate: '2027-01-01',
    endDate: '2027-12-31',
    annualRent: 120000,
    actualContractValue: 120000,
    securityDeposit: 6000,
    declaredPaymentCount: 4,
    installments: [
      { number: 1, dueDate: '2027-01-01', amount: 30000, method: 'CHEQUE', chequeNumber: '000101' },
      { number: 2, dueDate: '2027-04-01', amount: 30000, method: 'CHEQUE', chequeNumber: '000102' },
      { number: 3, dueDate: '2027-07-01', amount: 30000, method: 'CHEQUE', chequeNumber: '000103' },
      { number: 4, dueDate: '2027-10-01', amount: 30000, method: 'CHEQUE', chequeNumber: '000104' },
    ],
    coOccupants: [
      { fullName: 'Aisha Al Mansoori', emiratesId: '784-1992-7654321-2', dateOfBirth: '1992-08-14', stayMonths: 12 },
    ],
  };
}

/** Termination reasons and their DLD codes, taken from the terminate template Lookup sheet. */
export const TERMINATION_REASONS: Array<{ label: string; code: number }> = [
  { label: 'By the owner', code: 1 },
  { label: 'By the tenant', code: 2 },
  { label: 'By the trial court', code: 3 },
  { label: 'Case', code: 4 },
  { label: 'Maintenance of the building', code: 5 },
  { label: 'Demolished', code: 6 },
  { label: 'Others', code: -1 },
];
