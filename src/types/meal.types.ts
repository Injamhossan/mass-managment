import type { Database, MealQuantity, MealType } from './database.types';

export type MealEntryRow = Database['public']['Tables']['meal_entries']['Row'];

export interface MealEntryWithMember extends MealEntryRow {
  member_name: string;
}

export interface DailyMealDraft {
  memberId: string;
  mealDate: string;
  breakfast: MealQuantity;
  lunch: MealQuantity;
  dinner: MealQuantity;
  note?: string;
}

export interface MemberMealTotals {
  memberId: string;
  memberName: string;
  breakfast: number;
  lunch: number;
  dinner: number;
  totalMeals: number;
  sharePercent: number;
}

export type MealSlotKey = `${string}__${string}__${MealType}`;
