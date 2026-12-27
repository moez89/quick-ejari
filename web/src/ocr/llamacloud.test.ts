import { describe, expect, it } from 'vitest';
import { groupFields, mapExtraction } from './llamacloud';

/**
 * The route returns dotted leaves (path.value, path.page). These tests pin the
 * translation into the flat keys the apply pipeline uses, so a schema rename
 * shows up here instead of silently applying nothing.
 */
const flat = {
  'tenant.tenant_name_en.value': 'Synthetic Tenant',
  'tenant.tenant_name_en.page': 1,
  'tenant.tenant_name_en.confidence': 0.94,
  'identity.emirates_id.value': '784-1990-1234567-1',
  'identity.emirates_id.page': 2,
  'lease.start_date.value': '01/01/2027',
  'lease.start_date.page': 3,
  'lease.rent_amount.value': 120000,
  'lease.rent_amount.page': 3,
  'property.dewa_premise_number.value': '200611482',
  'tenant.tenant_name_ar.value': '',
  'property.community.value': 'Al Qusais',
};

describe('LlamaCloud field translation', () => {
  it('groups value and page leaves', () => {
    const grouped = groupFields(flat);
    expect(grouped['tenant.tenant_name_en']).toEqual({ value: 'Synthetic Tenant', page: 1 });
    expect(grouped['lease.start_date']).toEqual({ value: '01/01/2027', page: 3 });
    expect(Object.keys(grouped)).toHaveLength(7);
  });

  it('maps to the flat keys the apply pipeline understands, with page evidence', () => {
    const { extraction, unmapped } = mapExtraction(flat, 'new');
    expect(extraction.tenant_name_en).toBe('Synthetic Tenant');
    expect(extraction.emirates_id).toBe('784-1990-1234567-1');
    expect(extraction.dewa_premise_number).toBe('200611482');
    expect(extraction.annual_rent).toBe(120000);
    expect(extraction.evidence).toContainEqual({
      field: 'emirates_id',
      source_text: 'identity.emirates_id',
      page: 2,
    });
    expect(unmapped).toContain('tenant.tenant_name_ar');
    expect(unmapped).not.toContain('property.community');
  });

  it('drops empty values instead of applying a blank over a typed field', () => {
    const { extraction } = mapExtraction(flat, 'new');
    // every populated key carries a value; the empty Arabic name is absent
    const values = Object.entries(extraction)
      .filter(([key]) => !['document_type', 'evidence', 'notes'].includes(key))
      .map(([, value]) => value);
    expect(values).not.toContain('');
    expect(extraction.tenant_name_ar).toBeUndefined();
  });

  it('reads the record shape the route actually returns', () => {
    const routeShape = {
      'identity.emirates_id.value': { value: '784199012345671', page: 1 },
      'lease.count_of_payments.value': { value: 4, page: 2 },
    };
    const { extraction } = mapExtraction(routeShape, 'new');
    expect(extraction.emirates_id).toBe('784199012345671');
    expect(extraction.payment_count).toBe(4);
    expect(extraction.evidence).toContainEqual({
      field: 'emirates_id',
      source_text: 'identity.emirates_id',
      page: 1,
    });
  });

  it('uses the termination table for termination packets', () => {
    const termination = {
      'contract.contract_number.value': 'TD-2026-88412',
      'contract.contract_number.page': 1,
      'contract.termination_reason.value': 'By the tenant',
      'contract.termination_date.value': '31/12/2026',
    };
    const { extraction } = mapExtraction(termination, 'termination');
    expect(extraction.contract_number).toBe('TD-2026-88412');
    expect(extraction.termination_date).toBe('31/12/2026');
    // A new-contract path must not leak into a termination packet.
    expect(extraction.tenant_name_en).toBeUndefined();
  });
});
