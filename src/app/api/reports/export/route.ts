import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { getPeriodFullDataset } from '@/lib/data/queries';
import {
  getActiveAuthHouseContext,
  getHousePlatformControl,
  getPlatformAdminContext,
  getPlatformSettings,
  resolveFeaturePermission,
} from '@/lib/platform/guards';
import { buildCsvString, buildMemberStatementCsv } from '@/lib/exports/csv';
import { isBlockedCrossSiteFetch, secureJson } from '@/lib/security/api';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit';
import { PAYMENT_METHOD_LABELS } from '@/lib/utils';

const exportQuerySchema = z.object({
  periodId: z.string().uuid('periodId must be a valid UUID'),
  type: z
    .enum(['settlement', 'expenses', 'collections', 'meals', 'member'])
    .default('settlement'),
  memberId: z.string().uuid('memberId must be a valid UUID').optional(),
  format: z.enum(['csv', 'json']).default('csv'),
});

export async function GET(request: NextRequest) {
  // Reject cross-site programmatic fetches to this cookie-authenticated endpoint
  if (isBlockedCrossSiteFetch((name) => request.headers.get(name))) {
    return secureJson({ error: 'Cross-site request blocked' }, { status: 403 });
  }

  // Cheap per-IP throttle before any database work (also covers unauthenticated spam)
  const ip = await getClientIp();
  const ipRate = checkRateLimit(`export-ip:${ip}`, 120, 60_000);
  if (!ipRate.allowed) {
    return secureJson(
      { error: 'Too many requests' },
      { status: 429, headers: { 'Retry-After': String(ipRate.retryAfterSec) } }
    );
  }

  const ctx = await getActiveAuthHouseContext();
  if (!ctx) {
    return secureJson({ error: 'Unauthorized' }, { status: 401 });
  }

  const [settings, platformAdmin, houseControl] = await Promise.all([
    getPlatformSettings(),
    getPlatformAdminContext(),
    getHousePlatformControl(ctx.house.id),
  ]);

  const canExport = resolveFeaturePermission({
    globalAllowed: settings.allowExports,
    houseOverride: houseControl?.allow_exports_override,
    isPlatformAdmin: Boolean(platformAdmin),
  });
  if (!canExport) {
    return secureJson(
      { error: 'Report exports are currently disabled by the site administrator.' },
      { status: 403 }
    );
  }

  const rate = checkRateLimit(`export:${ctx.userId}`, 30, 60_000);
  if (!rate.allowed) {
    return secureJson(
      { error: 'Too many export requests. Please wait a moment and try again.' },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfterSec) } }
    );
  }

  const { searchParams } = request.nextUrl;
  const rawMemberId = searchParams.get('memberId');
  const parsed = exportQuerySchema.safeParse({
    periodId: searchParams.get('periodId'),
    type: searchParams.get('type') ?? 'settlement',
    memberId: rawMemberId || undefined,
    format: searchParams.get('format') ?? 'csv',
  });

  if (!parsed.success) {
    return secureJson(
      { error: parsed.error.issues[0]?.message ?? 'Invalid export query parameters' },
      { status: 400 }
    );
  }

  const { periodId, type, memberId, format } = parsed.data;

  const supabase = await createClient();
  const { data: period } = await supabase
    .from('monthly_periods')
    .select('*')
    .eq('id', periodId)
    .eq('house_id', ctx.house.id)
    .maybeSingle();

  if (!period) {
    return secureJson({ error: 'Monthly period not found' }, { status: 404 });
  }

  const dataset = await getPeriodFullDataset(ctx.house, period);

  if (type === 'member') {
    const targetMemberId = memberId ?? ctx.currentMember.id;
    const memberAccounting = dataset.accounting.members.find(
      (m) => m.memberId === targetMemberId
    );
    const memberProfile = dataset.members.find((m) => m.id === targetMemberId);

    if (!memberAccounting) {
      return secureJson(
        { error: 'Member not found in this house period' },
        { status: 404 }
      );
    }

    if (format === 'json') {
      return NextResponse.json(
        {
          house: {
            id: ctx.house.id,
            name: ctx.house.name,
            currencyCode: ctx.house.currency_code,
            currencySymbol: ctx.house.currency_symbol,
          },
          period: { id: period.id, label: period.label, status: period.status },
          member: memberAccounting,
          meals: dataset.meals.filter((m) => m.member_id === targetMemberId),
          collections: dataset.collections.filter((c) => c.member_id === targetMemberId),
          expenses: dataset.expenses.filter(
            (e) =>
              e.purchased_by_member_id === targetMemberId ||
              e.paid_by_member_id === targetMemberId
          ),
        },
        {
          headers: {
            'Cache-Control': 'private, no-store',
            'X-Content-Type-Options': 'nosniff',
          },
        }
      );
    }

    const memberCsv = buildMemberStatementCsv({
      house: ctx.house,
      period,
      accounting: dataset.accounting,
      memberAccounting,
      memberProfile,
      meals: dataset.meals,
      expenses: dataset.expenses,
      collections: dataset.collections,
    });

    const safeMemberSlug =
      memberAccounting.memberName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'member';
    const filename = `messmate_${safeMemberSlug}_${period.year}_${String(period.month).padStart(2, '0')}.csv`;

    return new NextResponse(memberCsv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  if (format === 'json') {
    return NextResponse.json(
      {
        house: {
          id: ctx.house.id,
          name: ctx.house.name,
          currencyCode: ctx.house.currency_code,
          currencySymbol: ctx.house.currency_symbol,
        },
        period: {
          id: period.id,
          label: period.label,
          status: period.status,
        },
        accounting: dataset.accounting,
        categorySummary: dataset.categorySummary,
      },
      {
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      }
    );
  }

  let csv = '';
  if (type === 'expenses') {
    csv = buildCsvString(
      [
        'Date',
        'Title',
        'Category',
        'Meal Eligible',
        'Purchased By',
        'Payment Source',
        'Paid By',
        'Method',
        'Status',
        'Amount',
      ],
      dataset.expenses.map((e) => [
        e.purchase_date,
        e.title,
        e.category_name,
        e.is_meal_related ? 'Yes' : 'No',
        e.purchased_by_name,
        e.payment_source,
        e.paid_by_name ?? 'Common Fund',
        PAYMENT_METHOD_LABELS[e.payment_method],
        e.status,
        e.amount,
      ])
    );
  } else if (type === 'collections') {
    csv = buildCsvString(
      ['Date', 'Member', 'Method', 'Transaction Ref', 'Note', 'Status', 'Amount'],
      dataset.collections.map((c) => [
        c.collection_date,
        c.member_name,
        PAYMENT_METHOD_LABELS[c.payment_method],
        c.transaction_ref ?? '',
        c.note ?? '',
        c.status,
        c.amount,
      ])
    );
  } else if (type === 'meals') {
    csv = buildCsvString(
      ['Date', 'Member', 'Meal Type', 'Quantity', 'Note'],
      dataset.meals
        .filter((m) => Number(m.quantity) > 0)
        .map((m) => [m.meal_date, m.member_name, m.meal_type, m.quantity, m.note ?? ''])
    );
  } else {
    csv = buildCsvString(
      [
        'Member',
        'Meals',
        'Meal Rate',
        'Meal Cost',
        'Shared Cost',
        'Total Cost',
        'Approved Contributions',
        'Personal Expenses Paid',
        'Net Balance',
        'Status',
      ],
      dataset.accounting.members.map((m) => [
        m.memberName,
        m.totalMeals,
        dataset.accounting.mealRateExact ?? 'Not Available',
        m.mealCost,
        m.sharedCost,
        m.totalAllocatedCost,
        m.approvedContributions,
        m.personalExpensesPaid,
        m.netBalance,
        m.settlementStatus,
      ])
    );
  }

  const filename = `messmate_${type}_${period.year}_${String(period.month).padStart(2, '0')}.csv`;

  return new NextResponse(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
