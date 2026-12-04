'use client';

import type jsPDF from 'jspdf';
import type { UserOptions } from 'jspdf-autotable';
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
import { formatCurrency, formatMeals, toDecimal } from '@/lib/currency';
import { formatDisplayDate } from '@/lib/date';
import { groupMemberDailyMeals } from '@/lib/exports/csv';
import { PAYMENT_METHOD_LABELS } from '@/lib/utils';

type JsPdfWithAutoTable = jsPDF & { lastAutoTable?: { finalY: number } };
type RGB = [number, number, number];

const COLORS = {
  ink: [29, 29, 31] as RGB,
  subtext: [110, 110, 115] as RGB,
  muted: [142, 142, 147] as RGB,
  surface: [245, 245, 247] as RGB,
  surfaceAlt: [250, 250, 252] as RGB,
  border: [229, 229, 234] as RGB,
  borderStrong: [209, 209, 214] as RGB,
  brand: [0, 113, 227] as RGB,
  brandSoft: [232, 241, 253] as RGB,
  positiveText: [20, 110, 62] as RGB,
  positiveFill: [236, 253, 245] as RGB,
  positiveBorder: [167, 243, 208] as RGB,
  negativeText: [185, 28, 28] as RGB,
  negativeFill: [254, 242, 242] as RGB,
  negativeBorder: [254, 202, 202] as RGB,
  warningText: [161, 98, 7] as RGB,
  warningFill: [254, 252, 232] as RGB,
  neutralText: [55, 65, 81] as RGB,
  neutralFill: [243, 244, 246] as RGB,
  neutralBorder: [209, 213, 219] as RGB,
  white: [255, 255, 255] as RGB,
};

/** jsPDF + autotable are ~300KB: load only when a PDF is actually requested. */
async function loadPdfLibs() {
  const [{ default: JsPdf }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  return { JsPdf, autoTable };
}

let cachedLogoDataUrl: string | null | undefined;

async function loadLogoDataUrl(): Promise<string | null> {
  if (cachedLogoDataUrl !== undefined) return cachedLogoDataUrl;
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    cachedLogoDataUrl = null;
    return null;
  }
  try {
    const res = await fetch('/masslogo.png');
    if (!res.ok) {
      cachedLogoDataUrl = null;
      return null;
    }
    const blob = await res.blob();
    const dataUrl = await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () =>
        resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
    cachedLogoDataUrl = dataUrl;
    return dataUrl;
  } catch {
    cachedLogoDataUrl = null;
    return null;
  }
}

export function getPdfCurrencyLabel(house: Pick<HouseRow, 'currency_symbol' | 'currency_code'>): string {
  // Built-in PDF Helvetica font only supports ASCII/Latin-1, so fall back to ISO code (e.g. BDT) for Unicode symbols like ৳
  return /^[\x20-\x7E]+$/.test(house.currency_symbol)
    ? house.currency_symbol
    : house.currency_code;
}

function drawBrandMark(doc: jsPDF, x: number, y: number, size: number, logoDataUrl: string | null) {
  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, 'PNG', x, y, size, size);
      return;
    } catch {
      // Fall back to vector mark if image decode fails
    }
  }
  doc.setFillColor(12, 24, 68);
  doc.roundedRect(x, y, size, size, size * 0.22, size * 0.22, 'F');
  doc.setTextColor(...COLORS.white);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(size * 0.42);
  doc.text('M', x + size / 2, y + size * 0.65, { align: 'center' });
}

function drawSectionHeading(
  doc: jsPDF,
  num: string,
  title: string,
  subtitle: string | null,
  x: number,
  y: number
): number {
  // Number pill
  doc.setFillColor(...COLORS.brandSoft);
  doc.roundedRect(x, y - 10, 22, 14, 4, 4, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLORS.brand);
  doc.text(num, x + 11, y - 0.5, { align: 'center' });

  // Section title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...COLORS.ink);
  doc.text(title, x + 28, y);

  if (subtitle) {
    const titleWidth = doc.getTextWidth(title);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...COLORS.subtext);
    doc.text(subtitle, x + 34 + titleWidth, y);
  }

  return y + 7;
}

function stampPageFooters(
  doc: jsPDF,
  leftLabel: string,
  integrityLabel: string
) {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 36;

  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.5);
    doc.line(margin, pageHeight - 32, pageWidth - margin, pageHeight - 32);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...COLORS.muted);
    doc.text(leftLabel, margin, pageHeight - 20);
    doc.text(integrityLabel, pageWidth / 2, pageHeight - 20, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - 20, {
      align: 'right',
    });
  }
}

function baseTableTheme(): Partial<UserOptions> {
  return {
    theme: 'plain',
    styles: {
      font: 'helvetica',
      fontSize: 8.4,
      cellPadding: { top: 5.5, right: 7, bottom: 5.5, left: 7 },
      textColor: COLORS.ink,
      lineColor: COLORS.border,
      lineWidth: 0.4,
    },
    headStyles: {
      fillColor: COLORS.surface,
      textColor: COLORS.subtext,
      fontStyle: 'bold',
      fontSize: 7.5,
      cellPadding: { top: 6, right: 7, bottom: 6, left: 7 },
    },
    alternateRowStyles: {
      fillColor: COLORS.surfaceAlt,
    },
    margin: { left: 36, right: 36, bottom: 44 },
  };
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
  const [{ JsPdf, autoTable }, logoDataUrl] = await Promise.all([
    loadPdfLibs(),
    loadLogoDataUrl(),
  ]);
  const { house, period, accounting, categorySummary, expenses, collections } = payload;
  const sym = getPdfCurrencyLabel(house);
  const doc = new JsPdf({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 36;

  // Top accent strip
  doc.setFillColor(...COLORS.brand);
  doc.rect(0, 0, pageWidth, 4, 'F');

  // Editorial Header
  drawBrandMark(doc, margin, 22, 32, logoDataUrl);
  doc.setTextColor(...COLORS.ink);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('Hishably', margin + 40, 36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...COLORS.subtext);
  doc.text('MONTHLY HOUSE FINANCIAL STATEMENT', margin + 40, 49);

  const issuedStr = new Date().toLocaleDateString('en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...COLORS.ink);
  doc.text(`${house.name}  •  ${period.label}`, pageWidth - margin, 34, {
    align: 'right',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...COLORS.subtext);
  doc.text(
    `Status: ${period.status.toUpperCase()}  •  Generated ${issuedStr}`,
    pageWidth - margin,
    48,
    { align: 'right' }
  );

  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.75);
  doc.line(margin, 66, pageWidth - margin, 66);

  let y = 86;
  y = drawSectionHeading(doc, '01', 'House Monthly Financial Summary', null, margin, y);

  autoTable(doc, {
    ...baseTableTheme(),
    startY: y,
    head: [['METRIC', 'AMOUNT / VALUE', 'METRIC', 'AMOUNT / VALUE']],
    columnStyles: {
      1: { halign: 'right', fontStyle: 'bold' },
      3: { halign: 'right', fontStyle: 'bold' },
    },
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
        `Due ${formatCurrency(accounting.totalReceivables, sym)} / Refund ${formatCurrency(accounting.totalPayables, sym)}`,
      ],
    ],
  });

  y = ((doc as JsPdfWithAutoTable).lastAutoTable?.finalY ?? y + 120) + 24;
  y = drawSectionHeading(doc, '02', 'Member-Wise Financial Settlement', null, margin, y);

  autoTable(doc, {
    ...baseTableTheme(),
    startY: y,
    styles: { ...baseTableTheme().styles, fontSize: 7.8, cellPadding: 4.8 },
    head: [
      [
        'MEMBER',
        'MEALS',
        'MEAL COST',
        'SHARED',
        'TOTAL COST',
        'DEPOSITS',
        'PERSONAL',
        'NET BALANCE',
        'STATUS',
      ],
    ],
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right', fontStyle: 'bold' },
    },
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

  y = ((doc as JsPdfWithAutoTable).lastAutoTable?.finalY ?? y + 140) + 24;
  if (y > 680) {
    doc.addPage();
    y = 48;
  }

  y = drawSectionHeading(doc, '03', 'Category-Wise Approved Expenses', null, margin, y);

  autoTable(doc, {
    ...baseTableTheme(),
    startY: y,
    head: [['CATEGORY', 'ALLOCATION TYPE', 'ENTRIES', 'SHARE %', 'TOTAL']],
    columnStyles: {
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right', fontStyle: 'bold' },
    },
    body:
      categorySummary.length > 0
        ? categorySummary.map((c) => [
            c.categoryName,
            c.isMealRelated ? 'Meal-Eligible' : 'Shared Utility',
            String(c.count),
            `${c.percentage}%`,
            formatCurrency(c.formattedAmount, sym),
          ])
        : [['No approved expenses in this period', '', '', '', '']],
  });

  const approvedExpenses = expenses.filter((e) => e.status === 'approved');
  if (approvedExpenses.length > 0) {
    doc.addPage();
    let ey = 48;
    ey = drawSectionHeading(doc, '04', 'Approved Bazar & Expense Ledger', `${approvedExpenses.length} entries`, margin, ey);
    autoTable(doc, {
      ...baseTableTheme(),
      startY: ey,
      head: [['DATE', 'TITLE', 'CATEGORY', 'PURCHASED BY', 'PAYMENT SOURCE', 'AMOUNT']],
      columnStyles: {
        5: { halign: 'right', fontStyle: 'bold' },
      },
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
      cy = 48;
    }
    cy = drawSectionHeading(doc, '05', 'Approved Money Collections', `${approvedCollections.length} entries`, margin, cy);
    autoTable(doc, {
      ...baseTableTheme(),
      startY: cy,
      head: [['DATE', 'MEMBER', 'METHOD', 'REFERENCE', 'NOTE', 'AMOUNT']],
      columnStyles: {
        5: { halign: 'right', fontStyle: 'bold' },
      },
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

  stampPageFooters(
    doc,
    `Hishably • ${house.name} (${period.label})`,
    accounting.isLedgerBalanced ? 'Ledger Verified (0.00 discrepancy)' : 'Pending meal allocation'
  );

  const safeSlug = `${house.name}_${period.label}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_');
  doc.save(`hishably_report_${safeSlug}.pdf`);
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
 * Builds the jsPDF document for an Individual Member A–Z Monthly Receipt
 * with an Apple Card / Stripe Statement-inspired editorial layout.
 */
export function renderMemberReceiptPdfDoc(
  JsPdfCtor: typeof jsPDF,
  autoTableFn: (doc: jsPDF, options: UserOptions) => void,
  payload: MemberReceiptPdfPayload,
  logoDataUrl: string | null = null
): jsPDF {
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
  const doc = new JsPdfCtor({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 36;
  const contentWidth = pageWidth - margin * 2;

  const ensureSpace = (currentY: number, needed = 115): number => {
    if (currentY + needed > pageHeight - 52) {
      doc.addPage();
      return 44;
    }
    return currentY;
  };

  // ── Top Accent Strip ───────────────────────────────────────────────────────
  doc.setFillColor(...COLORS.brand);
  doc.rect(0, 0, pageWidth, 4, 'F');

  // ── Clean Editorial Header (Logo + Receipt Metadata) ──────────────────────
  drawBrandMark(doc, margin, 22, 34, logoDataUrl);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15.5);
  doc.setTextColor(...COLORS.ink);
  doc.text('Hishably', margin + 42, 36);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...COLORS.subtext);
  doc.text('MEMBER MONTHLY STATEMENT & RECEIPT', margin + 42, 49);

  const memberCode = memberAccounting.memberName
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 6)
    .toUpperCase() || 'MEM';
  const receiptNo = `RCPT-${period.year}${String(period.month).padStart(2, '0')}-${memberCode}`;
  const issuedDate = new Date().toLocaleDateString('en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...COLORS.ink);
  doc.text(receiptNo, pageWidth - margin, 32, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...COLORS.subtext);
  doc.text(
    `Period: ${period.label} (${period.status.toUpperCase()})  •  Issued ${issuedDate}`,
    pageWidth - margin,
    46,
    { align: 'right' }
  );

  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.75);
  doc.line(margin, 66, pageWidth - margin, 66);

  // ── Two-Column Billed To / House Info Cards ───────────────────────────────
  let y = 78;
  const colGap = 10;
  const colW = (contentWidth - colGap) / 2;
  const infoCardH = 62;

  // Left card: Member
  doc.setFillColor(...COLORS.surface);
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.5);
  doc.roundedRect(margin, y, colW, infoCardH, 7, 7, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...COLORS.muted);
  doc.text('STATEMENT FOR MEMBER', margin + 12, y + 15);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...COLORS.ink);
  doc.text(memberAccounting.memberName, margin + 12, y + 31);

  const roomText = memberProfile?.room_number ? `Room ${memberProfile.room_number}` : 'No room set';
  const roleText = memberAccounting.memberRole === 'admin' ? 'House Admin' : 'Member';
  const contactText = memberProfile?.email || memberProfile?.phone || '';

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...COLORS.subtext);
  doc.text(
    `${roomText}  •  ${roleText}${contactText ? `  •  ${contactText}` : ''}`,
    margin + 12,
    y + 46,
    { maxWidth: colW - 24 }
  );

  // Right card: House & Period
  const rightX = margin + colW + colGap;
  doc.setFillColor(...COLORS.surface);
  doc.setDrawColor(...COLORS.border);
  doc.roundedRect(rightX, y, colW, infoCardH, 7, 7, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...COLORS.muted);
  doc.text('HOUSE & BILLING CYCLE', rightX + 12, y + 15);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...COLORS.ink);
  doc.text(house.name, rightX + 12, y + 31, { maxWidth: colW - 24 });

  const policyShort =
    accounting.policy === 'equal_active' ? 'Equal Utility Split' : 'Meal-Proportional Split';
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...COLORS.subtext);
  doc.text(
    `${formatDisplayDate(period.start_date)} - ${formatDisplayDate(period.end_date)}  •  ${policyShort}`,
    rightX + 12,
    y + 46,
    { maxWidth: colW - 24 }
  );

  // ── Hero Settlement Verdict Banner ─────────────────────────────────────────
  y += infoCardH + 10;
  const isReceive = memberAccounting.settlementStatus === 'to_receive';
  const isPay = memberAccounting.settlementStatus === 'to_pay';

  const vFill = isReceive
    ? COLORS.positiveFill
    : isPay
      ? COLORS.negativeFill
      : COLORS.neutralFill;
  const vBorder = isReceive
    ? COLORS.positiveBorder
    : isPay
      ? COLORS.negativeBorder
      : COLORS.neutralBorder;
  const vText = isReceive
    ? COLORS.positiveText
    : isPay
      ? COLORS.negativeText
      : COLORS.neutralText;

  const verdictH = 54;
  doc.setFillColor(...vFill);
  doc.setDrawColor(...vBorder);
  doc.setLineWidth(0.9);
  doc.roundedRect(margin, y, contentWidth, verdictH, 8, 8, 'FD');

  const statusHeadline = isReceive
    ? 'REFUND DUE TO MEMBER (WILL RECEIVE)'
    : isPay
      ? 'BALANCE DUE TO HOUSE (NEED TO PAY)'
      : 'ACCOUNT FULLY SETTLED';

  const primaryAmount = isReceive
    ? formatCurrency(memberAccounting.amountToReceive, sym)
    : isPay
      ? formatCurrency(memberAccounting.amountToPay, sym)
      : formatCurrency(0, sym);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...vText);
  doc.text(statusHeadline, margin + 14, y + 19);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...COLORS.subtext);
  const settledInfo = memberAccounting.isPaidSettled
    ? `Settlement Status: Marked Paid${memberAccounting.settledAt ? ` (${formatDisplayDate(memberAccounting.settledAt)})` : ''}`
    : 'Settlement Status: Open / Pending Confirmation';
  doc.text(
    `Net Balance: ${formatCurrency(memberAccounting.netBalance, sym, { signed: true })}   •   ${settledInfo}`,
    margin + 14,
    y + 36
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(...vText);
  doc.text(primaryAmount, pageWidth - margin - 14, y + 33, { align: 'right' });

  // ── 4-Card KPI Strip ──────────────────────────────────────────────────────
  y += verdictH + 10;
  const totalCreditsDec = toDecimal(memberAccounting.approvedContributions).plus(
    toDecimal(memberAccounting.personalExpensesPaid)
  );
  const kpiGap = 8;
  const kpiW = (contentWidth - kpiGap * 3) / 4;
  const kpiH = 48;

  const kpis = [
    {
      label: 'TOTAL MEALS',
      value: `${formatMeals(memberAccounting.totalMeals)}`,
      sub: `B:${formatMeals(memberAccounting.breakfastMeals)}  L:${formatMeals(memberAccounting.lunchMeals)}  D:${formatMeals(memberAccounting.dinnerMeals)}`,
    },
    {
      label: 'HOUSE MEAL RATE',
      value: accounting.mealRateExact
        ? `${sym} ${Number(accounting.mealRateExact).toFixed(2)}`
        : 'N/A',
      sub: accounting.mealRateExact
        ? `Exact: ${accounting.mealRateExact}`
        : '0 house meals',
    },
    {
      label: 'TOTAL COST (A)',
      value: formatCurrency(memberAccounting.totalAllocatedCost, sym),
      sub: `Meal ${formatCurrency(memberAccounting.mealCost, sym)} + Util`,
    },
    {
      label: 'TOTAL CREDITS (B)',
      value: formatCurrency(totalCreditsDec, sym),
      sub: 'Deposits + Personal Bazar',
    },
  ];

  kpis.forEach((kpi, idx) => {
    const kx = margin + idx * (kpiW + kpiGap);
    doc.setFillColor(...COLORS.white);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.5);
    doc.roundedRect(kx, y, kpiW, kpiH, 6, 6, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(...COLORS.muted);
    doc.text(kpi.label, kx + 9, y + 13);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...COLORS.ink);
    doc.text(kpi.value, kx + 9, y + 28, { maxWidth: kpiW - 18 });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...COLORS.subtext);
    doc.text(kpi.sub, kx + 9, y + 40, { maxWidth: kpiW - 18 });
  });

  // ── 01. A-Z Financial Calculation Breakdown ───────────────────────────────
  y += kpiH + 22;
  y = drawSectionHeading(
    doc,
    '01',
    'Monthly Financial Breakdown',
    'Exact Decimal.js Reconciliation',
    margin,
    y
  );

  const mealRateStr = accounting.mealRateExact
    ? `${sym} ${Number(accounting.mealRateExact).toFixed(2)} / meal`
    : 'Not Available (0 meals)';

  autoTableFn(doc, {
    ...baseTableTheme(),
    startY: y,
    head: [['LINE ITEM', 'CALCULATION & NOTES', 'AMOUNT / QTY']],
    columnStyles: {
      0: { cellWidth: 155 },
      2: { halign: 'right', cellWidth: 115 },
    },
    body: [
      [
        'House Meal Rate',
        `${formatCurrency(accounting.mealEligibleExpenses, sym)} meal bazar / ${formatMeals(accounting.totalMeals)} house meals`,
        mealRateStr,
      ],
      [
        'Member Meal Consumption',
        `Breakfast ${formatMeals(memberAccounting.breakfastMeals)}  •  Lunch ${formatMeals(memberAccounting.lunchMeals)}  •  Dinner ${formatMeals(memberAccounting.dinnerMeals)}`,
        `${formatMeals(memberAccounting.totalMeals)} meals`,
      ],
      [
        'Member Meal Cost',
        `${formatMeals(memberAccounting.totalMeals)} meals x meal rate (cent-reconciled)`,
        formatCurrency(memberAccounting.mealCost, sym),
      ],
      [
        'Shared Utility & Non-Meal Share',
        `${policyShort} (House total: ${formatCurrency(accounting.sharedExpenses, sym)})`,
        formatCurrency(memberAccounting.sharedCost, sym),
      ],
      [
        'TOTAL ALLOCATED COST (A)',
        'Meal Cost + Shared Utility Share',
        formatCurrency(memberAccounting.totalAllocatedCost, sym),
      ],
      [
        'Approved Money Deposits',
        memberAccounting.pendingContributionsNumber > 0
          ? `Excludes pending deposits: ${formatCurrency(memberAccounting.pendingContributions, sym)}`
          : 'Confirmed deposits into house fund',
        formatCurrency(memberAccounting.approvedContributions, sym),
      ],
      [
        'Personal Out-of-Pocket Bazar',
        'Paid from own pocket (common-fund purchases excluded)',
        formatCurrency(memberAccounting.personalExpensesPaid, sym),
      ],
      [
        'TOTAL MEMBER CREDITS (B)',
        'Approved Deposits + Personal Out-of-Pocket Bazar',
        formatCurrency(totalCreditsDec, sym),
      ],
      [
        'FINAL NET BALANCE (B - A)',
        isReceive
          ? 'Positive balance — refundable to member'
          : isPay
            ? 'Negative balance — payable to house'
            : 'Settled — zero balance',
        formatCurrency(memberAccounting.netBalance, sym, { signed: true }),
      ],
    ],
    didParseCell(hookData) {
      if (hookData.section !== 'body') return;
      if (hookData.row.index === 4 || hookData.row.index === 7) {
        hookData.cell.styles.fontStyle = 'bold';
        hookData.cell.styles.fillColor = COLORS.surface;
      } else if (hookData.row.index === 8) {
        hookData.cell.styles.fontStyle = 'bold';
        hookData.cell.styles.fillColor = vFill;
        hookData.cell.styles.textColor = vText;
      }
    },
  });

  // ── 02. Daily Meal Log ────────────────────────────────────────────────────
  const dailyMeals = groupMemberDailyMeals(meals, memberAccounting.memberId);
  y = ensureSpace(((doc as JsPdfWithAutoTable).lastAutoTable?.finalY ?? y + 180) + 22, 105);
  y = drawSectionHeading(
    doc,
    '02',
    'Daily Meal Consumption Log',
    `${dailyMeals.length} active day${dailyMeals.length === 1 ? '' : 's'}`,
    margin,
    y
  );

  const totalMealRowIndex = dailyMeals.length;
  autoTableFn(doc, {
    ...baseTableTheme(),
    startY: y,
    head: [['DATE', 'BREAKFAST', 'LUNCH', 'DINNER', 'DAY TOTAL', 'NOTE']],
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right', fontStyle: 'bold' },
    },
    body:
      dailyMeals.length > 0
        ? [
            ...dailyMeals.map((d) => [
              formatDisplayDate(d.date),
              formatMeals(d.breakfast),
              formatMeals(d.lunch),
              formatMeals(d.dinner),
              formatMeals(d.total),
              d.note || '—',
            ]),
            [
              'MONTHLY TOTAL',
              formatMeals(memberAccounting.breakfastMeals),
              formatMeals(memberAccounting.lunchMeals),
              formatMeals(memberAccounting.dinnerMeals),
              formatMeals(memberAccounting.totalMeals),
              '',
            ],
          ]
        : [['No meals logged for this member in this billing period', '', '', '', '', '']],
    didParseCell(hookData) {
      if (
        dailyMeals.length > 0 &&
        hookData.section === 'body' &&
        hookData.row.index === totalMealRowIndex
      ) {
        hookData.cell.styles.fontStyle = 'bold';
        hookData.cell.styles.fillColor = COLORS.surface;
      }
    },
  });

  // ── 03. Shared Utility Bills ──────────────────────────────────────────────
  const sharedBills = expenses
    .filter((e) => e.status === 'approved' && !e.is_meal_related)
    .sort((a, b) => a.purchase_date.localeCompare(b.purchase_date));

  y = ensureSpace(((doc as JsPdfWithAutoTable).lastAutoTable?.finalY ?? y + 90) + 22, 95);
  y = drawSectionHeading(
    doc,
    '03',
    'Shared House Utility Bills',
    `${sharedBills.length} bill${sharedBills.length === 1 ? '' : 's'}`,
    margin,
    y
  );

  autoTableFn(doc, {
    ...baseTableTheme(),
    startY: y,
    head: [['DATE', 'BILL TITLE', 'CATEGORY', 'PAID SOURCE', 'HOUSE AMOUNT']],
    columnStyles: {
      4: { halign: 'right', fontStyle: 'bold' },
    },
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
        : [['No shared non-meal utility bills recorded in this period', '', '', '', '']],
  });

  // ── 04. Member Money Deposits / Collections ───────────────────────────────
  const memberCollections = collections
    .filter((c) => c.member_id === memberAccounting.memberId)
    .sort((a, b) => a.collection_date.localeCompare(b.collection_date));

  y = ensureSpace(((doc as JsPdfWithAutoTable).lastAutoTable?.finalY ?? y + 90) + 22, 95);
  y = drawSectionHeading(
    doc,
    '04',
    'Member Money Deposits',
    `${memberCollections.length} record${memberCollections.length === 1 ? '' : 's'}`,
    margin,
    y
  );

  autoTableFn(doc, {
    ...baseTableTheme(),
    startY: y,
    head: [['DATE', 'METHOD', 'REFERENCE', 'NOTE', 'STATUS', 'AMOUNT']],
    columnStyles: {
      5: { halign: 'right', fontStyle: 'bold' },
    },
    body:
      memberCollections.length > 0
        ? memberCollections.map((c) => [
            formatDisplayDate(c.collection_date),
            PAYMENT_METHOD_LABELS[c.payment_method],
            c.transaction_ref || '—',
            c.note || '—',
            c.status.toUpperCase(),
            formatCurrency(c.amount, sym),
          ])
        : [['No deposits recorded for this member in this period', '', '', '', '', '']],
    didParseCell(hookData) {
      if (hookData.section === 'body' && hookData.column.index === 4 && memberCollections.length > 0) {
        const val = String(hookData.cell.raw);
        if (val === 'APPROVED') hookData.cell.styles.textColor = COLORS.positiveText;
        else if (val === 'PENDING') hookData.cell.styles.textColor = COLORS.warningText;
        else if (val === 'REJECTED') hookData.cell.styles.textColor = COLORS.negativeText;
        hookData.cell.styles.fontStyle = 'bold';
      }
    },
  });

  // ── 05. Member Bazar & Grocery Purchases ──────────────────────────────────
  const memberExpenses = expenses
    .filter(
      (e) =>
        e.purchased_by_member_id === memberAccounting.memberId ||
        e.paid_by_member_id === memberAccounting.memberId
    )
    .sort((a, b) => a.purchase_date.localeCompare(b.purchase_date));

  y = ensureSpace(((doc as JsPdfWithAutoTable).lastAutoTable?.finalY ?? y + 90) + 22, 95);
  y = drawSectionHeading(
    doc,
    '05',
    'Bazar & Expense Purchases',
    `${memberExpenses.length} trip${memberExpenses.length === 1 ? '' : 's'}`,
    margin,
    y
  );

  autoTableFn(doc, {
    ...baseTableTheme(),
    startY: y,
    head: [['DATE', 'ITEM / TITLE', 'CATEGORY', 'PAYMENT SOURCE', 'STATUS', 'AMOUNT']],
    columnStyles: {
      5: { halign: 'right', fontStyle: 'bold' },
    },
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
        : [['No bazar purchases recorded by this member in this period', '', '', '', '', '']],
    didParseCell(hookData) {
      if (hookData.section === 'body' && hookData.column.index === 4 && memberExpenses.length > 0) {
        const val = String(hookData.cell.raw);
        if (val === 'APPROVED') hookData.cell.styles.textColor = COLORS.positiveText;
        else if (val === 'PENDING') hookData.cell.styles.textColor = COLORS.warningText;
        else if (val === 'REJECTED') hookData.cell.styles.textColor = COLORS.negativeText;
        hookData.cell.styles.fontStyle = 'bold';
      }
    },
  });

  // ── Sign-Off & Verification Block ─────────────────────────────────────────
  y = ensureSpace(((doc as JsPdfWithAutoTable).lastAutoTable?.finalY ?? y + 90) + 26, 78);

  doc.setFillColor(...COLORS.surface);
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.5);
  doc.roundedRect(margin, y, contentWidth, 58, 7, 7, 'FD');

  doc.setDrawColor(...COLORS.borderStrong);
  doc.line(margin + 16, y + 36, margin + 190, y + 36);
  doc.line(pageWidth - margin - 190, y + 36, pageWidth - margin - 16, y + 36);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLORS.subtext);
  doc.text(`Member Acknowledgement (${memberAccounting.memberName})`, margin + 16, y + 48);
  doc.text('House Admin Verification', pageWidth - margin - 16, y + 48, {
    align: 'right',
  });

  // ── Multi-Page Footers (Page X of Y) ──────────────────────────────────────
  stampPageFooters(
    doc,
    `${receiptNo} • ${house.name} • ${memberAccounting.memberName}`,
    accounting.isLedgerBalanced
      ? 'Double-Entry Verified (0.00 discrepancy)'
      : 'Pending meal logs'
  );

  return doc;
}

export async function downloadMemberReceiptPdf(payload: MemberReceiptPdfPayload): Promise<void> {
  const [{ JsPdf, autoTable }, logoDataUrl] = await Promise.all([
    loadPdfLibs(),
    loadLogoDataUrl(),
  ]);

  const doc = renderMemberReceiptPdfDoc(JsPdf, autoTable, payload, logoDataUrl);

  const safeMember = payload.memberAccounting.memberName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_');
  const safePeriod = payload.period.label.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  doc.save(`hishably_receipt_${safeMember}_${safePeriod}.pdf`);
}
