import type {
  Database,
  SettlementStatus,
  SharedExpensePolicy,
} from './database.types';

export type SettlementRecordRow =
  Database['public']['Tables']['settlement_records']['Row'];

export interface MemberAccountingRow {
  memberId: string;
  memberName: string;
  memberStatus: 'active' | 'inactive';
  memberRole: 'admin' | 'member';
  breakfastMeals: number;
  lunchMeals: number;
  dinnerMeals: number;
  totalMeals: number;
  mealCost: string;
  mealCostNumber: number;
  sharedCost: string;
  sharedCostNumber: number;
  totalAllocatedCost: string;
  totalAllocatedCostNumber: number;
  approvedContributions: string;
  approvedContributionsNumber: number;
  pendingContributions: string;
  pendingContributionsNumber: number;
  personalExpensesPaid: string;
  personalExpensesPaidNumber: number;
  netBalance: string;
  netBalanceNumber: number;
  settlementStatus: SettlementStatus;
  amountToPay: string;
  amountToPayNumber: number;
  amountToReceive: string;
  amountToReceiveNumber: number;
  isPaidSettled: boolean;
  settledAt: string | null;
}

export interface MonthlyAccountingSummary {
  periodId: string;
  periodLabel: string;
  policy: SharedExpensePolicy;
  activeMemberCount: number;
  participatingMemberCount: number;
  totalMeals: number;
  totalBreakfastMeals: number;
  totalLunchMeals: number;
  totalDinnerMeals: number;
  totalExpenses: string;
  totalExpensesNumber: number;
  mealEligibleExpenses: string;
  mealEligibleExpensesNumber: number;
  sharedExpenses: string;
  sharedExpensesNumber: number;
  commonFundExpenses: string;
  commonFundExpensesNumber: number;
  personalExpenses: string;
  personalExpensesNumber: number;
  pendingExpensesCount: number;
  pendingExpensesAmount: string;
  mealRateExact: string | null;
  mealRateDisplay: string;
  mealRateNumber: number | null;
  unallocatedMealExpenses: string;
  totalApprovedContributions: string;
  totalApprovedContributionsNumber: number;
  pendingCollectionsCount: number;
  pendingCollectionsAmount: string;
  totalAllocatedMemberCosts: string;
  totalAllocatedMemberCostsNumber: number;
  remainingCommonFundBalance: string;
  remainingCommonFundBalanceNumber: number;
  totalReceivables: string;
  totalReceivablesNumber: number;
  totalPayables: string;
  totalPayablesNumber: number;
  /**
   * Ledger integrity identity:
   * Remaining Common Fund Cash + Total Receivables (member dues) - Total Payables (member refunds) === 0.00
   */
  ledgerDiscrepancy: string;
  isLedgerBalanced: boolean;
  members: MemberAccountingRow[];
}

export interface ActionResult<T = void> {
  success: boolean;
  message?: string;
  error?: string;
  data?: T;
}
