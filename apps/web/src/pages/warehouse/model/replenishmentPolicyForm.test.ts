import { create } from '@bufbuild/protobuf';
import { ReplenishmentPolicySettingsSchema } from '@skladburg/contracts/wms/v1/replenishment_policy';
import {
  describe,
  expect,
  it,
} from 'vitest';

import {
  mapReplenishmentPolicyViolation,
  toReplenishmentPolicyDraft,
  toReplenishmentPolicySettings,
  validateReplenishmentPolicyDraft,
} from './replenishmentPolicyForm';

const draft = {
  autoApprovalLimit: '',
  orderBudget: '',
  preferredCarrierOrganizationId: undefined,
  preferredSupplierOrganizationId: undefined,
  safetyStockDays: 0,
  targetStockDays: 6,
};

describe('replenishment policy form values', () => {
  it('preserves zero and parses the entire supported money range in minor units', () => {
    const values = { ...draft, autoApprovalLimit: '0', orderBudget: '92233720368547758,07' };
    expect(validateReplenishmentPolicyDraft(values)).toEqual([]);
    const settings = toReplenishmentPolicySettings(values);
    expect(settings.orderBudget).toEqual({ amountMinor: 9_223_372_036_854_775_807n, currencyCode: 'RUB' });
    expect(settings.autoApprovalLimit).toEqual({ amountMinor: 0n, currencyCode: 'RUB' });
    expect(toReplenishmentPolicyDraft(create(ReplenishmentPolicySettingsSchema, settings)))
      .toMatchObject({ autoApprovalLimit: '0,00', safetyStockDays: '0' });
    expect(toReplenishmentPolicySettings(draft).orderBudget).toBeUndefined();
  });

  it('places invalid, overflowing and conflicting values on the fields the user can fix', () => {
    expect(validateReplenishmentPolicyDraft({ ...draft, autoApprovalLimit: '1,234', orderBudget: '92233720368547758,08' }))
      .toEqual(expect.arrayContaining([
        { field: 'autoApprovalLimit', ruleId: 'replenishment.amount_invalid' },
        { field: 'orderBudget', ruleId: 'replenishment.amount_invalid' },
      ]));
    expect(validateReplenishmentPolicyDraft({ ...draft, autoApprovalLimit: '1,01', orderBudget: '1', safetyStockDays: 6 }))
      .toEqual(expect.arrayContaining([
        { field: 'autoApprovalLimit', ruleId: 'replenishment.auto_approval_within_budget' },
        { field: 'safetyStockDays', ruleId: 'replenishment.safety_stock_below_target' },
      ]));
  });

  it('maps nested server violations to editable aliases', () => {
    expect(mapReplenishmentPolicyViolation('settings.auto_approval_limit.amount_minor')).toBe('autoApprovalLimit');
    expect(mapReplenishmentPolicyViolation('settings.orderBudget.currencyCode')).toBe('orderBudget');
    expect(mapReplenishmentPolicyViolation('settings.preferred_supplier_organization_id')).toBe('preferredSupplierOrganizationId');
    expect(mapReplenishmentPolicyViolation('expected_version')).toBe('expected_version');
  });
});
