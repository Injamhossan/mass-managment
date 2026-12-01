'use client';

import type jsPDF from 'jspdf';
import type {
  MemberAccountingRow,
  MonthlyAccountingSummary,
} from '@/types/accounting.types';
import type { CollectionWithRelations } from '@/types/collection.types';
import type {
  CategoryExpenseSummary,
  ExpenseWithRelations,
} from '@/types/expense.types';
import type { MealEntryWithMember } from '@/types/meal.types';
import type {
  HouseMemberRow,
  HouseRow,
  MonthlyPeriodRow,
} from '@/types/member.types';
import { formatCurrency, formatMeals } from '@/lib/currency';
import { formatDisplayDate } from '@/lib/date';
import { groupMemberDailyMeals } from '@/lib/exports/csv';
import { PAYMENT_METHOD_LABELS } from '@/lib/utils';

type JsPdfWithAutoTable = jsPDF & { lastAutoTable?: { finalY: number } };

/** jsPDF + autotable are ~300KB: load only when a PDF is actually requested. */
async function loadPdfLibs() {
  const [{ default: JsPdf }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  return { JsPdf, autoTable };
}

function getPdfCurrencyLabel(house: HouseRow): string {
  // Built-in PDF Helvetica font only supports ASCII/Latin-1, so fall back to ISO code (e.g. BDT) for Unicode symbols like ৳
  return /^[\x20-\x7E]+$/.test(house.currency_symbol)
    ? house.currency_symbol
    : house.currency_code;
}

export interface PdfReportPayload {
  house: HouseRow;
  period: MonthlyPeriodRow;
  accounting: MonthlyAccountingSummary;
  categorySummary: CategoryExpenseSummary[];
  expenses: ExpenseWithRelations[];
  collections: CollectionWithRelations[];
}

export async function downloadMonthlyReportPdf(payload: PdfReportPayload): Promise<void> {
  const { JsPdf, autoTable } = await loadPdfLibs();
  const { house, period, accounting, categorySummary, expenses, collections } = payload;
  const sym = getPdfCurrencyLabel(house);
  const doc = new JsPdf({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header Banner
  doc.setFillColor(37, 99, 235);
  doc.rect(0, 0, pageWidth, 82, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text('MessMate – Monthly Financial Statement', 40, 36);
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `${house.name}  •  ${period.label} (${period.status.toUpperCase()})`,
    40,
    56
  );
  doc.setFontSize(9);
  doc.text(
    `Generated ${new Date().toLocaleDateString('en-US', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })}`,
    pageWidth - 40,
    56,
    { align: 'right' }
  );

  let y = 104;
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('1. House Monthly Financial Summary', 40, y);
  y += 10;

  autoTable(doc, {
    startY: y,
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 6 },
    headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    head: [['Metric', 'Amount / Value', 'Metric', 'Amount / Value']],
    body: [
      [
        'Total Bazar & House Expenses',
        formatCurrency(accounting.totalExpenses, sym),
        'Total Monthly Meals',
        formatMeals(accounting.totalMeals),
      ],
      [
        'Meal-Eligible Expenses',
        formatCurrency(accounting.mealEligibleExpenses, sym),
        'Monthly Meal Rate',
        accounting.mealRateExact
          ? `${sym} ${Number(accounting.mealRateExact).toFixed(2)}`
          : 'Not Available',
      ],
      [
        'Shared Utility / Non-Meal Expenses',
        formatCurrency(accounting.sharedExpenses, sym),
        'Total Approved Collections',
        formatCurrency(accounting.totalApprovedContributions, sym),
      ],
      [
        'Paid From Common Fund',
        formatCurrency(accounting.commonFundExpenses, sym),
        'Paid Personally (Out-of-Pocket)',
        formatCurrency(accounting.personalExpenses, sym),
      ],
      [
        'Remaining Common Fund Balance',
        formatCurrency(accounting.remainingCommonFundBalance, sym),
        'Receivables / Payables',
        `Due: ${formatCurrency(accounting.totalReceivables, sym)} | Refund: ${formatCurrency(accounting.totalPayables, sym)}`,
      ],
    ],
  });

  const afterSummaryY = (doc as JsPdfWithAutoTable).lastAutoTable?.finalY ?? y + 120;
  y = afterSummaryY + 24;

  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('2. Member-Wise Financial Settlement', 40, y);
  y += 10;

  autoTable(doc, {
    startY: y,
    theme: 'striped',
    styles: { fontSize: 8.5, cellPadding: 5 },
    headStyles: { fillColor: [37, 99, 235], textColor: [255, 255, 255] },
    head: [
      [
        'Member',
        'Meals',
        'Meal Cost',
        'Shared',
        'Total Cost',
        'Contributed',
        'Personal Paid',
        'Net Balance',
        'Status',
      ],
    ],
    body: accounting.members.map((m) => [
      m.memberName,
      formatMeals(m.totalMeals),
      formatCurrency(m.mealCost, sym),
      formatCurrency(m.sharedCost, sym),
      formatCurrency(m.totalAllocatedCost, sym),
      formatCurrency(m.approvedContributions, sym),
      formatCurrency(m.personalExpensesPaid, sym),
      formatCurrency(m.netBalance, sym, { signed: true }),
      m.settlementStatus === 'to_receive'
        ? 'Will Receive'
        : m.settlementStatus === 'to_pay'
          ? 'Need to Pay'
          : 'Settled',
    ]),
  });

  const afterMembersY = (doc as JsPdfWithAutoTable).lastAutoTable?.finalY ?? y + 140;
  y = afterMembersY + 24;

  if (y > 680) {
    doc.addPage();
    y = 48;
  }

  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('3. Category-Wise Approved Expenses', 40, y);
  y += 10;

  autoTable(doc, {
    startY: y,
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 5 },
    headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42] },
    head: [['Category', 'Allocation Type', 'Entries', 'Total', 'Share %']],
    body:
      categorySummary.length > 0
        ? categorySummary.map((c) => [
            c.categoryName,
            c.isMealRelated ? 'Meal-Eligible' : 'Shared Utility',
            String(c.count),
            formatCurrency(c.formattedAmount, sym),
            `${c.percentage}%`,
          ])
        : [['No approved expenses in this period', '', '', '', '']],
  });

  const approvedExpenses = expenses.filter((e) => e.status === 'approved');
  if (approvedExpenses.length > 0) {
    doc.addPage();
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('4. Approved Bazar & Expense Ledger', 40, 44);
    autoTable(doc, {
      startY: 54,
      theme: 'striped',
      styles: { fontSize: 8.2, cellPadding: 4.5 },
      headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255] },
      head: [['Date', 'Title', 'Category', 'Purchased By', 'Source / Paid By', 'Amount']],
      body: approvedExpenses.map((e) => [
        formatDisplayDate(e.purchase_date),
        e.title,
        e.category_name,
        e.purchased_by_name,
        e.payment_source === 'common_fund'
          ? 'Common Fund'
          : `Personal (${e.paid_by_name ?? 'Member'})`,
        formatCurrency(e.amount, sym),
      ]),
    });
  }

  const approvedCollections = collections.filter((c) => c.status === 'approved');
  if (approvedCollections.length > 0) {
    const prevY = (doc as JsPdfWithAutoTable).lastAutoTable?.finalY ?? 720;
    let cy = prevY + 26;
    if (cy > 660) {
      doc.addPage();
      cy = 44;
    }
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('5. Approved Money Collections', 40, cy);
    autoTable(doc, {
      startY: cy + 10,
      theme: 'striped',
      styles: { fontSize: 8.5, cellPadding: 4.5 },
      headStyles: { fillColor: [21, 128, 61], textColor: [255, 255, 255] },
      head: [['Date', 'Member', 'Method', 'Reference', 'Note', 'Amount']],
      body: approvedCollections.map((c) => [
        formatDisplayDate(c.collection_date),
        c.member_name,
        PAYMENT_METHOD_LABELS[c.payment_method],
        c.transaction_ref || '-',
        c.note || '-',
        formatCurrency(c.amount, sym),
      ]),
    });
  }

  const safeSlug = `${house.name}_${period.label}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_');
  doc.save(`messmate_report_${safeSlug}.pdf`);
}

export interface MemberReceiptPdfPayload {
  house: HouseRow;
  period: MonthlyPeriodRow;
  accounting: MonthlyAccountingSummary;
  memberAccounting: MemberAccountingRow;
  memberProfile?: HouseMemberRow;
  meals: MealEntryWithMember[];
  expenses: ExpenseWithRelations[];
  collections: CollectionWithRelations[];
}

/**
 * Generates an Individual Member A-Z Monthly Receipt PDF showing:
 * 1. Member Info & Highlighted Final Settlement Verdict (Pay / Receive / Settled)
 * 2. Complete Cost & Credit Breakdown (Meals, Meal Rate, Meal Cost, Shared Utilities, Deposits, Personal Bazar)
 * 3. Daily Meal Log (Date-by-Date Breakfast / Lunch / Dinner)
 * 4. Shared Utility / Non-Meal House Bills Included in Allocation
 * 5. Member Money Deposits / Collections History
 * 6. Member Bazar & Grocery Purchases (Personal Credit vs Common Fund)
 * 7. Verification Footer & Sign-Off Block
 */
export async function downloadMemberReceiptPdf(payload: MemberReceiptPdfPayload): Promise<void> {
  const { JsPdf, autoTable } = await loadPdfLibs();
  const {
    house,
    period,
    accounting,
    memberAccounting,
    memberProfile,
    meals,
    expenses,
    collections,
  } = payload;

  const sym = getPdfCurrencyLabel(house);
  const doc = new JsPdf({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  const ensureSpace = (currentY: number, needed = 120): number => {
    if (currentY + needed > pageHeight - 48) {
      doc.addPage();
      return 48;
    }
    return currentY;
  };

  // Top Receipt Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 94, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(17);
  doc.setFont('helvetica', 'bold');
  doc.text('MessMate - Individual Monthly Receipt (A-Z)', 40, 34);
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `${house.name}${house.address ? `  |  ${house.address}` : ''}`,
    40,
    54
  );
  doc.setFontSize(9.5);
  doc.text(
    `Member: ${memberAccounting.memberName}${memberProfile?.room_number ? ` (Room ${memberProfile.room_number})` : ''}  •  Period: ${period.label} (${period.status.toUpperCase()})`,
    40,
    74
  );
  doc.setFontSize(8.5);
  doc.text(
    `Issued: ${new Date().toLocaleDateString('en-US', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })}`,
    pageWidth - 40,
    34,
    { align: 'right' }
  );

  // Highlighted Verdict Banner
  let y = 110;
  const isReceive = memberAccounting.settlementStatus === 'to_receive';
  const isPay = memberAccounting.settlementStatus === 'to_pay';
  const fillRgb: [number, number, number] = isReceive
    ? [240, 253, 244]
    : isPay
      ? [254, 242, 242]
      : [241, 245, 249];
  const borderRgb: [number, number, number] = isReceive
    ? [22, 163, 74]
    : isPay
      ? [220, 38, 38]
      : [100, 116, 139];
  const textRgb: [number, number, number] = isReceive
    ? [21, 128, 61]
    : isPay
      ? [185, 28, 28]
      : [30, 41, 59];

  doc.setFillColor(...fillRgb);
  doc.setDrawColor(...borderRgb);
  doc.setLineWidth(1);
  doc.roundedRect(40, y, pageWidth - 80, 48, 6, 6, 'FD');

  doc.setTextColor(...textRgb);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('FINAL MONTHLY SETTLEMENT STATUS', 54, y + 18);

  const verdictText = isReceive
    ? `WILL RECEIVE: ${formatCurrency(memberAccounting.amountToReceive, sym)}`
    : isPay
      ? `NEED TO PAY: ${formatCurrency(memberAccounting.amountToPay, sym)}`
      : `SETTLED: ${formatCurrency(0, sym)}`;

  doc.setFontSize(13);
  doc.text(verdictText, 54, y + 37);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Net Balance: ${formatCurrency(memberAccounting.netBalance, sym, { signed: true })}  |  ${memberAccounting.isPaidSettled ? 'Marked Settled' : 'Payment Open'}`,
    pageWidth - 54,
    y + 34,
    { align: 'right' }
  );

  // 1. A-Z Financial Calculation Summary
  y += 68;
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11.5);
  doc.setFont('helvetica', 'bold');
  doc.text('1. Monthly Financial Breakdown (A-Z Calculation)', 40, y);

  const totalCredits =
    memberAccounting.approvedContributionsNumber +
    memberAccounting.personalExpensesPaidNumber;

  const mealRateStr = accounting.mealRateExact
    ? `${sym} ${Number(accounting.mealRateExact).toFixed(2)} / meal (exact ${accounting.mealRateExact})`
    : 'Not Available (0 meals)';

  autoTable(doc, {
    startY: y + 8,
    theme: 'grid',
    styles: { fontSize: 8.8, cellPadding: 5.5 },
    headStyles: { fillColor: [37, 99, 235], textColor: [255, 255, 255] },
    head: [['Item', 'Calculation / Details', 'Amount / Qty']],
    body: [
      [
        'House Meal Rate',
        `${formatCurrency(accounting.mealEligibleExpenses, sym)} meal bazar / ${formatMeals(accounting.totalMeals)} house meals`,
        mealRateStr,
      ],
      [
        'Member Total Meals',
        `Breakfast: ${formatMeals(memberAccounting.breakfastMeals)}  |  Lunch: ${formatMeals(memberAccounting.lunchMeals)}  |  Dinner: ${formatMeals(memberAccounting.dinnerMeals)}`,
        `${formatMeals(memberAccounting.totalMeals)} meals`,
      ],
      [
        'Member Meal Cost',
        `${formatMeals(memberAccounting.totalMeals)} meals x meal rate (cent-reconciled)`,
        formatCurrency(memberAccounting.mealCost, sym),
      ],
      [
        'Shared Utility / Non-Meal Share',
        `Policy: ${accounting.policy === 'equal_active' ? 'Equal split across active members' : 'Proportional to meals'} (House total: ${formatCurrency(accounting.sharedExpenses, sym)})`,
        formatCurrency(memberAccounting.sharedCost, sym),
      ],
      [
        'TOTAL ALLOCATED COST (A)',
        'Member Meal Cost + Shared Utility Share',
        formatCurrency(memberAccounting.totalAllocatedCost, sym),
      ],
      [
        'Approved Money Deposits',
        memberAccounting.pendingContributionsNumber > 0
          ? `Pending approval (excluded): ${formatCurrency(memberAccounting.pendingContributions, sym)}`
          : 'Confirmed payments into house fund',
        formatCurrency(memberAccounting.approvedContributions, sym),
      ],
      [
        'Personal Out-of-Pocket Bazar',
        'Groceries paid from own pocket (common-fund trips excluded)',
        formatCurrency(memberAccounting.personalExpensesPaid, sym),
      ],
      [
        'TOTAL MEMBER CREDITS (B)',
        'Approved Deposits + Personal Out-of-Pocket Bazar',
        formatCurrency(totalCredits, sym),
      ],
      [
        'FINAL NET BALANCE (B - A)',
        isReceive
          ? 'House owes refund to member'
          : isPay
            ? 'Member owes payment to house'
            : 'Exact zero balance',
        formatCurrency(memberAccounting.netBalance, sym, { signed: true }),
      ],
    ],
    didParseCell(hookData) {
      if (
        hookData.section === 'body' &&
        (hookData.row.index === 4 ||
          hookData.row.index === 7 ||
          hookData.row.index === 8)
      ) {
        hookData.cell.styles.fontStyle = 'bold';
        hookData.cell.styles.fillColor = [241, 245, 249];
      }
    },
  });

  // 2. Daily Meal Log
  const dailyMeals = groupMemberDailyMeals(meals, memberAccounting.memberId);
  y = ensureSpace(((doc as JsPdfWithAutoTable).lastAutoTable?.finalY ?? y + 180) + 22, 110);
  doc.setFontSize(11.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`2. Daily Meal Log (${dailyMeals.length} active days)`, 40, y);

  autoTable(doc, {
    startY: y + 8,
    theme: 'striped',
    styles: { fontSize: 8.3, cellPadding: 4.5 },
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255] },
    head: [['Date', 'Breakfast', 'Lunch', 'Dinner', 'Day Total', 'Note']],
    body:
      dailyMeals.length > 0
        ? [
            ...dailyMeals.map((d) => [
              formatDisplayDate(d.date),
              formatMeals(d.breakfast),
              formatMeals(d.lunch),
              formatMeals(d.dinner),
              formatMeals(d.total),
              d.note || '-',
            ]),
            [
              'TOTAL',
              formatMeals(memberAccounting.breakfastMeals),
              formatMeals(memberAccounting.lunchMeals),
              formatMeals(memberAccounting.dinnerMeals),
              formatMeals(memberAccounting.totalMeals),
              '',
            ],
          ]
        : [['No meals logged for this member in this month', '', '', '', '', '']],
  });

  // 3. Shared Utility Bills
  const sharedBills = expenses
    .filter((e) => e.status === 'approved' && !e.is_meal_related)
    .sort((a, b) => a.purchase_date.localeCompare(b.purchase_date));

  y = ensureSpace(((doc as JsPdfWithAutoTable).lastAutoTable?.finalY ?? y + 100) + 22, 100);
  doc.setFontSize(11.5);
  doc.setFont('helvetica', 'bold');
  doc.text(`3. Shared Utility & Non-Meal Bills (${sharedBills.length})`, 40, y);

  autoTable(doc, {
    startY: y + 8,
    theme: 'striped',
    styles: { fontSize: 8.3, cellPadding: 4.5 },
    headStyles: { fillColor: [109, 40, 217], textColor: [255, 255, 255] },
    head: [['Date', 'Bill Title', 'Category', 'Paid Source', 'Full House Bill']],
    body:
      sharedBills.length > 0
        ? sharedBills.map((e) => [
            formatDisplayDate(e.purchase_date),
            e.title,
            e.category_name,
            e.payment_source === 'common_fund'
              ? 'Common Fund'
              : `Personal (${e.paid_by_name ?? e.purchased_by_name})`,
            formatCurrency(e.amount, sym),
          ])
        : [['No shared non-meal utility bills in this period', '', '', '', '']],
  });

  // 4. Member Money Deposits / Collections
  const memberCollections = collections
    .filter((c) => c.member_id === memberAccounting.memberId)
    .sort((a, b) => a.collection_date.localeCompare(b.collection_date));

  y = ensureSpace(((doc as JsPdfWithAutoTable).lastAutoTable?.finalY ?? y + 100) + 22, 100);
  doc.setFontSize(11.5);
  doc.setFont('helvetica', 'bold');
  doc.text(`4. Member Money Deposits / Collections (${memberCollections.length})`, 40, y);

  autoTable(doc, {
    startY: y + 8,
    theme: 'striped',
    styles: { fontSize: 8.3, cellPadding: 4.5 },
    headStyles: { fillColor: [21, 128, 61], textColor: [255, 255, 255] },
    head: [['Date', 'Method', 'Transaction Ref', 'Note', 'Status', 'Amount']],
    body:
      memberCollections.length > 0
        ? memberCollections.map((c) => [
            formatDisplayDate(c.collection_date),
            PAYMENT_METHOD_LABELS[c.payment_method],
            c.transaction_ref || '-',
            c.note || '-',
            c.status.toUpperCase(),
            formatCurrency(c.amount, sym),
          ])
        : [['No deposits recorded for this member in this month', '', '', '', '', '']],
  });

  // 5. Member Bazar & Grocery Purchases
  const memberExpenses = expenses
    .filter(
      (e) =>
        e.purchased_by_member_id === memberAccounting.memberId ||
        e.paid_by_member_id === memberAccounting.memberId
    )
    .sort((a, b) => a.purchase_date.localeCompare(b.purchase_date));

  y = ensureSpace(((doc as JsPdfWithAutoTable).lastAutoTable?.finalY ?? y + 100) + 22, 100);
  doc.setFontSize(11.5);
  doc.setFont('helvetica', 'bold');
  doc.text(`5. Member Bazar & Grocery Purchases (${memberExpenses.length})`, 40, y);

  autoTable(doc, {
    startY: y + 8,
    theme: 'striped',
    styles: { fontSize: 8.2, cellPadding: 4.5 },
    headStyles: { fillColor: [37, 99, 235], textColor: [255, 255, 255] },
    head: [['Date', 'Expense Title', 'Category', 'Source', 'Status', 'Amount']],
    body:
      memberExpenses.length > 0
        ? memberExpenses.map((e) => [
            formatDisplayDate(e.purchase_date),
            e.title,
            e.category_name,
            e.payment_source === 'personal'
              ? `Personal (${e.paid_by_name ?? e.purchased_by_name})`
              : 'Common Fund',
            e.status.toUpperCase(),
            formatCurrency(e.amount, sym),
          ])
        : [['No bazar purchases recorded by this member in this month', '', '', '', '', '']],
  });

  // Verification & Signature Footer
  y = ensureSpace(((doc as JsPdfWithAutoTable).lastAutoTable?.finalY ?? y + 100) + 34, 70);
  doc.setDrawColor(203, 213, 225);
  doc.line(40, y + 26, 200, y + 26);
  doc.line(pageWidth - 200, y + 26, pageWidth - 40, y + 26);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(`Member: ${memberAccounting.memberName}`, 40, y + 40);
  doc.text('House Admin Signature', pageWidth - 200, y + 40);
  doc.setFontSize(7.8);
  doc.text(
    `Generated by MessMate • Ledger Integrity: ${accounting.isLedgerBalanced ? 'Balanced (0.00 discrepancy)' : 'Pending meal logs'}`,
    40,
    y + 58
  );

  const safeMember = memberAccounting.memberName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_');
  const safePeriod = period.label.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  doc.save(`messmate_receipt_${safeMember}_${safePeriod}.pdf`);
}
