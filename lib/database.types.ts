/**
 * Minimal typed database definitions for the Malimo schema.
 * Keep in sync with supabase/migrations. Regenerate with the Supabase CLI
 * (`supabase gen types typescript --project-id <ref>`) after connecting a project.
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string | null;
          last_activity_at: string;
          lifecycle_state: 'active' | 'warning_sent' | 'deletion_pending' | 'deletion_cancelled';
          warning_sent_at: string | null;
          scheduled_deletion_at: string | null;
          suspended_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          display_name?: string | null;
          last_activity_at?: string;
          lifecycle_state?: string;
          warning_sent_at?: string | null;
          scheduled_deletion_at?: string | null;
          suspended_at?: string | null;
        };
        Update: {
          display_name?: string | null;
          last_activity_at?: string;
          lifecycle_state?: string;
          warning_sent_at?: string | null;
          scheduled_deletion_at?: string | null;
          suspended_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      admin_users: {
        Row: { user_id: string; created_at: string };
        Insert: { user_id: string; created_at?: string };
        Update: never;
        Relationships: [];
      };
      entries: {
        Row: {
          id: string;
          user_id: string;
          entry_date: string;
          shop_rent: number;
          home_rent: number;
          gas: number;
          water: number;
          electricity: number;
          external_amount: number;
          version: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          entry_date: string;
          shop_rent?: number;
          home_rent?: number;
          gas?: number;
          water?: number;
          electricity?: number;
          external_amount?: number;
        };
        Update: {
          shop_rent?: number;
          home_rent?: number;
          gas?: number;
          water?: number;
          electricity?: number;
          external_amount?: number;
          version?: number;
        };
        Relationships: [];
      };
      entry_installments: {
        Row: { entry_id: string; position: number; amount: number };
        Insert: { entry_id: string; position: number; amount: number };
        Update: never;
        Relationships: [];
      };
      entry_home_expenses: {
        Row: { entry_id: string; position: number; amount: number };
        Insert: { entry_id: string; position: number; amount: number };
        Update: never;
        Relationships: [];
      };
      shop_expense_items: {
        Row: { entry_id: string; position: number; name: string; unit_price: number; quantity: number; amount: number };
        Insert: { entry_id: string; position: number; name?: string; unit_price?: number; quantity?: number; amount?: number };
        Update: never;
        Relationships: [];
      };
      profit_items: {
        Row: { id: string; entry_id: string; position: number; customer_family: string; included: boolean };
        Insert: { entry_id: string; position: number; customer_family?: string; included?: boolean };
        Update: { entry_id?: string; position?: number; customer_family?: string; included?: boolean };
        Relationships: [];
      };
      profit_products: {
        Row: { id: string; profit_item_id: string; position: number; name: string; quantity: number; unit_price: number };
        Insert: { profit_item_id: string; position: number; name?: string; quantity?: number; unit_price?: number };
        Update: never;
        Relationships: [];
      };
      account_events: {
        Row: {
          id: string;
          user_id: string;
          event_type: string;
          channel: 'sms' | 'email' | null;
          status: 'ok' | 'failed' | 'skipped';
          detail: string | null;
          created_at: string;
        };
        Insert: {
          user_id: string;
          event_type: string;
          channel?: 'sms' | 'email' | null;
          status: 'ok' | 'failed' | 'skipped';
          detail?: string | null;
        };
        Update: never;
        Relationships: [];
      };
      admin_audit_logs: {
        Row: {
          id: string;
          actor_id: string;
          action: string;
          target_user_id: string | null;
          detail: Json;
          created_at: string;
        };
        Insert: {
          actor_id: string;
          action: string;
          target_user_id?: string | null;
          detail?: Json;
        };
        Update: never;
        Relationships: [];
      };
      sms_delivery_logs: {
        Row: {
          id: string;
          purpose: 'otp' | 'inactivity_warning';
          phone_masked: string;
          status: 'sent' | 'failed';
          provider_status: number | null;
          created_at: string;
        };
        Insert: {
          purpose: 'otp' | 'inactivity_warning';
          phone_masked: string;
          status: 'sent' | 'failed';
          provider_status?: number | null;
        };
        Update: never;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      save_entry: {
        Args: { p_date: string; p_payload: Json; p_expected_version?: number | null };
        Returns: Json;
      };
      delete_entry: {
        Args: { p_entry_date: string; p_expected_version?: number | null };
        Returns: Json;
      };
      migrate_guest_entries: {
        Args: { p_entries: Json; p_mode?: string };
        Returns: Json;
      };
      touch_activity: {
        Args: Record<string, never>;
        Returns: undefined;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
