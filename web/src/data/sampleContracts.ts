import { EjariContractDraft } from '../types/ejari';

export const SAMPLE_VALID_CONTRACT: EjariContractDraft = {
  dewaPremiseNumber: '039-31234-5',
  titleDeedNumber: 'TD-2026-88412',
  community: 'AL BARSHA SOUTH FOURTH',
  propertyType: 'Building',
  propertySubType: '2 bed rooms+hall',
  floorLevel: '3.0',
  tenantCountry: 'Emirates',
  propertyStatus: 'APPROVED',
  hasPriorActiveEjari: true,
  priorEjariCancelled: true,
  actorRole: 'PMC',
  isJointOwnership: false,
  primaryOwnerDesignated: true,
  managementContractActive: true,
  ownerNameContract: 'Al Noor Properties LLC',
  ownerNameTitleDeed: 'Al Noor Properties LLC',
  tenantNameContract: 'Tariq Al Mansoori',
  tenantNameEmiratesId: 'Tariq Al Mansoori',
  tenantNationalityGroup: 'UAE',
  tenantEmiratesId: '784-1990-1234567-1',
  tenantEmiratesIdExpiry: '2028-05-01',
  usageType: 'RESIDENTIAL',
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
    { number: 4, dueDate: '2027-10-01', amount: 30000, method: 'CHEQUE', chequeNumber: '000104' }
  ],
  coOccupants: [
    { fullName: 'Aisha Al Mansoori', emiratesId: '784-1992-7654321-2', dateOfBirth: '1992-08-14', stayMonths: 12 }
  ]
};

export const SAMPLE_FAILING_CONTRACT: EjariContractDraft = {
  ...SAMPLE_VALID_CONTRACT,
  dewaPremiseNumber: '2006114824', // 10-digit Account/BP number (must reject)
  community: 'AL BARSHA SOTH FOURTH', // deliberate typo, must raise LOOKUP-01
  priorEjariCancelled: false,
  ownerNameTitleDeed: 'Al Noor Holdings LLC',
  declaredPaymentCount: 4,
  installments: [
    { number: 1, dueDate: '2027-01-01', amount: 25000, method: 'CHEQUE' },
    { number: 2, dueDate: '2027-04-01', amount: 30000, method: 'CHEQUE' }
  ]
};
