export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type SharedExpensePolicy = 'equal_active' | 'proportional_meals';
export type MemberRole = 'admin' | 'member';
export type MemberStatus = 'active' | 'inactive';
export type PeriodStatus = 'open' | 'closed';
export type MealType = 'breakfast' | 'lunch' | 'dinner';
export type MealQuantity = 0 | 0.5 | 1 | 1.5 | 2;
export type PaymentSource = 'personal' | 'common_fund';
export type PaymentMethod = 'cash' | 'bkash' | 'nagad' | 'rocket' | 'bank' | 'other';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected';
export type SettlementStatus = 'to_pay' | 'to_receive' | 'settled';
export type PlatformAdminRole = 'owner' | 'super_admin' | 'support_admin';
export type AnnouncementTone = 'info' | 'warning' | 'positive';
export type PlatformPlanSlug = 'free' | 'pro' | 'hostel';
export type HouseSubscriptionStatus =
  | 'active'
  | 'trialing'
  | 'past_due'
  | 'suspended'
  | 'grandfathered';

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string;
          email: string;
          phone: string | null;
          avatar_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name?: string;
          email: string;
          phone?: string | null;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string;
          email?: string;
          phone?: string | null;
          avatar_url?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      houses: {
        Row: {
          id: string;
          name: string;
          address: string | null;
          currency_code: string;
          currency_symbol: string;
          shared_expense_policy: SharedExpensePolicy;
          invite_code: string;
          created_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          address?: string | null;
          currency_code?: string;
          currency_symbol?: string;
          shared_expense_policy?: SharedExpensePolicy;
          invite_code: string;
          created_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          address?: string | null;
          currency_code?: string;
          currency_symbol?: string;
          shared_expense_policy?: SharedExpensePolicy;
          invite_code?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      house_members: {
        Row: {
          id: string;
          house_id: string;
          user_id: string | null;
          display_name: string;
          email: string | null;
          phone: string | null;
          room_number: string | null;
          role: MemberRole;
          status: MemberStatus;
          joined_at: string;
          deactivated_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          house_id: string;
          user_id?: string | null;
          display_name: string;
          email?: string | null;
          phone?: string | null;
          room_number?: string | null;
          role?: MemberRole;
          status?: MemberStatus;
          joined_at?: string;
          deactivated_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          user_id?: string | null;
          display_name?: string;
          email?: string | null;
          phone?: string | null;
          room_number?: string | null;
          role?: MemberRole;
          status?: MemberStatus;
          joined_at?: string;
          deactivated_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'house_members_house_id_fkey';
            columns: ['house_id'];
            isOneToOne: false;
            referencedRelation: 'houses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'house_members_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      monthly_periods: {
        Row: {
          id: string;
          house_id: string;
          year: number;
          month: number;
          label: string;
          start_date: string;
          end_date: string;
          status: PeriodStatus;
          shared_expense_policy: SharedExpensePolicy;
          closed_at: string | null;
          closed_by: string | null;
          reopened_at: string | null;
          reopened_by: string | null;
          reopen_reason: string | null;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          house_id: string;
          year: number;
          month: number;
          label: string;
          start_date: string;
          end_date: string;
          status?: PeriodStatus;
          shared_expense_policy?: SharedExpensePolicy;
          closed_at?: string | null;
          closed_by?: string | null;
          reopened_at?: string | null;
          reopened_by?: string | null;
          reopen_reason?: string | null;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          status?: PeriodStatus;
          shared_expense_policy?: SharedExpensePolicy;
          closed_at?: string | null;
          closed_by?: string | null;
          reopened_at?: string | null;
          reopened_by?: string | null;
          reopen_reason?: string | null;
          notes?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      expense_categories: {
        Row: {
          id: string;
          house_id: string;
          name: string;
          slug: string;
          is_meal_related: boolean;
          color: string;
          sort_order: number;
          is_system: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          house_id: string;
          name: string;
          slug: string;
          is_meal_related?: boolean;
          color?: string;
          sort_order?: number;
          is_system?: boolean;
          created_at?: string;
        };
        Update: {
          name?: string;
          is_meal_related?: boolean;
          color?: string;
          sort_order?: number;
        };
        Relationships: [];
      };
      meal_entries: {
        Row: {
          id: string;
          house_id: string;
          period_id: string;
          member_id: string;
          meal_date: string;
          meal_type: MealType;
          quantity: number;
          note: string | null;
          created_by: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          house_id: string;
          period_id: string;
          member_id: string;
          meal_date: string;
          meal_type: MealType;
          quantity: number;
          note?: string | null;
          created_by?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          quantity?: number;
          note?: string | null;
          updated_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      expenses: {
        Row: {
          id: string;
          house_id: string;
          period_id: string;
          category_id: string;
          title: string;
          amount: string | number;
          purchase_date: string;
          purchased_by_member_id: string;
          payment_source: PaymentSource;
          paid_by_member_id: string | null;
          payment_method: PaymentMethod;
          is_meal_related: boolean;
          description: string | null;
          receipt_url: string | null;
          status: ApprovalStatus;
          rejection_reason: string | null;
          submitted_by: string | null;
          approved_by: string | null;
          approved_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          house_id: string;
          period_id: string;
          category_id: string;
          title: string;
          amount: string | number;
          purchase_date: string;
          purchased_by_member_id: string;
          payment_source: PaymentSource;
          paid_by_member_id?: string | null;
          payment_method?: PaymentMethod;
          is_meal_related?: boolean;
          description?: string | null;
          receipt_url?: string | null;
          status?: ApprovalStatus;
          rejection_reason?: string | null;
          submitted_by?: string | null;
          approved_by?: string | null;
          approved_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          category_id?: string;
          title?: string;
          amount?: string | number;
          purchase_date?: string;
          purchased_by_member_id?: string;
          payment_source?: PaymentSource;
          paid_by_member_id?: string | null;
          payment_method?: PaymentMethod;
          is_meal_related?: boolean;
          description?: string | null;
          receipt_url?: string | null;
          status?: ApprovalStatus;
          rejection_reason?: string | null;
          approved_by?: string | null;
          approved_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      collections: {
        Row: {
          id: string;
          house_id: string;
          period_id: string;
          member_id: string;
          amount: string | number;
          collection_date: string;
          payment_method: PaymentMethod;
          transaction_ref: string | null;
          note: string | null;
          receipt_url: string | null;
          recorded_by: string | null;
          status: ApprovalStatus;
          rejection_reason: string | null;
          approved_by: string | null;
          approved_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          house_id: string;
          period_id: string;
          member_id: string;
          amount: string | number;
          collection_date: string;
          payment_method: PaymentMethod;
          transaction_ref?: string | null;
          note?: string | null;
          receipt_url?: string | null;
          recorded_by?: string | null;
          status?: ApprovalStatus;
          rejection_reason?: string | null;
          approved_by?: string | null;
          approved_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          member_id?: string;
          amount?: string | number;
          collection_date?: string;
          payment_method?: PaymentMethod;
          transaction_ref?: string | null;
          note?: string | null;
          receipt_url?: string | null;
          status?: ApprovalStatus;
          rejection_reason?: string | null;
          approved_by?: string | null;
          approved_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      settlement_records: {
        Row: {
          id: string;
          house_id: string;
          period_id: string;
          member_id: string;
          total_meals: string | number;
          meal_rate: string | number | null;
          meal_cost: string | number;
          shared_cost: string | number;
          total_allocated_cost: string | number;
          approved_contributions: string | number;
          personal_expenses_paid: string | number;
          net_balance: string | number;
          settlement_status: SettlementStatus;
          is_paid_settled: boolean;
          settled_at: string | null;
          settled_by: string | null;
          snapshot_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          house_id: string;
          period_id: string;
          member_id: string;
          total_meals?: string | number;
          meal_rate?: string | number | null;
          meal_cost?: string | number;
          shared_cost?: string | number;
          total_allocated_cost?: string | number;
          approved_contributions?: string | number;
          personal_expenses_paid?: string | number;
          net_balance?: string | number;
          settlement_status?: SettlementStatus;
          is_paid_settled?: boolean;
          settled_at?: string | null;
          settled_by?: string | null;
          snapshot_at?: string;
        };
        Update: {
          is_paid_settled?: boolean;
          settled_at?: string | null;
          settled_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      audit_logs: {
        Row: {
          id: string;
          house_id: string;
          period_id: string | null;
          actor_user_id: string | null;
          actor_name: string | null;
          action: string;
          entity_type: string;
          entity_id: string | null;
          reason: string | null;
          old_data: Json | null;
          new_data: Json | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          house_id: string;
          period_id?: string | null;
          actor_user_id?: string | null;
          actor_name?: string | null;
          action: string;
          entity_type: string;
          entity_id?: string | null;
          reason?: string | null;
          old_data?: Json | null;
          new_data?: Json | null;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      platform_admins: {
        Row: {
          user_id: string;
          role: PlatformAdminRole;
          is_active: boolean;
          granted_by: string | null;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          role?: PlatformAdminRole;
          is_active?: boolean;
          granted_by?: string | null;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          role?: PlatformAdminRole;
          is_active?: boolean;
          granted_by?: string | null;
          notes?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      platform_settings: {
        Row: {
          id: boolean;
          site_name: string;
          maintenance_mode: boolean;
          maintenance_message: string;
          announcement_enabled: boolean;
          announcement_text: string;
          announcement_tone: AnnouncementTone;
          allow_new_registrations: boolean;
          allow_house_creation: boolean;
          allow_house_joins: boolean;
          allow_receipt_uploads: boolean;
          allow_exports: boolean;
          default_house_plan: PlatformPlanSlug;
          default_max_members_free: number;
          support_email: string;
          support_phone: string;
          updated_by: string | null;
          updated_at: string;
        };
        Insert: {
          id?: boolean;
          site_name?: string;
          maintenance_mode?: boolean;
          maintenance_message?: string;
          announcement_enabled?: boolean;
          announcement_text?: string;
          announcement_tone?: AnnouncementTone;
          allow_new_registrations?: boolean;
          allow_house_creation?: boolean;
          allow_house_joins?: boolean;
          allow_receipt_uploads?: boolean;
          allow_exports?: boolean;
          default_house_plan?: PlatformPlanSlug;
          default_max_members_free?: number;
          support_email?: string;
          support_phone?: string;
          updated_by?: string | null;
          updated_at?: string;
        };
        Update: {
          site_name?: string;
          maintenance_mode?: boolean;
          maintenance_message?: string;
          announcement_enabled?: boolean;
          announcement_text?: string;
          announcement_tone?: AnnouncementTone;
          allow_new_registrations?: boolean;
          allow_house_creation?: boolean;
          allow_house_joins?: boolean;
          allow_receipt_uploads?: boolean;
          allow_exports?: boolean;
          default_house_plan?: PlatformPlanSlug;
          default_max_members_free?: number;
          support_email?: string;
          support_phone?: string;
          updated_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_account_controls: {
        Row: {
          user_id: string;
          is_suspended: boolean;
          suspended_reason: string | null;
          suspended_at: string | null;
          suspended_by: string | null;
          can_create_house: boolean;
          can_upload_receipts: boolean;
          admin_notes: string | null;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          is_suspended?: boolean;
          suspended_reason?: string | null;
          suspended_at?: string | null;
          suspended_by?: string | null;
          can_create_house?: boolean;
          can_upload_receipts?: boolean;
          admin_notes?: string | null;
          updated_at?: string;
        };
        Update: {
          is_suspended?: boolean;
          suspended_reason?: string | null;
          suspended_at?: string | null;
          suspended_by?: string | null;
          can_create_house?: boolean;
          can_upload_receipts?: boolean;
          admin_notes?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      house_platform_controls: {
        Row: {
          house_id: string;
          plan_slug: PlatformPlanSlug;
          subscription_status: HouseSubscriptionStatus;
          is_suspended: boolean;
          suspended_reason: string | null;
          max_members_override: number | null;
          allow_exports_override: boolean | null;
          allow_receipt_uploads_override: boolean | null;
          expires_at: string | null;
          admin_notes: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          house_id: string;
          plan_slug?: PlatformPlanSlug;
          subscription_status?: HouseSubscriptionStatus;
          is_suspended?: boolean;
          suspended_reason?: string | null;
          max_members_override?: number | null;
          allow_exports_override?: boolean | null;
          allow_receipt_uploads_override?: boolean | null;
          expires_at?: string | null;
          admin_notes?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          plan_slug?: PlatformPlanSlug;
          subscription_status?: HouseSubscriptionStatus;
          is_suspended?: boolean;
          suspended_reason?: string | null;
          max_members_override?: number | null;
          allow_exports_override?: boolean | null;
          allow_receipt_uploads_override?: boolean | null;
          expires_at?: string | null;
          admin_notes?: string | null;
          updated_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      platform_audit_logs: {
        Row: {
          id: string;
          actor_user_id: string | null;
          actor_email: string | null;
          action: string;
          target_type: string;
          target_id: string | null;
          summary: string;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          actor_user_id?: string | null;
          actor_email?: string | null;
          action: string;
          target_type: string;
          target_id?: string | null;
          summary: string;
          metadata?: Json;
          created_at?: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      create_house_with_admin: {
        Args: {
          p_name: string;
          p_address?: string | null;
          p_currency_code?: string;
          p_currency_symbol?: string;
          p_shared_expense_policy?: string;
        };
        Returns: Database['public']['Tables']['houses']['Row'];
      };
      join_house_by_invite_code: {
        Args: {
          p_invite_code: string;
        };
        Returns: Database['public']['Tables']['houses']['Row'];
      };
      ensure_current_monthly_period: {
        Args: {
          p_house_id: string;
        };
        Returns: Database['public']['Tables']['monthly_periods']['Row'];
      };
      create_monthly_period: {
        Args: {
          p_house_id: string;
          p_year: number;
          p_month: number;
          p_notes?: string | null;
        };
        Returns: Database['public']['Tables']['monthly_periods']['Row'];
      };
      close_monthly_period: {
        Args: {
          p_period_id: string;
          p_settlements?: Json;
          p_notes?: string | null;
        };
        Returns: Database['public']['Tables']['monthly_periods']['Row'];
      };
      reopen_monthly_period: {
        Args: {
          p_period_id: string;
          p_reason: string;
        };
        Returns: Database['public']['Tables']['monthly_periods']['Row'];
      };
      approve_or_reject_expense: {
        Args: {
          p_expense_id: string;
          p_status: 'approved' | 'rejected';
          p_reason?: string | null;
        };
        Returns: Database['public']['Tables']['expenses']['Row'];
      };
      approve_or_reject_collection: {
        Args: {
          p_collection_id: string;
          p_status: 'approved' | 'rejected';
          p_reason?: string | null;
        };
        Returns: Database['public']['Tables']['collections']['Row'];
      };
      assign_member_account: {
        Args: {
          p_member_id: string;
          p_email: string;
        };
        Returns: Database['public']['Tables']['house_members']['Row'];
      };
      remove_house_member: {
        Args: {
          p_member_id: string;
        };
        Returns: Json;
      };
      regenerate_invite_code: {
        Args: {
          p_house_id: string;
        };
        Returns: string;
      };
      toggle_settlement_paid: {
        Args: {
          p_period_id: string;
          p_member_id: string;
          p_is_settled: boolean;
          p_snapshot?: Json;
        };
        Returns: Database['public']['Tables']['settlement_records']['Row'];
      };
      set_member_role: {
        Args: {
          p_member_id: string;
          p_new_role: MemberRole;
        };
        Returns: Database['public']['Tables']['house_members']['Row'];
      };
      transfer_house_admin: {
        Args: {
          p_target_member_id: string;
        };
        Returns: Database['public']['Tables']['house_members']['Row'];
      };
      get_house_invite_code: {
        Args: {
          p_house_id: string;
        };
        Returns: string;
      };
      is_platform_admin: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      is_platform_owner: {
        Args: Record<string, never>;
        Returns: boolean;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
