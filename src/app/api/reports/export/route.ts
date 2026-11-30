import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getAuthHouseContext, getPeriodFullDataset } from '@/lib/data/queries';
import { buildCsvString } from '@/lib/exports/csv';
import { PAYMENT_METHOD_LABELS } from '@/lib/utils';

export async function GET(request: NextRequest) {
  const ctx = await getAuthHouseContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = request.nextUrl;
  const periodId = searchParams.get('periodId');
  const type = searchParams.get('type') ?? 'settlement';
  const format = searchParams.get('format') ?? 'csv';

  if (!periodId) {
    return NextResponse.json({ error: 'periodId query param is required' }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: period } = await supabase
    .from('monthly_periods')
    .select('*')
    .eq('id', periodId)
    .eq('house_id', ctx.house.id)
    .maybeSingle();

  if (!period) {
    return NextResponse.json({ error: 'Monthly period not found' }, { status: 404 });
  }

  const dataset = await getPeriodFullDataset(ctx.house, period);

  if (format === 'json') {
    return NextResponse.json({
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
    });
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
      'Cache-Control': 'no-store',
    },
  });
}
