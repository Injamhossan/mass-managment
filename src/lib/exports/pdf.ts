'use client';

import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { MonthlyAccountingSummary } from '@/types/accounting.types';
import type { CollectionWithRelations } from '@/types/collection.types';
import type {
  CategoryExpenseSummary,
  ExpenseWithRelations,
} from '@/types/expense.types';
import type { HouseRow, MonthlyPeriodRow } from '@/types/member.types';
import { formatCurrency, formatMeals } from '@/lib/currency';
import { formatDisplayDate } from '@/lib/date';
import { PAYMENT_METHOD_LABELS } from '@/lib/utils';

export interface PdfReportPayload {
  house: HouseRow;
  period: MonthlyPeriodRow;
  accounting: MonthlyAccountingSummary;
  categorySummary: CategoryExpenseSummary[];
  expenses: ExpenseWithRelations[];
  collections: CollectionWithRelations[];
}

export function downloadMonthlyReportPdf(payload: PdfReportPayload): void {
  const { house, period, accounting, categorySummary, expenses, collections } = payload;
  const sym = house.currency_symbol;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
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
        accounting.mealRateDisplay,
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

  const afterSummaryY =
    (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 120;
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

  const afterMembersY =
    (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 140;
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
    const prevY =
      (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 720;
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
        c.transaction_ref || '—',
        c.note || '—',
        formatCurrency(c.amount, sym),
      ]),
    });
  }

  const safeSlug = `${house.name}_${period.label}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_');
  doc.save(`messmate_report_${safeSlug}.pdf`);
}
