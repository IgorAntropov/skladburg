import type { MessageInitShape } from '@bufbuild/protobuf';
import type { FormFieldIssueValue } from '@skladburg/contracts/forms';
import type {
  ReplenishmentPolicySettings,
  ReplenishmentPolicySettingsSchema,
} from '@skladburg/contracts/wms/v1/replenishment_policy';

import { ReplenishmentPolicySettingsFormRules } from '@skladburg/contracts/forms/wms/v1/replenishment_policy';

import {
  formatMinorAsDecimal,
  parseDecimalToMinor,
  RUB_CURRENCY_CODE,
} from '@/shared/lib/money';

export interface ReplenishmentPolicyDraftValue {
  autoApprovalLimit: string;
  orderBudget: string;
  preferredCarrierOrganizationId: string;
  preferredSupplierOrganizationId: string;
  safetyStockDays: string;
  targetStockDays: string;
}

export interface ReplenishmentPolicyFieldsValue {
  autoApprovalLimit: string;
  orderBudget: string;
  preferredCarrierOrganizationId: string | undefined;
  preferredSupplierOrganizationId: string | undefined;
  safetyStockDays: number;
  targetStockDays: number;
}

const MAX_INT64 = 9_223_372_036_854_775_807n;
const MAX_UINT32 = 4_294_967_295;
const RUB_SCALE = 100n;
const RUB_FRACTION_DIGITS = 2;
const { fields } = ReplenishmentPolicySettingsFormRules;

export const REPLENISHMENT_POLICY_RULES = {
  fields: {
    preferredCarrierOrganizationId: fields.preferredCarrierOrganizationId,
    preferredSupplierOrganizationId: fields.preferredSupplierOrganizationId,
    safetyStockDays: { ...fields.safetyStockDays, gte: 0, lte: MAX_UINT32 },
    targetStockDays: { ...fields.targetStockDays, lte: MAX_UINT32 },
  },
};

const toRubles = (minor: bigint | undefined): string => minor === undefined ? '' : formatMinorAsDecimal(minor, RUB_FRACTION_DIGITS);

export const toReplenishmentPolicyDraft = (settings: ReplenishmentPolicySettings | undefined): ReplenishmentPolicyDraftValue => ({
  autoApprovalLimit: toRubles(settings?.autoApprovalLimit?.amountMinor),
  orderBudget: toRubles(settings?.orderBudget?.amountMinor),
  preferredCarrierOrganizationId: settings?.preferredCarrierOrganizationId ?? '',
  preferredSupplierOrganizationId: settings?.preferredSupplierOrganizationId ?? '',
  safetyStockDays: String(settings?.safetyStockDays ?? ''),
  targetStockDays: String(settings?.targetStockDays ?? ''),
});

const readMinor = (text: string): bigint | undefined => parseDecimalToMinor(text, RUB_SCALE);

const toMoney = (text: string): undefined | { amountMinor: bigint; currencyCode: string } => {
  const amountMinor = readMinor(text);
  return amountMinor === undefined ? undefined : { amountMinor, currencyCode: RUB_CURRENCY_CODE };
};

export const toReplenishmentPolicySettings = (
  values: ReplenishmentPolicyFieldsValue,
): MessageInitShape<typeof ReplenishmentPolicySettingsSchema> => ({
  ...values,
  autoApprovalLimit: toMoney(values.autoApprovalLimit),
  orderBudget: toMoney(values.orderBudget),
});

export const validateReplenishmentPolicyDraft = (values: ReplenishmentPolicyFieldsValue): readonly FormFieldIssueValue[] => {
  const issues: FormFieldIssueValue[] = [];
  const budget = readMinor(values.orderBudget);
  const approvalLimit = readMinor(values.autoApprovalLimit);
  if (values.safetyStockDays >= values.targetStockDays) {
    issues.push({ field: 'safetyStockDays', ruleId: 'replenishment.safety_stock_below_target' });
  }
  if (values.orderBudget.trim() !== '' && (budget === undefined || budget > MAX_INT64)) {
    issues.push({ field: 'orderBudget', ruleId: 'replenishment.amount_invalid' });
  }
  if (values.autoApprovalLimit.trim() !== '' && (approvalLimit === undefined || approvalLimit > MAX_INT64)) {
    issues.push({ field: 'autoApprovalLimit', ruleId: 'replenishment.amount_invalid' });
  }
  else if (budget !== undefined && budget <= MAX_INT64 && approvalLimit !== undefined && approvalLimit > budget) {
    issues.push({ field: 'autoApprovalLimit', ruleId: 'replenishment.auto_approval_within_budget' });
  }
  return issues;
};

export const mapReplenishmentPolicyViolation = (path: string): string => {
  if (!path.startsWith('settings.')) {
    return path;
  }
  const field = path.split('.')[1] ?? '';
  return field.replace(/_([a-z])/gu, (_match: string, letter: string) => letter.toUpperCase());
};
