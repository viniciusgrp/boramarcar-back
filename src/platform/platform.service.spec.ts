import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { SupabaseService } from '../supabase/supabase.service';
import type { Tenant } from '../tenants/entities/tenant.entity';
import { PlatformService } from './platform.service';

function buildTenant(overrides: Partial<Tenant> = {}): Tenant {
  return {
    id: 't-1',
    name: 'Barbearia Teste',
    slug: 'barbearia-teste',
    description: null,
    logo_url: null,
    banner_url: null,
    banner_overlay_color: '#000000',
    banner_overlay_opacity: 0.4,
    address_cep: null,
    address_street: null,
    address_number: null,
    address_complement: null,
    address_neighborhood: null,
    address_city: null,
    address_state: null,
    primary_color: '#000000',
    background_pattern_id: 'barbershop',
    background_pattern_color: '#64748b',
    background_pattern_icon_count: 22,
    admin_secondary_color_light: '#000000',
    admin_secondary_color_dark: '#ffffff',
    contact_phone: '11999990000',
    deposit_feature_enabled: false,
    support_ai_enabled: false,
    support_ai_asaas_subscription_id: null,
    support_ai_status: null,
    deposit_application_fee_percent: null,
    require_customer_email_confirmation: false,
    require_customer_account: false,
    allow_customer_self_cancellation: true,
    allow_customer_reschedule: true,
    booking_acceptance_type: 'AUTOMATIC',
    booking_slot_interval_minutes: 30,
    owner_id: 'owner-1',
    asaas_customer_id: null,
    asaas_subscription_id: null,
    asaas_pending_payment_id: null,
    asaas_open_invoice_url: null,
    asaas_account_id: null,
    asaas_wallet_id: null,
    asaas_account_status: null,
    asaas_charges_enabled: false,
    asaas_details_submitted: false,
    subscription_status: 'ACTIVE',
    subscription_expires_at: null,
    subscription_cancel_at: null,
    pending_plan_tier: null,
    pending_plan_payment_id: null,
    pending_plan_invoice_url: null,
    pending_plan_effective_at: null,
    can_charge_deposits: false,
    trial_starts_at: null,
    trial_ends_at: null,
    pre_subscription_trial_ends_at: null,
    comp_until: null,
    plan_tier: 'PRO',
    calendar_card_preferences: {} as Tenant['calendar_card_preferences'],
    enable_payout_control: false,
    payout_frequency: 'WEEKLY',
    enable_referral_program: false,
    referrer_points_bonus: 0,
    referee_points_bonus: 0,
    reviews_enabled: false,
    reviews_auto_publish: false,
    initial_setup_completed_at: null,
    initial_setup_version: null,
    initial_setup_settings_visited_at: null,
    initial_setup_customer_account_decided_at: null,
    initial_setup_booking_link_shared_at: null,
    initial_setup_hours_reviewed_at: null,
    initial_setup_first_appointment_at: null,
    utm_source: null,
    utm_medium: null,
    utm_campaign: null,
    utm_content: null,
    fbclid: null,
    first_visit_at: null,
    created_at: '2026-08-01T00:00:00.000Z',
    updated_at: '2026-08-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('PlatformService', () => {
  it('lists tenants with owner email and filters by status', async () => {
    const tenants = [
      buildTenant({
        id: 't-active',
        name: 'Ativo',
        subscription_status: 'ACTIVE',
        plan_tier: 'PRO',
      }),
      buildTenant({
        id: 't-trial',
        name: 'Trial Shop',
        subscription_status: 'INACTIVE',
        trial_ends_at: '2026-12-01T00:00:00.000Z',
        plan_tier: 'SOLO',
        owner_id: 'owner-2',
        created_at: '2026-07-01T00:00:00.000Z',
      }),
    ];

    const fromMock = jest.fn((table: string) => {
      if (table === 'tenants') {
        return {
          select: () => ({
            order: () =>
              Promise.resolve({ data: tenants, error: null }),
          }),
        };
      }

      const count =
        table === 'services' ? 1 : table === 'appointments' ? 4 : 2;
      const result = Promise.resolve({ count, error: null });
      const filtered = Object.assign(result, { is: () => result });
      return { select: () => ({ eq: () => filtered }) };
    });

    const getUserById = jest.fn(async (id: string) => ({
      data: {
        user: {
          id,
          email: id === 'owner-1' ? 'ativo@email.com' : 'trial@email.com',
          last_sign_in_at:
            id === 'owner-1' ? '2026-11-20T15:00:00.000Z' : null,
          email_confirmed_at:
            id === 'owner-1' ? '2026-08-01T00:00:00.000Z' : null,
        },
      },
      error: null,
    }));

    const supabaseService = {
      getClient: () => ({
        from: fromMock,
        auth: { admin: { getUserById } },
      }),
    } as unknown as SupabaseService;

    const configService = {
      get: () => undefined,
    } as unknown as ConfigService;

    const service = new PlatformService(
      supabaseService,
      configService,
      { deleteSubscription: jest.fn() } as never,
    );

    const all = await service.listTenants({ page: 1, pageSize: 20 });
    expect(all.total).toBe(2);
    expect(all.items[0]?.ownerEmail).toBe('ativo@email.com');
    expect(all.items[0]?.emailConfirmed).toBe(true);
    expect(all.items[0]?.ownerLastSignInAt).toBe('2026-11-20T15:00:00.000Z');
    expect(all.items[0]?.servicesCount).toBe(1);
    expect(all.items[0]?.appointmentsCount).toBe(4);
    expect(all.items[0]?.tutorialPercent).toBe(38);
    expect(all.items[1]?.emailConfirmed).toBe(false);

    const onlyTrial = await service.listTenants({
      page: 1,
      pageSize: 20,
      status: 'trial',
    });
    expect(onlyTrial.total).toBe(1);
    expect(onlyTrial.items[0]?.id).toBe('t-trial');
    expect(onlyTrial.items[0]?.accessLabel).toBe('trial');
  });

  it('builds summary counts by access and plan', async () => {
    const tenants = [
      buildTenant({
        id: 'a',
        subscription_status: 'ACTIVE',
        plan_tier: 'ELITE',
        created_at: '2026-08-05T00:00:00.000Z',
      }),
      buildTenant({
        id: 'b',
        subscription_status: 'PAST_DUE',
        plan_tier: 'PRO',
        created_at: '2026-07-05T00:00:00.000Z',
      }),
      buildTenant({
        id: 'c',
        subscription_status: 'INACTIVE',
        trial_ends_at: '2026-12-20T00:00:00.000Z',
        plan_tier: 'SOLO',
        created_at: '2026-06-05T00:00:00.000Z',
      }),
    ];

    const supabaseService = {
      getClient: () => ({
        from: () => ({
          select: () => ({
            order: () => Promise.resolve({ data: tenants, error: null }),
          }),
        }),
      }),
    } as unknown as SupabaseService;

    const configService = {
      get: () => undefined,
    } as unknown as ConfigService;

    const service = new PlatformService(
      supabaseService,
      configService,
      { deleteSubscription: jest.fn() } as never,
    );
    const summary = await service.getSummary();

    expect(summary.totalTenants).toBe(3);
    expect(summary.byAccess.active).toBe(1);
    expect(summary.byAccess.pastDue).toBe(1);
    expect(summary.byAccess.trial).toBe(1);
    expect(summary.byPlan.ELITE).toBe(1);
    expect(summary.byPlan.PRO).toBe(1);
    expect(summary.byPlan.SOLO).toBe(1);
    expect(summary.growthByMonth).toHaveLength(12);
  });

  it('grants a complimentary plan until a future date', async () => {
    const tenant = buildTenant({
      subscription_status: 'ACTIVE',
      asaas_subscription_id: null,
    });
    const updates: Record<string, unknown>[] = [];

    const supabaseService = {
      getClient: () => ({
        from: () => {
          const query: Record<string, unknown> = {};
          const chain = () => query;
          query.select = chain;
          query.eq = chain;
          query.update = (payload: Record<string, unknown>) => {
            updates.push(payload);
            Object.assign(tenant, payload);
            return query;
          };
          query.maybeSingle = async () => ({ data: tenant, error: null });
          return query;
        },
      }),
    } as unknown as SupabaseService;

    const service = new PlatformService(
      supabaseService,
      { get: () => undefined } as unknown as ConfigService,
      { deleteSubscription: jest.fn() } as never,
    );
    jest
      .spyOn(service, 'getTenantDetail')
      .mockResolvedValue({ id: tenant.id } as never);

    await service.grantPlan('t-1', 'ELITE', '2027-01-15T23:59:59.000Z');

    expect(updates[0]).toEqual(
      expect.objectContaining({
        plan_tier: 'ELITE',
        subscription_status: 'INACTIVE',
        trial_ends_at: '2027-01-15T23:59:59.000Z',
        comp_until: '2027-01-15T23:59:59.000Z',
        asaas_subscription_id: null,
        asaas_pending_payment_id: null,
        asaas_open_invoice_url: null,
      }),
    );
  });

  it('extends trial and complimentary end together', async () => {
    const tenant = buildTenant({
      subscription_status: 'INACTIVE',
      trial_ends_at: '2027-06-01T00:00:00.000Z',
      comp_until: '2027-06-01T00:00:00.000Z',
    });
    const updates: Record<string, unknown>[] = [];

    const supabaseService = {
      getClient: () => ({
        from: () => {
          const query: Record<string, unknown> = {};
          const chain = () => query;
          query.select = chain;
          query.eq = chain;
          query.update = (payload: Record<string, unknown>) => {
            updates.push(payload);
            Object.assign(tenant, payload);
            return query;
          };
          query.maybeSingle = async () => ({ data: tenant, error: null });
          return query;
        },
      }),
    } as unknown as SupabaseService;

    const service = new PlatformService(
      supabaseService,
      { get: () => undefined } as unknown as ConfigService,
      { deleteSubscription: jest.fn() } as never,
    );
    jest
      .spyOn(service, 'getTenantDetail')
      .mockResolvedValue({ id: tenant.id } as never);

    await service.extendTrial('t-1', 10);

    expect(updates[0]?.trial_ends_at).toBe('2027-06-11T00:00:00.000Z');
    expect(updates[0]?.comp_until).toBe('2027-06-11T00:00:00.000Z');
  });

  it('cancels a local plan without Asaas', async () => {
    const tenant = buildTenant({
      subscription_status: 'INACTIVE',
      trial_ends_at: '2026-10-01T00:00:00.000Z',
      comp_until: '2026-10-01T00:00:00.000Z',
      plan_tier: 'ELITE',
    });
    const updates: Record<string, unknown>[] = [];

    const supabaseService = {
      getClient: () => ({
        from: () => {
          const query: Record<string, unknown> = {};
          const chain = () => query;
          query.select = chain;
          query.eq = chain;
          query.update = (payload: Record<string, unknown>) => {
            updates.push(payload);
            Object.assign(tenant, payload);
            return query;
          };
          query.maybeSingle = async () => ({ data: tenant, error: null });
          return query;
        },
      }),
    } as unknown as SupabaseService;

    const service = new PlatformService(
      supabaseService,
      { get: () => undefined } as unknown as ConfigService,
      { deleteSubscription: jest.fn() } as never,
    );
    jest
      .spyOn(service, 'getTenantDetail')
      .mockResolvedValue({ id: tenant.id } as never);

    await service.cancelPlan('t-1');

    expect(updates.at(-1)).toEqual(
      expect.objectContaining({
        subscription_status: 'CANCELED',
        plan_tier: 'SOLO',
        trial_ends_at: null,
        asaas_subscription_id: null,
        asaas_pending_payment_id: null,
        asaas_open_invoice_url: null,
        subscription_expires_at: null,
        subscription_cancel_at: null,
        pending_plan_tier: null,
        pending_plan_payment_id: null,
        pending_plan_invoice_url: null,
        pending_plan_effective_at: null,
        comp_until: null,
      }),
    );
  });

  it('deletes blocking rows before the tenant', async () => {
    const tenant = buildTenant();
    const deleted: string[] = [];
    const deleteUser = jest.fn().mockResolvedValue({ error: null });

    const supabaseService = {
      getClient: () => ({
        from: (table: string) => {
          const query: Record<string, unknown> & {
            _count?: boolean;
            _cols?: string;
          } = {};
          const chain = () => query;
          query.select = (cols?: string, opts?: { count?: string }) => {
            query._cols = cols;
            query._count = Boolean(opts?.count);
            return query;
          };
          query.eq = chain;
          query.delete = () => {
            deleted.push(table);
            return query;
          };
          query.maybeSingle = async () => ({ data: tenant, error: null });
          query.then = (
            resolve: (value: {
              data: unknown;
              error: null;
              count?: number;
            }) => unknown,
          ) => {
            if (query._count) {
              return Promise.resolve({
                data: null,
                error: null,
                count: 0,
              }).then(resolve);
            }
            if (table === 'tenant_users' && query._cols === 'user_id') {
              return Promise.resolve({
                data: [{ user_id: 'user-1' }],
                error: null,
              }).then(resolve);
            }
            if (table === 'customers' && query._cols === 'auth_user_id') {
              return Promise.resolve({
                data: [{ auth_user_id: 'cust-1' }],
                error: null,
              }).then(resolve);
            }
            return Promise.resolve({ data: null, error: null }).then(resolve);
          };
          return query;
        },
        auth: {
          admin: {
            deleteUser,
          },
        },
      }),
    } as unknown as SupabaseService;

    const service = new PlatformService(
      supabaseService,
      { get: () => undefined } as unknown as ConfigService,
      { deleteSubscription: jest.fn() } as never,
    );

    await service.deleteTenant('t-1', 'Barbearia Teste');

    expect(deleted).toEqual([
      'appointments',
      'product_sale_items',
      'service_products',
      'affiliate_commission_items',
      'tenants',
    ]);
    expect(deleteUser).toHaveBeenCalledWith('user-1');
    expect(deleteUser).toHaveBeenCalledWith('cust-1');
  });

  it('rejects bulk delete without the confirmation phrase', async () => {
    const service = new PlatformService(
      { getClient: () => ({}) } as unknown as SupabaseService,
      { get: () => undefined } as unknown as ConfigService,
      { deleteSubscription: jest.fn() } as never,
    );

    await expect(service.deleteTenants(['t-1'], 'apagar')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('deletes each selected tenant once, using its name', async () => {
    const tenant = buildTenant();
    const supabaseService = {
      getClient: () => ({
        from: () => {
          const query: Record<string, jest.Mock> = {};
          query.select = jest.fn(() => query);
          query.eq = jest.fn(() => query);
          query.maybeSingle = jest.fn(async () => ({ data: tenant, error: null }));
          return query;
        },
      }),
    } as unknown as SupabaseService;

    const service = new PlatformService(
      supabaseService,
      { get: () => undefined } as unknown as ConfigService,
      { deleteSubscription: jest.fn() } as never,
    );
    const deleteTenant = jest
      .spyOn(service, 'deleteTenant')
      .mockResolvedValue(undefined);

    await expect(
      service.deleteTenants(['t-1', 't-1'], 'excluir'),
    ).resolves.toEqual({ deleted: 1 });

    expect(deleteTenant).toHaveBeenCalledTimes(1);
    expect(deleteTenant).toHaveBeenCalledWith('t-1', 'Barbearia Teste');
  });

  it('does not delete auth users still linked to another tenant', async () => {
    const tenant = buildTenant();
    const deleteUser = jest.fn().mockResolvedValue({ error: null });

    const supabaseService = {
      getClient: () => ({
        from: (table: string) => {
          const query: Record<string, unknown> & {
            _count?: boolean;
            _cols?: string;
          } = {};
          const chain = () => query;
          query.select = (cols?: string, opts?: { count?: string }) => {
            query._cols = cols;
            query._count = Boolean(opts?.count);
            return query;
          };
          query.eq = chain;
          query.delete = () => query;
          query.maybeSingle = async () => ({ data: tenant, error: null });
          query.then = (
            resolve: (value: {
              data: unknown;
              error: null;
              count?: number;
            }) => unknown,
          ) => {
            if (query._count) {
              return Promise.resolve({
                data: null,
                error: null,
                count: table === 'tenant_users' ? 1 : 0,
              }).then(resolve);
            }
            if (table === 'tenant_users' && query._cols === 'user_id') {
              return Promise.resolve({
                data: [{ user_id: 'user-1' }],
                error: null,
              }).then(resolve);
            }
            return Promise.resolve({ data: [], error: null }).then(resolve);
          };
          return query;
        },
        auth: { admin: { deleteUser } },
      }),
    } as unknown as SupabaseService;

    const service = new PlatformService(
      supabaseService,
      { get: () => undefined } as unknown as ConfigService,
      { deleteSubscription: jest.fn() } as never,
    );

    await service.deleteTenant('t-1', 'Barbearia Teste');

    expect(deleteUser).not.toHaveBeenCalled();
  });
});
