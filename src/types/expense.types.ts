import type { Database } from './database.types';

export type ExpenseCategoryRow = Database['public']['Tables']['expense_categories']['Row'];
export type ExpenseRow = Database['public']['Tables']['expenses']['Row'];

export interface ExpenseWithRelations extends ExpenseRow {
  category_name: string;
  category_color: string;
  purchased_by_name: string;
  paid_by_name: string | null;
}

export interface CategoryExpenseSummary {
  categoryId: string;
  categoryName: string;
  color: string;
  isMealRelated: boolean;
  totalAmount: number;
  formattedAmount: string;
  count: number;
  percentage: number;
}

export interface GroceryContributorSummary {
  memberId: string;
  memberName: string;
  personalSpent: number;
  commonFundPurchased: number;
  totalPurchased: number;
  tripCount: number;
}
