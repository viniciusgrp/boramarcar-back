import type { PlanTier } from '../../tenants/entities/plan-tier.type';
import type { SubscriptionStatus } from '../../tenants/entities/subscription-status.type';
import type { Tenant } from '../../tenants/entities/tenant.entity';
import { INITIAL_SETUP_CHECKLIST_VERSION } from '../../tenants/initial-setup.constants';
import {
  canAccessDepositFeatures,
  normalizePlanTier,
} from '../../tenants/utils/plan-tier.util';
import {
  hasTenantAdminAccess,
  isSubscriptionActive,
  isTrialActive,
} from '../../tenants/utils/tenant-access.util';

export type PlatformAccessLabel =
  | 'active'
  | 'trial'
  | 'past_due'
  | 'canceled'
  | 'inactive';

export function resolvePlatformAccessLabel(
  tenant: Pick<Tenant, 'subscription_status' | 'trial_ends_at'>,
  now: Date = new Date(),
): PlatformAccessLabel {
  if (tenant.subscription_status === 'ACTIVE') {
    return 'active';
  }

  if (tenant.subscription_status === 'PAST_DUE') {
    return 'past_due';
  }

  if (tenant.subscription_status === 'CANCELED') {
    return 'canceled';
  }

  if (isTrialActive(tenant, now)) {
    return 'trial';
  }

  return 'inactive';
}

export function matchesAccessFilter(
  label: PlatformAccessLabel,
  filter: string | undefined,
): boolean {
  if (!filter || filter === 'all') {
    return true;
  }

  return label === filter;
}

export function matchesPlanFilter(
  planTier: PlanTier,
  filter: string | undefined,
): boolean {
  if (!filter || filter === 'all') {
    return true;
  }

  return planTier === filter;
}

export function matchesSearch(
  tenant: Pick<Tenant, 'name' | 'slug' | 'contact_phone'>,
  ownerEmail: string | null,
  search: string | undefined,
): boolean {
  const term = search?.trim().toLowerCase();
  if (!term) {
    return true;
  }

  const haystack = [
    tenant.name,
    tenant.slug,
    tenant.contact_phone ?? '',
    ownerEmail ?? '',
  ]
    .join(' ')
    .toLowerCase();

  return haystack.includes(term);
}

export function isTenantBillingActive(
  tenant: Pick<Tenant, 'subscription_status' | 'trial_ends_at'>,
  now: Date = new Date(),
): boolean {
  return hasTenantAdminAccess(tenant, now);
}

export function toMonthKey(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return 'unknown';
  }

  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [year, month] = monthKey.split('-');
  if (!year || !month) {
    return monthKey;
  }

  const date = new Date(Date.UTC(Number(year), Number(month) - 1, 1));
  return date.toLocaleDateString('pt-BR', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/**
 * Percentual dos passos do tutorial que o servidor enxerga.
 * shortcut: o passo "página pública" fica só no localStorage do admin, então fica de fora.
 */
export function tutorialCompletionPercent(
  tenant: Pick<
    Tenant,
    | 'plan_tier'
    | 'deposit_feature_enabled'
    | 'subscription_status'
    | 'contact_phone'
    | 'address_street'
    | 'address_city'
    | 'reviews_enabled'
    | 'asaas_charges_enabled'
    | 'initial_setup_completed_at'
    | 'initial_setup_version'
    | 'initial_setup_settings_visited_at'
    | 'initial_setup_booking_link_shared_at'
    | 'initial_setup_hours_reviewed_at'
    | 'initial_setup_customer_account_decided_at'
  >,
  counts: { services: number; professionals: number },
): number {
  const persisted =
    Boolean(tenant.initial_setup_completed_at) &&
    (tenant.initial_setup_version ?? 0) >= INITIAL_SETUP_CHECKLIST_VERSION;

  if (persisted) {
    return 100;
  }

  const hasContactPhone = Boolean(tenant.contact_phone?.trim());
  const hasAddress = Boolean(
    tenant.address_street?.trim() && tenant.address_city?.trim(),
  );
  const visitedSettings =
    Boolean(tenant.initial_setup_settings_visited_at) &&
    (hasContactPhone || hasAddress);
  const steps = [
    counts.services > 0,
    Boolean(tenant.initial_setup_booking_link_shared_at),
    hasContactPhone && visitedSettings,
    Boolean(tenant.initial_setup_hours_reviewed_at),
    counts.professionals > 1,
    Boolean(tenant.initial_setup_customer_account_decided_at),
    Boolean(tenant.reviews_enabled),
    isSubscriptionActive(tenant.subscription_status),
  ];

  if (
    canAccessDepositFeatures(
      normalizePlanTier(tenant.plan_tier),
      tenant.deposit_feature_enabled,
    )
  ) {
    steps.push(Boolean(tenant.asaas_charges_enabled));
  }

  const done = steps.filter(Boolean).length;
  return Math.round((done / steps.length) * 100);
}

export function normalizeSubscriptionStatus(
  status: string | null | undefined,
): SubscriptionStatus {
  if (
    status === 'ACTIVE' ||
    status === 'PAST_DUE' ||
    status === 'CANCELED' ||
    status === 'INACTIVE'
  ) {
    return status;
  }

  return 'INACTIVE';
}
