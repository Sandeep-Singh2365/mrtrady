export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      activity_log: {
        Row: {
          created_at: string
          id: string
          job_id: string | null
          message: string
          org_id: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          job_id?: string | null
          message: string
          org_id?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          job_id?: string | null
          message?: string
          org_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "activity_log_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_log_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_log_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_usage: {
        Row: {
          capability: string
          created_at: string
          duration_ms: number
          error_code: string | null
          id: string
          input_tokens: number | null
          model: string | null
          ok: boolean
          org_id: string
          output_tokens: number | null
          provider: string
          user_id: string
        }
        Insert: {
          capability: string
          created_at?: string
          duration_ms: number
          error_code?: string | null
          id?: string
          input_tokens?: number | null
          model?: string | null
          ok: boolean
          org_id?: string
          output_tokens?: number | null
          provider: string
          user_id?: string
        }
        Update: {
          capability?: string
          created_at?: string
          duration_ms?: number
          error_code?: string | null
          id?: string
          input_tokens?: number | null
          model?: string | null
          ok?: boolean
          org_id?: string
          output_tokens?: number | null
          provider?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_usage_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      announcements: {
        Row: {
          active: boolean
          body: string
          created_at: string
          id: string
          title: string
        }
        Insert: {
          active?: boolean
          body: string
          created_at?: string
          id?: string
          title: string
        }
        Update: {
          active?: boolean
          body?: string
          created_at?: string
          id?: string
          title?: string
        }
        Relationships: []
      }
      attachments: {
        Row: {
          client_id: string | null
          created_at: string
          id: string
          job_id: string | null
          name: string
          org_id: string
          path: string
          uploaded_by: string | null
        }
        Insert: {
          client_id?: string | null
          created_at?: string
          id?: string
          job_id?: string | null
          name: string
          org_id?: string
          path: string
          uploaded_by?: string | null
        }
        Update: {
          client_id?: string | null
          created_at?: string
          id?: string
          job_id?: string | null
          name?: string
          org_id?: string
          path?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "attachments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attachments_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attachments_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          changes: Json | null
          created_at: string
          entity: string | null
          entity_id: string | null
          id: string
          org_id: string
          user_id: string | null
        }
        Insert: {
          action: string
          changes?: Json | null
          created_at?: string
          entity?: string | null
          entity_id?: string | null
          id?: string
          org_id?: string
          user_id?: string | null
        }
        Update: {
          action?: string
          changes?: Json | null
          created_at?: string
          entity?: string | null
          entity_id?: string | null
          id?: string
          org_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      bills: {
        Row: {
          amount: number
          bill_no: string | null
          created_at: string
          due_date: string | null
          id: string
          issue_date: string
          job_id: string | null
          notes: string | null
          org_id: string
          paid_at: string | null
          supplier_id: string | null
          tax: number
        }
        Insert: {
          amount?: number
          bill_no?: string | null
          created_at?: string
          due_date?: string | null
          id?: string
          issue_date?: string
          job_id?: string | null
          notes?: string | null
          org_id?: string
          paid_at?: string | null
          supplier_id?: string | null
          tax?: number
        }
        Update: {
          amount?: number
          bill_no?: string | null
          created_at?: string
          due_date?: string | null
          id?: string
          issue_date?: string
          job_id?: string | null
          notes?: string | null
          org_id?: string
          paid_at?: string | null
          supplier_id?: string | null
          tax?: number
        }
        Relationships: [
          {
            foreignKeyName: "bills_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bills_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bills_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      business_settings: {
        Row: {
          abn: string | null
          account_no: string | null
          address: string | null
          bank_account_name: string | null
          bank_name: string | null
          billing_increment_min: number
          booking_capacity: number
          booking_deposit_pct: number
          booking_enabled: boolean
          booking_questions: Json
          booking_windows: Json
          bpay_biller: string | null
          brand_color: string | null
          bsb: string | null
          country: string
          dashboard_tiles: string[]
          default_deposit_pct: number
          doc_footer: string | null
          doc_show: Json
          email: string | null
          followup_days: number[]
          gst_registered: boolean
          id: number
          invoice_prefix: string
          job_prefix: string | null
          legal_name: string | null
          letterhead: string | null
          logo_url: string | null
          menu_hidden: Json
          name: string
          org_id: string
          payid: string | null
          payment_details: string | null
          payment_terms_days: number
          phone: string | null
          quote_prefix: string
          remind_booking: boolean
          remind_overdue: boolean
          remind_quote: boolean
          require_mfa_office: boolean
          review_url: string | null
          show_payment_slip: boolean
          tax_rate: number
          terms: string | null
          website: string | null
          working_hours: Json
        }
        Insert: {
          abn?: string | null
          account_no?: string | null
          address?: string | null
          bank_account_name?: string | null
          bank_name?: string | null
          billing_increment_min?: number
          booking_capacity?: number
          booking_deposit_pct?: number
          booking_enabled?: boolean
          booking_questions?: Json
          booking_windows?: Json
          bpay_biller?: string | null
          brand_color?: string | null
          bsb?: string | null
          country?: string
          dashboard_tiles?: string[]
          default_deposit_pct?: number
          doc_footer?: string | null
          doc_show?: Json
          email?: string | null
          followup_days?: number[]
          gst_registered?: boolean
          id?: number
          invoice_prefix?: string
          job_prefix?: string | null
          legal_name?: string | null
          letterhead?: string | null
          logo_url?: string | null
          menu_hidden?: Json
          name?: string
          org_id?: string
          payid?: string | null
          payment_details?: string | null
          payment_terms_days?: number
          phone?: string | null
          quote_prefix?: string
          remind_booking?: boolean
          remind_overdue?: boolean
          remind_quote?: boolean
          require_mfa_office?: boolean
          review_url?: string | null
          show_payment_slip?: boolean
          tax_rate?: number
          terms?: string | null
          website?: string | null
          working_hours?: Json
        }
        Update: {
          abn?: string | null
          account_no?: string | null
          address?: string | null
          bank_account_name?: string | null
          bank_name?: string | null
          billing_increment_min?: number
          booking_capacity?: number
          booking_deposit_pct?: number
          booking_enabled?: boolean
          booking_questions?: Json
          booking_windows?: Json
          bpay_biller?: string | null
          brand_color?: string | null
          bsb?: string | null
          country?: string
          dashboard_tiles?: string[]
          default_deposit_pct?: number
          doc_footer?: string | null
          doc_show?: Json
          email?: string | null
          followup_days?: number[]
          gst_registered?: boolean
          id?: number
          invoice_prefix?: string
          job_prefix?: string | null
          legal_name?: string | null
          letterhead?: string | null
          logo_url?: string | null
          menu_hidden?: Json
          name?: string
          org_id?: string
          payid?: string | null
          payment_details?: string | null
          payment_terms_days?: number
          phone?: string | null
          quote_prefix?: string
          remind_booking?: boolean
          remind_overdue?: boolean
          remind_quote?: boolean
          require_mfa_office?: boolean
          review_url?: string | null
          show_payment_slip?: boolean
          tax_rate?: number
          terms?: string | null
          website?: string | null
          working_hours?: Json
        }
        Relationships: [
          {
            foreignKeyName: "business_settings_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      call_logs: {
        Row: {
          client_id: string | null
          created_at: string
          direction: string
          duration_s: number | null
          id: string
          job_id: string | null
          notes: string | null
          org_id: string
          phone: string | null
          provider_sid: string | null
          recording_url: string | null
          user_id: string | null
        }
        Insert: {
          client_id?: string | null
          created_at?: string
          direction?: string
          duration_s?: number | null
          id?: string
          job_id?: string | null
          notes?: string | null
          org_id?: string
          phone?: string | null
          provider_sid?: string | null
          recording_url?: string | null
          user_id?: string | null
        }
        Update: {
          client_id?: string | null
          created_at?: string
          direction?: string
          duration_s?: number | null
          id?: string
          job_id?: string | null
          notes?: string | null
          org_id?: string
          phone?: string | null
          provider_sid?: string | null
          recording_url?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "call_logs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      campaigns: {
        Row: {
          audience: string
          body: string
          channel: string
          created_at: string
          id: string
          last_run: string | null
          months_since: number | null
          name: string
          org_id: string
          sent_count: number
          status: string
          subject: string | null
          tag: string | null
        }
        Insert: {
          audience?: string
          body: string
          channel?: string
          created_at?: string
          id?: string
          last_run?: string | null
          months_since?: number | null
          name: string
          org_id?: string
          sent_count?: number
          status?: string
          subject?: string | null
          tag?: string | null
        }
        Update: {
          audience?: string
          body?: string
          channel?: string
          created_at?: string
          id?: string
          last_run?: string | null
          months_since?: number | null
          name?: string
          org_id?: string
          sent_count?: number
          status?: string
          subject?: string | null
          tag?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campaigns_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      catalog_packages: {
        Row: {
          category: string | null
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          name: string
          org_id: string
          price: number
          tier: string | null
        }
        Insert: {
          category?: string | null
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          name: string
          org_id?: string
          price?: number
          tier?: string | null
        }
        Update: {
          category?: string | null
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          name?: string
          org_id?: string
          price?: number
          tier?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "catalog_packages_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      certificates: {
        Row: {
          cert_no: string | null
          created_at: string
          created_by: string | null
          data: Json
          id: string
          issued_on: string
          job_id: string | null
          kind: string
          licence_no: string | null
          org_id: string
          practitioner: string | null
          signature_path: string | null
        }
        Insert: {
          cert_no?: string | null
          created_at?: string
          created_by?: string | null
          data?: Json
          id?: string
          issued_on?: string
          job_id?: string | null
          kind: string
          licence_no?: string | null
          org_id?: string
          practitioner?: string | null
          signature_path?: string | null
        }
        Update: {
          cert_no?: string | null
          created_at?: string
          created_by?: string | null
          data?: Json
          id?: string
          issued_on?: string
          job_id?: string | null
          kind?: string
          licence_no?: string | null
          org_id?: string
          practitioner?: string | null
          signature_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "certificates_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      chemical_applications: {
        Row: {
          active_ingredient: string | null
          amount_used: string | null
          apvma_no: string | null
          area: string | null
          batch_no: string | null
          created_at: string
          created_by: string | null
          dilution: string | null
          id: string
          job_id: string
          method: string | null
          org_id: string
          product: string
          rate: string | null
          target_pest: string | null
        }
        Insert: {
          active_ingredient?: string | null
          amount_used?: string | null
          apvma_no?: string | null
          area?: string | null
          batch_no?: string | null
          created_at?: string
          created_by?: string | null
          dilution?: string | null
          id?: string
          job_id: string
          method?: string | null
          org_id?: string
          product: string
          rate?: string | null
          target_pest?: string | null
        }
        Update: {
          active_ingredient?: string | null
          amount_used?: string | null
          apvma_no?: string | null
          area?: string | null
          batch_no?: string | null
          created_at?: string
          created_by?: string | null
          dilution?: string | null
          id?: string
          job_id?: string
          method?: string | null
          org_id?: string
          product?: string
          rate?: string | null
          target_pest?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chemical_applications_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chemical_applications_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      client_assets: {
        Row: {
          barcode: string | null
          client_id: string
          created_at: string
          custom_values: Json
          id: string
          installed_on: string | null
          make: string | null
          model: string | null
          name: string
          notes: string | null
          org_id: string
          serial: string | null
          service_due: string | null
          site_id: string | null
        }
        Insert: {
          barcode?: string | null
          client_id: string
          created_at?: string
          custom_values?: Json
          id?: string
          installed_on?: string | null
          make?: string | null
          model?: string | null
          name: string
          notes?: string | null
          org_id?: string
          serial?: string | null
          service_due?: string | null
          site_id?: string | null
        }
        Update: {
          barcode?: string | null
          client_id?: string
          created_at?: string
          custom_values?: Json
          id?: string
          installed_on?: string | null
          make?: string | null
          model?: string | null
          name?: string
          notes?: string | null
          org_id?: string
          serial?: string | null
          service_due?: string | null
          site_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_assets_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_assets_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_assets_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "client_sites"
            referencedColumns: ["id"]
          },
        ]
      }
      client_contacts: {
        Row: {
          client_id: string
          created_at: string
          email: string | null
          id: string
          name: string
          org_id: string
          phone: string | null
          role: string | null
        }
        Insert: {
          client_id: string
          created_at?: string
          email?: string | null
          id?: string
          name: string
          org_id?: string
          phone?: string | null
          role?: string | null
        }
        Update: {
          client_id?: string
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          org_id?: string
          phone?: string | null
          role?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_contacts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_contacts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      client_hub_tokens: {
        Row: {
          client_id: string
          created_at: string
          expires_at: string
          id: string
          org_id: string
          token_hash: string
          used_at: string | null
        }
        Insert: {
          client_id: string
          created_at?: string
          expires_at: string
          id?: string
          org_id?: string
          token_hash: string
          used_at?: string | null
        }
        Update: {
          client_id?: string
          created_at?: string
          expires_at?: string
          id?: string
          org_id?: string
          token_hash?: string
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_hub_tokens_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      client_sites: {
        Row: {
          access_notes: string | null
          address: string
          client_id: string
          created_at: string
          custom_values: Json
          id: string
          label: string
          lat: number | null
          lng: number | null
          org_id: string
        }
        Insert: {
          access_notes?: string | null
          address: string
          client_id: string
          created_at?: string
          custom_values?: Json
          id?: string
          label?: string
          lat?: number | null
          lng?: number | null
          org_id?: string
        }
        Update: {
          access_notes?: string | null
          address?: string
          client_id?: string
          created_at?: string
          custom_values?: Json
          id?: string
          label?: string
          lat?: number | null
          lng?: number | null
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_sites_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_sites_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          archived: boolean
          billing_address: string | null
          billing_client_id: string | null
          contact_name: string | null
          created_at: string
          custom_values: Json
          email: string | null
          id: string
          lead_source: string | null
          marketing_opt_out: boolean
          name: string
          notes: string | null
          org_id: string
          phone: string | null
          phone_digits: string | null
          portal_token: string
          preferred_contact: string | null
          private_notes: string | null
          tags: string[]
        }
        Insert: {
          archived?: boolean
          billing_address?: string | null
          billing_client_id?: string | null
          contact_name?: string | null
          created_at?: string
          custom_values?: Json
          email?: string | null
          id?: string
          lead_source?: string | null
          marketing_opt_out?: boolean
          name: string
          notes?: string | null
          org_id?: string
          phone?: string | null
          phone_digits?: string | null
          portal_token?: string
          preferred_contact?: string | null
          private_notes?: string | null
          tags?: string[]
        }
        Update: {
          archived?: boolean
          billing_address?: string | null
          billing_client_id?: string | null
          contact_name?: string | null
          created_at?: string
          custom_values?: Json
          email?: string | null
          id?: string
          lead_source?: string | null
          marketing_opt_out?: boolean
          name?: string
          notes?: string | null
          org_id?: string
          phone?: string | null
          phone_digits?: string | null
          portal_token?: string
          preferred_contact?: string | null
          private_notes?: string | null
          tags?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "clients_billing_client_id_fkey"
            columns: ["billing_client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      contracts: {
        Row: {
          body: string
          client_id: string | null
          created_at: string
          id: string
          job_id: string | null
          org_id: string
          signature: string | null
          signed_at: string | null
          signer_name: string | null
          status: string
          title: string
          token: string
        }
        Insert: {
          body?: string
          client_id?: string | null
          created_at?: string
          id?: string
          job_id?: string | null
          org_id?: string
          signature?: string | null
          signed_at?: string | null
          signer_name?: string | null
          status?: string
          title: string
          token?: string
        }
        Update: {
          body?: string
          client_id?: string | null
          created_at?: string
          id?: string
          job_id?: string | null
          org_id?: string
          signature?: string | null
          signed_at?: string | null
          signer_name?: string | null
          status?: string
          title?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "contracts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      coupons: {
        Row: {
          active: boolean
          code: string
          created_at: string
          months: number
          percent_off: number
        }
        Insert: {
          active?: boolean
          code: string
          created_at?: string
          months?: number
          percent_off: number
        }
        Update: {
          active?: boolean
          code?: string
          created_at?: string
          months?: number
          percent_off?: number
        }
        Relationships: []
      }
      credit_notes: {
        Row: {
          amount: number
          created_at: string
          id: string
          invoice_id: string
          issued_at: string
          org_id: string
          reason: string | null
        }
        Insert: {
          amount: number
          created_at?: string
          id?: string
          invoice_id: string
          issued_at?: string
          org_id?: string
          reason?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          invoice_id?: string
          issued_at?: string
          org_id?: string
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "credit_notes_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_notes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_field_defs: {
        Row: {
          created_at: string
          entity: string
          field_type: string
          id: string
          key: string
          label: string
          options: string[]
          org_id: string
          required: boolean
          show_on_pdf: boolean
          sort: number
        }
        Insert: {
          created_at?: string
          entity: string
          field_type?: string
          id?: string
          key: string
          label: string
          options?: string[]
          org_id?: string
          required?: boolean
          show_on_pdf?: boolean
          sort?: number
        }
        Update: {
          created_at?: string
          entity?: string
          field_type?: string
          id?: string
          key?: string
          label?: string
          options?: string[]
          org_id?: string
          required?: boolean
          show_on_pdf?: boolean
          sort?: number
        }
        Relationships: [
          {
            foreignKeyName: "custom_field_defs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_roles: {
        Row: {
          base_role: string
          created_at: string
          description: string | null
          id: string
          name: string
          org_id: string
        }
        Insert: {
          base_role?: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
          org_id?: string
        }
        Update: {
          base_role?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "custom_roles_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      divisions: {
        Row: {
          abn: string | null
          active: boolean
          brand_color: string | null
          created_at: string
          email: string | null
          id: string
          invoice_prefix: string | null
          logo_url: string | null
          name: string
          org_id: string
          payment_details: string | null
          phone: string | null
          quote_prefix: string | null
        }
        Insert: {
          abn?: string | null
          active?: boolean
          brand_color?: string | null
          created_at?: string
          email?: string | null
          id?: string
          invoice_prefix?: string | null
          logo_url?: string | null
          name: string
          org_id?: string
          payment_details?: string | null
          phone?: string | null
          quote_prefix?: string | null
        }
        Update: {
          abn?: string | null
          active?: boolean
          brand_color?: string | null
          created_at?: string
          email?: string | null
          id?: string
          invoice_prefix?: string | null
          logo_url?: string | null
          name?: string
          org_id?: string
          payment_details?: string | null
          phone?: string | null
          quote_prefix?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "divisions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      doc_templates: {
        Row: {
          body: string
          created_at: string
          id: string
          is_default: boolean
          kind: string
          name: string
          org_id: string
        }
        Insert: {
          body?: string
          created_at?: string
          id?: string
          is_default?: boolean
          kind: string
          name: string
          org_id?: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          is_default?: boolean
          kind?: string
          name?: string
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "doc_templates_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          amount: number
          category: string
          created_at: string
          description: string
          id: string
          job_id: string | null
          org_id: string
          spent_on: string
          tax: number
        }
        Insert: {
          amount?: number
          category?: string
          created_at?: string
          description: string
          id?: string
          job_id?: string | null
          org_id?: string
          spent_on?: string
          tax?: number
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          description?: string
          id?: string
          job_id?: string | null
          org_id?: string
          spent_on?: string
          tax?: number
        }
        Relationships: [
          {
            foreignKeyName: "expenses_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      features: {
        Row: {
          description: string | null
          key: string
          name: string
          routes: string[]
          sort: number
        }
        Insert: {
          description?: string | null
          key: string
          name: string
          routes?: string[]
          sort?: number
        }
        Update: {
          description?: string | null
          key?: string
          name?: string
          routes?: string[]
          sort?: number
        }
        Relationships: []
      }
      feedback: {
        Row: {
          comment: string | null
          created_at: string
          id: string
          job_id: string
          org_id: string
          rating: number
        }
        Insert: {
          comment?: string | null
          created_at?: string
          id?: string
          job_id: string
          org_id?: string
          rating: number
        }
        Update: {
          comment?: string | null
          created_at?: string
          id?: string
          job_id?: string
          org_id?: string
          rating?: number
        }
        Relationships: [
          {
            foreignKeyName: "feedback_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: true
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feedback_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      form_fields: {
        Row: {
          form_id: string
          id: string
          kind: string
          label: string
          options: string[] | null
          org_id: string
          rules: Json
          sort: number
        }
        Insert: {
          form_id: string
          id?: string
          kind?: string
          label: string
          options?: string[] | null
          org_id?: string
          rules?: Json
          sort?: number
        }
        Update: {
          form_id?: string
          id?: string
          kind?: string
          label?: string
          options?: string[] | null
          org_id?: string
          rules?: Json
          sort?: number
        }
        Relationships: [
          {
            foreignKeyName: "form_fields_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "form_fields_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      form_submissions: {
        Row: {
          answers: Json
          created_at: string
          created_by: string | null
          id: string
          job_id: string | null
          org_id: string
          pdf_path: string | null
          template_id: string | null
          title: string
        }
        Insert: {
          answers?: Json
          created_at?: string
          created_by?: string | null
          id?: string
          job_id?: string | null
          org_id?: string
          pdf_path?: string | null
          template_id?: string | null
          title: string
        }
        Update: {
          answers?: Json
          created_at?: string
          created_by?: string | null
          id?: string
          job_id?: string | null
          org_id?: string
          pdf_path?: string | null
          template_id?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "form_submissions_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "form_submissions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "form_submissions_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "form_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      form_templates: {
        Row: {
          created_at: string
          id: string
          kind: string
          layout: Json
          name: string
          org_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          kind?: string
          layout?: Json
          name: string
          org_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          layout?: Json
          name?: string
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "form_templates_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      forms: {
        Row: {
          created_at: string
          id: string
          name: string
          org_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          org_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "forms_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      help_articles: {
        Row: {
          body: string
          category: string
          id: string
          page: string | null
          roles: string[]
          slug: string
          sort: number
          steps: Json
          title: string
          updated_at: string
        }
        Insert: {
          body?: string
          category?: string
          id?: string
          page?: string | null
          roles?: string[]
          slug: string
          sort?: number
          steps?: Json
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          category?: string
          id?: string
          page?: string | null
          roles?: string[]
          slug?: string
          sort?: number
          steps?: Json
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      help_feedback: {
        Row: {
          article_id: string
          created_at: string
          helpful: boolean
          id: string
          user_id: string
        }
        Insert: {
          article_id: string
          created_at?: string
          helpful: boolean
          id?: string
          user_id?: string
        }
        Update: {
          article_id?: string
          created_at?: string
          helpful?: boolean
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "help_feedback_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "help_articles"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_connections: {
        Row: {
          auto_sync: boolean
          created_at: string
          expires_at: string | null
          id: string
          last_error: string | null
          last_sync_at: string | null
          org_id: string
          provider: string
          settings: Json
          status: string
          tenant_name: string | null
          tenant_ref: string | null
          token_enc: string | null
        }
        Insert: {
          auto_sync?: boolean
          created_at?: string
          expires_at?: string | null
          id?: string
          last_error?: string | null
          last_sync_at?: string | null
          org_id?: string
          provider: string
          settings?: Json
          status?: string
          tenant_name?: string | null
          tenant_ref?: string | null
          token_enc?: string | null
        }
        Update: {
          auto_sync?: boolean
          created_at?: string
          expires_at?: string | null
          id?: string
          last_error?: string | null
          last_sync_at?: string | null
          org_id?: string
          provider?: string
          settings?: Json
          status?: string
          tenant_name?: string | null
          tenant_ref?: string | null
          token_enc?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "integration_connections_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      invitations: {
        Row: {
          accepted_at: string | null
          created_at: string
          custom_role_id: string | null
          email: string
          expires_at: string
          id: string
          invited_by: string | null
          org_id: string
          role: string
          token: string
        }
        Insert: {
          accepted_at?: string | null
          created_at?: string
          custom_role_id?: string | null
          email: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          org_id: string
          role?: string
          token?: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          custom_role_id?: string | null
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          org_id?: string
          role?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "invitations_custom_role_id_fkey"
            columns: ["custom_role_id"]
            isOneToOne: false
            referencedRelation: "custom_roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_lines: {
        Row: {
          description: string
          id: string
          invoice_id: string
          item_id: string | null
          org_id: string
          qty: number
          sort: number
          unit_price: number
        }
        Insert: {
          description: string
          id?: string
          invoice_id: string
          item_id?: string | null
          org_id?: string
          qty?: number
          sort?: number
          unit_price?: number
        }
        Update: {
          description?: string
          id?: string
          invoice_id?: string
          item_id?: string | null
          org_id?: string
          qty?: number
          sort?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "invoice_lines_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_lines_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_lines_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          archived: boolean
          client_id: string | null
          created_at: string
          custom_values: Json
          discount: number
          division_id: string | null
          due_date: string | null
          for_client_id: string | null
          id: string
          invoice_no: number
          issue_date: string
          job_id: string | null
          notes: string | null
          org_id: string
          paid_at: string | null
          quote_id: string | null
          status: Database["public"]["Enums"]["invoice_status"]
          tags: string[]
          tax_rate: number
        }
        Insert: {
          archived?: boolean
          client_id?: string | null
          created_at?: string
          custom_values?: Json
          discount?: number
          division_id?: string | null
          due_date?: string | null
          for_client_id?: string | null
          id?: string
          invoice_no?: never
          issue_date?: string
          job_id?: string | null
          notes?: string | null
          org_id?: string
          paid_at?: string | null
          quote_id?: string | null
          status?: Database["public"]["Enums"]["invoice_status"]
          tags?: string[]
          tax_rate?: number
        }
        Update: {
          archived?: boolean
          client_id?: string | null
          created_at?: string
          custom_values?: Json
          discount?: number
          division_id?: string | null
          due_date?: string | null
          for_client_id?: string | null
          id?: string
          invoice_no?: never
          issue_date?: string
          job_id?: string | null
          notes?: string | null
          org_id?: string
          paid_at?: string | null
          quote_id?: string | null
          status?: Database["public"]["Enums"]["invoice_status"]
          tags?: string[]
          tax_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "invoices_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_division_id_fkey"
            columns: ["division_id"]
            isOneToOne: false
            referencedRelation: "divisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      items: {
        Row: {
          active: boolean
          bookable: boolean
          category: string | null
          cost_price: number
          created_at: string
          custom_values: Json
          description: string | null
          duration_minutes: number | null
          id: string
          is_favourite: boolean
          kind: string
          markup_pct: number | null
          name: string
          org_id: string
          reorder_level: number
          sku: string | null
          stock_qty: number
          supplier: string | null
          track_stock: boolean
          unit_price: number
        }
        Insert: {
          active?: boolean
          bookable?: boolean
          category?: string | null
          cost_price?: number
          created_at?: string
          custom_values?: Json
          description?: string | null
          duration_minutes?: number | null
          id?: string
          is_favourite?: boolean
          kind?: string
          markup_pct?: number | null
          name: string
          org_id?: string
          reorder_level?: number
          sku?: string | null
          stock_qty?: number
          supplier?: string | null
          track_stock?: boolean
          unit_price?: number
        }
        Update: {
          active?: boolean
          bookable?: boolean
          category?: string | null
          cost_price?: number
          created_at?: string
          custom_values?: Json
          description?: string | null
          duration_minutes?: number | null
          id?: string
          is_favourite?: boolean
          kind?: string
          markup_pct?: number | null
          name?: string
          org_id?: string
          reorder_level?: number
          sku?: string | null
          stock_qty?: number
          supplier?: string | null
          track_stock?: boolean
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      job_forms: {
        Row: {
          answers: Json
          completed_at: string | null
          created_at: string
          form_id: string
          id: string
          job_id: string
          org_id: string
          updated_at: string
        }
        Insert: {
          answers?: Json
          completed_at?: string | null
          created_at?: string
          form_id: string
          id?: string
          job_id: string
          org_id?: string
          updated_at?: string
        }
        Update: {
          answers?: Json
          completed_at?: string | null
          created_at?: string
          form_id?: string
          id?: string
          job_id?: string
          org_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_forms_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_forms_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_forms_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      job_materials: {
        Row: {
          added_by: string | null
          cost_price: number
          created_at: string
          description: string
          id: string
          invoiced: boolean
          item_id: string | null
          job_id: string
          org_id: string
          qty: number
          unit_price: number
          updated_at: string
        }
        Insert: {
          added_by?: string | null
          cost_price?: number
          created_at?: string
          description: string
          id?: string
          invoiced?: boolean
          item_id?: string | null
          job_id: string
          org_id?: string
          qty?: number
          unit_price?: number
          updated_at?: string
        }
        Update: {
          added_by?: string | null
          cost_price?: number
          created_at?: string
          description?: string
          id?: string
          invoiced?: boolean
          item_id?: string | null
          job_id?: string
          org_id?: string
          qty?: number
          unit_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_materials_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_materials_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_materials_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      job_notes: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          id: string
          job_id: string
          mentions: string[]
          org_id: string
          updated_at: string
          visibility: string
        }
        Insert: {
          author_id?: string | null
          body: string
          created_at?: string
          id?: string
          job_id: string
          mentions?: string[]
          org_id?: string
          updated_at?: string
          visibility?: string
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          id?: string
          job_id?: string
          mentions?: string[]
          org_id?: string
          updated_at?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_notes_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_notes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      job_photos: {
        Row: {
          created_at: string
          id: string
          job_id: string
          org_id: string
          path: string
          tag: string | null
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          job_id: string
          org_id?: string
          path: string
          tag?: string | null
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          job_id?: string
          org_id?: string
          path?: string
          tag?: string | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "job_photos_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_photos_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_photos_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      job_queues: {
        Row: {
          color: string
          created_at: string
          id: string
          name: string
          org_id: string
          sort: number
        }
        Insert: {
          color?: string
          created_at?: string
          id?: string
          name: string
          org_id?: string
          sort?: number
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          name?: string
          org_id?: string
          sort?: number
        }
        Relationships: [
          {
            foreignKeyName: "job_queues_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      job_templates: {
        Row: {
          badges: string[]
          created_at: string
          description: string | null
          id: string
          lines: Json
          name: string
          org_id: string
          title: string
        }
        Insert: {
          badges?: string[]
          created_at?: string
          description?: string | null
          id?: string
          lines?: Json
          name: string
          org_id?: string
          title: string
        }
        Update: {
          badges?: string[]
          created_at?: string
          description?: string | null
          id?: string
          lines?: Json
          name?: string
          org_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_templates_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      job_time_entries: {
        Row: {
          billed: boolean
          ended_at: string | null
          id: string
          job_id: string
          lat: number | null
          lng: number | null
          org_id: string
          started_at: string
          user_id: string
        }
        Insert: {
          billed?: boolean
          ended_at?: string | null
          id?: string
          job_id: string
          lat?: number | null
          lng?: number | null
          org_id?: string
          started_at?: string
          user_id?: string
        }
        Update: {
          billed?: boolean
          ended_at?: string | null
          id?: string
          job_id?: string
          lat?: number | null
          lng?: number | null
          org_id?: string
          started_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_time_entries_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_time_entries_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_time_entries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      jobs: {
        Row: {
          archived: boolean
          assigned_to: string | null
          badges: string[]
          callback_of: string | null
          category: string | null
          client_id: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          custom_values: Json
          customer_notes: string | null
          deposit_amount: number
          deposit_method: string | null
          description: string | null
          discount_type: string
          discount_value: number
          division_id: string | null
          eta_minutes: number | null
          feedback_token: string
          id: string
          job_no: number
          lead_source: string | null
          on_my_way_at: string | null
          org_id: string
          project_id: string | null
          queue_id: string | null
          recurring_rule_id: string | null
          route_order: number | null
          scheduled_end: string | null
          scheduled_start: string | null
          service_plan_id: string | null
          signature_url: string | null
          signed_by: string | null
          site_id: string | null
          stage_id: string | null
          status: Database["public"]["Enums"]["job_status"]
          tags: string[]
          title: string
          track_token: string
          warranty_until: string | null
        }
        Insert: {
          archived?: boolean
          assigned_to?: string | null
          badges?: string[]
          callback_of?: string | null
          category?: string | null
          client_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          custom_values?: Json
          customer_notes?: string | null
          deposit_amount?: number
          deposit_method?: string | null
          description?: string | null
          discount_type?: string
          discount_value?: number
          division_id?: string | null
          eta_minutes?: number | null
          feedback_token?: string
          id?: string
          job_no?: never
          lead_source?: string | null
          on_my_way_at?: string | null
          org_id?: string
          project_id?: string | null
          queue_id?: string | null
          recurring_rule_id?: string | null
          route_order?: number | null
          scheduled_end?: string | null
          scheduled_start?: string | null
          service_plan_id?: string | null
          signature_url?: string | null
          signed_by?: string | null
          site_id?: string | null
          stage_id?: string | null
          status?: Database["public"]["Enums"]["job_status"]
          tags?: string[]
          title: string
          track_token?: string
          warranty_until?: string | null
        }
        Update: {
          archived?: boolean
          assigned_to?: string | null
          badges?: string[]
          callback_of?: string | null
          category?: string | null
          client_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          custom_values?: Json
          customer_notes?: string | null
          deposit_amount?: number
          deposit_method?: string | null
          description?: string | null
          discount_type?: string
          discount_value?: number
          division_id?: string | null
          eta_minutes?: number | null
          feedback_token?: string
          id?: string
          job_no?: never
          lead_source?: string | null
          on_my_way_at?: string | null
          org_id?: string
          project_id?: string | null
          queue_id?: string | null
          recurring_rule_id?: string | null
          route_order?: number | null
          scheduled_end?: string | null
          scheduled_start?: string | null
          service_plan_id?: string | null
          signature_url?: string | null
          signed_by?: string | null
          site_id?: string | null
          stage_id?: string | null
          status?: Database["public"]["Enums"]["job_status"]
          tags?: string[]
          title?: string
          track_token?: string
          warranty_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "jobs_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jobs_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jobs_division_id_fkey"
            columns: ["division_id"]
            isOneToOne: false
            referencedRelation: "divisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jobs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jobs_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "client_sites"
            referencedColumns: ["id"]
          },
        ]
      }
      medical_cards: {
        Row: {
          allergies: string | null
          blood_group: string | null
          conditions: string | null
          doctor: string | null
          emergency_name: string | null
          emergency_phone: string | null
          id: string
          medications: string | null
          org_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          allergies?: string | null
          blood_group?: string | null
          conditions?: string | null
          doctor?: string | null
          emergency_name?: string | null
          emergency_phone?: string | null
          id?: string
          medications?: string | null
          org_id?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          allergies?: string | null
          blood_group?: string | null
          conditions?: string | null
          doctor?: string | null
          emergency_name?: string | null
          emergency_phone?: string | null
          id?: string
          medications?: string | null
          org_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "medical_cards_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      member_permission_overrides: {
        Row: {
          allowed: boolean
          id: string
          org_id: string
          perm: string
          user_id: string
        }
        Insert: {
          allowed: boolean
          id?: string
          org_id?: string
          perm: string
          user_id: string
        }
        Update: {
          allowed?: boolean
          id?: string
          org_id?: string
          perm?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_permission_overrides_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      memberships: {
        Row: {
          active: boolean
          client_id: string
          created_at: string
          discount_pct: number
          id: string
          interval: string
          last_billed: string | null
          name: string
          org_id: string
          price: number
          starts_on: string
          stripe_customer: string | null
          stripe_subscription: string | null
          visits_included: number
          visits_used: number
        }
        Insert: {
          active?: boolean
          client_id: string
          created_at?: string
          discount_pct?: number
          id?: string
          interval?: string
          last_billed?: string | null
          name: string
          org_id?: string
          price?: number
          starts_on?: string
          stripe_customer?: string | null
          stripe_subscription?: string | null
          visits_included?: number
          visits_used?: number
        }
        Update: {
          active?: boolean
          client_id?: string
          created_at?: string
          discount_pct?: number
          id?: string
          interval?: string
          last_billed?: string | null
          name?: string
          org_id?: string
          price?: number
          starts_on?: string
          stripe_customer?: string | null
          stripe_subscription?: string | null
          visits_included?: number
          visits_used?: number
        }
        Relationships: [
          {
            foreignKeyName: "memberships_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      message_log: {
        Row: {
          attempts: number
          body: string
          channel: string
          claimed_at: string | null
          client_id: string | null
          created_at: string
          dedupe_key: string | null
          error: string | null
          id: string
          invoice_id: string | null
          job_id: string | null
          org_id: string
          quote_id: string | null
          sent_at: string | null
          status: string
          subject: string | null
          template_key: string | null
          to_addr: string | null
        }
        Insert: {
          attempts?: number
          body: string
          channel?: string
          claimed_at?: string | null
          client_id?: string | null
          created_at?: string
          dedupe_key?: string | null
          error?: string | null
          id?: string
          invoice_id?: string | null
          job_id?: string | null
          org_id?: string
          quote_id?: string | null
          sent_at?: string | null
          status?: string
          subject?: string | null
          template_key?: string | null
          to_addr?: string | null
        }
        Update: {
          attempts?: number
          body?: string
          channel?: string
          claimed_at?: string | null
          client_id?: string | null
          created_at?: string
          dedupe_key?: string | null
          error?: string | null
          id?: string
          invoice_id?: string | null
          job_id?: string | null
          org_id?: string
          quote_id?: string | null
          sent_at?: string | null
          status?: string
          subject?: string | null
          template_key?: string | null
          to_addr?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "message_log_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_log_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_log_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_log_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_log_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      message_templates: {
        Row: {
          body: string
          channel: string
          id: string
          key: string
          name: string
          org_id: string
          subject: string | null
        }
        Insert: {
          body: string
          channel?: string
          id?: string
          key: string
          name: string
          org_id?: string
          subject?: string | null
        }
        Update: {
          body?: string
          channel?: string
          id?: string
          key?: string
          name?: string
          org_id?: string
          subject?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "message_templates_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          link: string | null
          org_id: string
          pushed_at: string | null
          read_at: string | null
          title: string
          user_id: string | null
        }
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          org_id?: string
          pushed_at?: string | null
          read_at?: string | null
          title: string
          user_id?: string | null
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          org_id?: string
          pushed_at?: string | null
          read_at?: string | null
          title?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notifications_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      oauth_state_used: {
        Row: {
          sig: string
          used_at: string
        }
        Insert: {
          sig: string
          used_at?: string
        }
        Update: {
          sig?: string
          used_at?: string
        }
        Relationships: []
      }
      org_feature_overrides: {
        Row: {
          enabled: boolean
          expires_at: string | null
          feature_key: string
          note: string | null
          org_id: string
        }
        Insert: {
          enabled: boolean
          expires_at?: string | null
          feature_key: string
          note?: string | null
          org_id: string
        }
        Update: {
          enabled?: boolean
          expires_at?: string | null
          feature_key?: string
          note?: string | null
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_feature_overrides_feature_key_fkey"
            columns: ["feature_key"]
            isOneToOne: false
            referencedRelation: "features"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "org_feature_overrides_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      org_lists: {
        Row: {
          active: boolean
          color: string | null
          created_at: string
          id: string
          kind: string
          label: string
          org_id: string
          sort: number
          value: string | null
        }
        Insert: {
          active?: boolean
          color?: string | null
          created_at?: string
          id?: string
          kind: string
          label: string
          org_id?: string
          sort?: number
          value?: string | null
        }
        Update: {
          active?: boolean
          color?: string | null
          created_at?: string
          id?: string
          kind?: string
          label?: string
          org_id?: string
          sort?: number
          value?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "org_lists_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_members: {
        Row: {
          active: boolean
          created_at: string
          custom_role_id: string | null
          id: string
          org_id: string
          role: string
          support: boolean
          user_id: string
          work_mode: string | null
        }
        Insert: {
          active?: boolean
          created_at?: string
          custom_role_id?: string | null
          id?: string
          org_id: string
          role?: string
          support?: boolean
          user_id: string
          work_mode?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          custom_role_id?: string | null
          id?: string
          org_id?: string
          role?: string
          support?: boolean
          user_id?: string
          work_mode?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "organization_members_custom_role_id_fkey"
            columns: ["custom_role_id"]
            isOneToOne: false
            referencedRelation: "custom_roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_members_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          abn: string | null
          comped: boolean
          country: string
          created_at: string
          created_by: string | null
          demo_expires_at: string | null
          id: string
          is_demo: boolean
          join_code: string
          name: string
          onboarded: boolean
          slug: string
          status: string
          support_access_until: string | null
          trade: string | null
        }
        Insert: {
          abn?: string | null
          comped?: boolean
          country?: string
          created_at?: string
          created_by?: string | null
          demo_expires_at?: string | null
          id?: string
          is_demo?: boolean
          join_code?: string
          name: string
          onboarded?: boolean
          slug: string
          status?: string
          support_access_until?: string | null
          trade?: string | null
        }
        Update: {
          abn?: string | null
          comped?: boolean
          country?: string
          created_at?: string
          created_by?: string | null
          demo_expires_at?: string | null
          id?: string
          is_demo?: boolean
          join_code?: string
          name?: string
          onboarded?: boolean
          slug?: string
          status?: string
          support_access_until?: string | null
          trade?: string | null
        }
        Relationships: []
      }
      payment_accounts: {
        Row: {
          account_ref: string | null
          created_at: string
          display_name: string | null
          id: string
          org_id: string
          provider: string
          settings: Json
          status: string
          token_enc: string | null
        }
        Insert: {
          account_ref?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          org_id?: string
          provider: string
          settings?: Json
          status?: string
          token_enc?: string | null
        }
        Update: {
          account_ref?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          org_id?: string
          provider?: string
          settings?: Json
          status?: string
          token_enc?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_accounts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          created_at: string
          id: string
          invoice_id: string
          method: string
          org_id: string
          paid_at: string
          reference: string | null
          stripe_session: string | null
          tip: number
        }
        Insert: {
          amount: number
          created_at?: string
          id?: string
          invoice_id: string
          method?: string
          org_id?: string
          paid_at?: string
          reference?: string | null
          stripe_session?: string | null
          tip?: number
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          invoice_id?: string
          method?: string
          org_id?: string
          paid_at?: string
          reference?: string | null
          stripe_session?: string | null
          tip?: number
        }
        Relationships: [
          {
            foreignKeyName: "payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_features: {
        Row: {
          feature_key: string
          plan_id: string
        }
        Insert: {
          feature_key: string
          plan_id: string
        }
        Update: {
          feature_key?: string
          plan_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "plan_features_feature_key_fkey"
            columns: ["feature_key"]
            isOneToOne: false
            referencedRelation: "features"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "plan_features_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      plans: {
        Row: {
          active: boolean
          description: string | null
          extra_business_price: number
          extra_seat_price: number
          features: Json
          grace_days: number
          id: string
          included_businesses: number
          included_seats: number
          is_default: boolean
          monthly_price: number
          multi_business_discount_pct: number
          name: string
          sms_included: number
          sort: number
          trial_days: number
          yearly_price: number
        }
        Insert: {
          active?: boolean
          description?: string | null
          extra_business_price?: number
          extra_seat_price?: number
          features?: Json
          grace_days?: number
          id: string
          included_businesses?: number
          included_seats: number
          is_default?: boolean
          monthly_price: number
          multi_business_discount_pct?: number
          name: string
          sms_included?: number
          sort?: number
          trial_days?: number
          yearly_price: number
        }
        Update: {
          active?: boolean
          description?: string | null
          extra_business_price?: number
          extra_seat_price?: number
          features?: Json
          grace_days?: number
          id?: string
          included_businesses?: number
          included_seats?: number
          is_default?: boolean
          monthly_price?: number
          multi_business_discount_pct?: number
          name?: string
          sms_included?: number
          sort?: number
          trial_days?: number
          yearly_price?: number
        }
        Relationships: []
      }
      platform_admins: {
        Row: {
          created_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_admins_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_settings: {
        Row: {
          abn: string | null
          acn: string | null
          address: string | null
          demo_login_enabled: boolean
          id: boolean
          legal_name: string | null
          phone: string | null
          support_email: string | null
          trading_name: string | null
          updated_at: string | null
        }
        Insert: {
          abn?: string | null
          acn?: string | null
          address?: string | null
          demo_login_enabled?: boolean
          id?: boolean
          legal_name?: string | null
          phone?: string | null
          support_email?: string | null
          trading_name?: string | null
          updated_at?: string | null
        }
        Update: {
          abn?: string | null
          acn?: string | null
          address?: string | null
          demo_login_enabled?: boolean
          id?: boolean
          legal_name?: string | null
          phone?: string | null
          support_email?: string | null
          trading_name?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      po_lines: {
        Row: {
          description: string
          id: string
          item_id: string | null
          org_id: string
          po_id: string
          qty: number
          received: boolean
          unit_cost: number
        }
        Insert: {
          description: string
          id?: string
          item_id?: string | null
          org_id?: string
          po_id: string
          qty?: number
          received?: boolean
          unit_cost?: number
        }
        Update: {
          description?: string
          id?: string
          item_id?: string | null
          org_id?: string
          po_id?: string
          qty?: number
          received?: boolean
          unit_cost?: number
        }
        Relationships: [
          {
            foreignKeyName: "po_lines_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "po_lines_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "po_lines_po_id_fkey"
            columns: ["po_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          account_no: string | null
          active: boolean
          active_org_id: string | null
          apprentice: boolean
          bsb: string | null
          color: string
          created_at: string
          custom_values: Json
          email: string | null
          full_name: string
          hourly_rate: number
          id: string
          phone: string | null
          subcontractor: boolean
        }
        Insert: {
          account_no?: string | null
          active?: boolean
          active_org_id?: string | null
          apprentice?: boolean
          bsb?: string | null
          color?: string
          created_at?: string
          custom_values?: Json
          email?: string | null
          full_name?: string
          hourly_rate?: number
          id: string
          phone?: string | null
          subcontractor?: boolean
        }
        Update: {
          account_no?: string | null
          active?: boolean
          active_org_id?: string | null
          apprentice?: boolean
          bsb?: string | null
          color?: string
          created_at?: string
          custom_values?: Json
          email?: string | null
          full_name?: string
          hourly_rate?: number
          id?: string
          phone?: string | null
          subcontractor?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "profiles_active_org_id_fkey"
            columns: ["active_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      progress_claims: {
        Row: {
          claim_date: string
          claim_no: number
          created_at: string
          gross_to_date: number
          id: string
          org_id: string
          previously_claimed: number
          project_id: string
          retention: number
          retention_released: boolean
          status: string
          this_claim: number
        }
        Insert: {
          claim_date?: string
          claim_no?: number
          created_at?: string
          gross_to_date?: number
          id?: string
          org_id?: string
          previously_claimed?: number
          project_id: string
          retention?: number
          retention_released?: boolean
          status?: string
          this_claim?: number
        }
        Update: {
          claim_date?: string
          claim_no?: number
          created_at?: string
          gross_to_date?: number
          id?: string
          org_id?: string
          previously_claimed?: number
          project_id?: string
          retention?: number
          retention_released?: boolean
          status?: string
          this_claim?: number
        }
        Relationships: [
          {
            foreignKeyName: "progress_claims_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "progress_claims_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_stages: {
        Row: {
          actual: number
          budget: number
          cost_centre: string | null
          created_at: string
          end_date: string | null
          id: string
          name: string
          org_id: string
          pct_complete: number
          project_id: string
          sort: number
          start_date: string | null
          value: number
        }
        Insert: {
          actual?: number
          budget?: number
          cost_centre?: string | null
          created_at?: string
          end_date?: string | null
          id?: string
          name: string
          org_id?: string
          pct_complete?: number
          project_id: string
          sort?: number
          start_date?: string | null
          value?: number
        }
        Update: {
          actual?: number
          budget?: number
          cost_centre?: string | null
          created_at?: string
          end_date?: string | null
          id?: string
          name?: string
          org_id?: string
          pct_complete?: number
          project_id?: string
          sort?: number
          start_date?: string | null
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "project_stages_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_stages_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_tasks: {
        Row: {
          assignee: string | null
          baseline_end: string | null
          baseline_start: string | null
          created_at: string
          depends_on: string[]
          end_date: string
          id: string
          job_id: string | null
          milestone: boolean
          name: string
          org_id: string
          progress: number
          project_id: string
          sort: number
          stage_id: string | null
          start_date: string
        }
        Insert: {
          assignee?: string | null
          baseline_end?: string | null
          baseline_start?: string | null
          created_at?: string
          depends_on?: string[]
          end_date: string
          id?: string
          job_id?: string | null
          milestone?: boolean
          name: string
          org_id?: string
          progress?: number
          project_id: string
          sort?: number
          stage_id?: string | null
          start_date: string
        }
        Update: {
          assignee?: string | null
          baseline_end?: string | null
          baseline_start?: string | null
          created_at?: string
          depends_on?: string[]
          end_date?: string
          id?: string
          job_id?: string | null
          milestone?: boolean
          name?: string
          org_id?: string
          progress?: number
          project_id?: string
          sort?: number
          stage_id?: string | null
          start_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_tasks_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_tasks_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_tasks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_tasks_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "project_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          client_id: string | null
          contract_value: number
          created_at: string
          custom_values: Json
          end_date: string | null
          id: string
          name: string
          notes: string | null
          org_id: string
          retention_pct: number
          start_date: string | null
          status: string
        }
        Insert: {
          client_id?: string | null
          contract_value?: number
          created_at?: string
          custom_values?: Json
          end_date?: string | null
          id?: string
          name: string
          notes?: string | null
          org_id?: string
          retention_pct?: number
          start_date?: string | null
          status?: string
        }
        Update: {
          client_id?: string | null
          contract_value?: number
          created_at?: string
          custom_values?: Json
          end_date?: string | null
          id?: string
          name?: string
          notes?: string | null
          org_id?: string
          retention_pct?: number
          start_date?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "projects_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_orders: {
        Row: {
          bill_id: string | null
          created_at: string
          expected_date: string | null
          id: string
          issue_date: string
          job_id: string | null
          notes: string | null
          org_id: string
          po_no: number
          status: string
          supplier_id: string | null
        }
        Insert: {
          bill_id?: string | null
          created_at?: string
          expected_date?: string | null
          id?: string
          issue_date?: string
          job_id?: string | null
          notes?: string | null
          org_id?: string
          po_no?: number
          status?: string
          supplier_id?: string | null
        }
        Update: {
          bill_id?: string | null
          created_at?: string
          expected_date?: string | null
          id?: string
          issue_date?: string
          job_id?: string | null
          notes?: string | null
          org_id?: string
          po_no?: number
          status?: string
          supplier_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "purchase_orders_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      quote_lines: {
        Row: {
          description: string
          id: string
          item_id: string | null
          option_name: string | null
          optional: boolean
          org_id: string
          qty: number
          quote_id: string
          selected: boolean
          sort: number
          unit_price: number
        }
        Insert: {
          description: string
          id?: string
          item_id?: string | null
          option_name?: string | null
          optional?: boolean
          org_id?: string
          qty?: number
          quote_id: string
          selected?: boolean
          sort?: number
          unit_price?: number
        }
        Update: {
          description?: string
          id?: string
          item_id?: string | null
          option_name?: string | null
          optional?: boolean
          org_id?: string
          qty?: number
          quote_id?: string
          selected?: boolean
          sort?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "quote_lines_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_lines_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_lines_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_messages: {
        Row: {
          author_id: string | null
          author_name: string | null
          body: string
          channel: string
          created_at: string
          direction: string
          id: string
          org_id: string
          quote_id: string
          read_at: string | null
        }
        Insert: {
          author_id?: string | null
          author_name?: string | null
          body: string
          channel?: string
          created_at?: string
          direction?: string
          id?: string
          org_id?: string
          quote_id: string
          read_at?: string | null
        }
        Update: {
          author_id?: string | null
          author_name?: string | null
          body?: string
          channel?: string
          created_at?: string
          direction?: string
          id?: string
          org_id?: string
          quote_id?: string
          read_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quote_messages_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_messages_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_revisions: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          org_id: string
          quote_id: string
          revision: number
          snapshot: Json
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          org_id?: string
          quote_id: string
          revision: number
          snapshot: Json
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          org_id?: string
          quote_id?: string
          revision?: number
          snapshot?: Json
        }
        Relationships: [
          {
            foreignKeyName: "quote_revisions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_revisions_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      quotes: {
        Row: {
          accepted_name: string | null
          accepted_signature: string | null
          archived: boolean
          chosen_option: string | null
          client_id: string | null
          created_at: string
          custom_values: Json
          decline_reason: string | null
          deposit_paid: number
          deposit_pct: number
          discount: number
          division_id: string | null
          id: string
          issue_date: string
          job_id: string | null
          notes: string | null
          org_id: string
          quote_no: number
          responded_at: string | null
          revision: number
          share_token: string
          status: Database["public"]["Enums"]["doc_status"]
          tags: string[]
          tax_rate: number
          title: string
          valid_until: string | null
          viewed_at: string | null
        }
        Insert: {
          accepted_name?: string | null
          accepted_signature?: string | null
          archived?: boolean
          chosen_option?: string | null
          client_id?: string | null
          created_at?: string
          custom_values?: Json
          decline_reason?: string | null
          deposit_paid?: number
          deposit_pct?: number
          discount?: number
          division_id?: string | null
          id?: string
          issue_date?: string
          job_id?: string | null
          notes?: string | null
          org_id?: string
          quote_no?: never
          responded_at?: string | null
          revision?: number
          share_token?: string
          status?: Database["public"]["Enums"]["doc_status"]
          tags?: string[]
          tax_rate?: number
          title?: string
          valid_until?: string | null
          viewed_at?: string | null
        }
        Update: {
          accepted_name?: string | null
          accepted_signature?: string | null
          archived?: boolean
          chosen_option?: string | null
          client_id?: string | null
          created_at?: string
          custom_values?: Json
          decline_reason?: string | null
          deposit_paid?: number
          deposit_pct?: number
          discount?: number
          division_id?: string | null
          id?: string
          issue_date?: string
          job_id?: string | null
          notes?: string | null
          org_id?: string
          quote_no?: never
          responded_at?: string | null
          revision?: number
          share_token?: string
          status?: Database["public"]["Enums"]["doc_status"]
          tags?: string[]
          tax_rate?: number
          title?: string
          valid_until?: string | null
          viewed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quotes_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_division_id_fkey"
            columns: ["division_id"]
            isOneToOne: false
            referencedRelation: "divisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      recurring_rules: {
        Row: {
          active: boolean
          created_at: string
          end_date: string | null
          every: number
          id: string
          job_id: string
          next_date: string
          org_id: string
          unit: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          end_date?: string | null
          every?: number
          id?: string
          job_id: string
          next_date: string
          org_id?: string
          unit?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          end_date?: string | null
          every?: number
          id?: string
          job_id?: string
          next_date?: string
          org_id?: string
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "recurring_rules_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_rules_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      requests: {
        Row: {
          address: string | null
          client_id: string | null
          created_at: string
          description: string
          email: string | null
          id: string
          job_id: string | null
          name: string
          org_id: string
          phone: string | null
          preferred_date: string | null
          preferred_time: string | null
          preferred_window: string | null
          services: Json
          source: string
          status: string
        }
        Insert: {
          address?: string | null
          client_id?: string | null
          created_at?: string
          description: string
          email?: string | null
          id?: string
          job_id?: string | null
          name: string
          org_id?: string
          phone?: string | null
          preferred_date?: string | null
          preferred_time?: string | null
          preferred_window?: string | null
          services?: Json
          source?: string
          status?: string
        }
        Update: {
          address?: string | null
          client_id?: string | null
          created_at?: string
          description?: string
          email?: string | null
          id?: string
          job_id?: string | null
          name?: string
          org_id?: string
          phone?: string | null
          preferred_date?: string | null
          preferred_time?: string | null
          preferred_window?: string | null
          services?: Json
          source?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "requests_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requests_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requests_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          allowed: boolean
          id: string
          org_id: string
          perm: string
          role: string
        }
        Insert: {
          allowed: boolean
          id?: string
          org_id?: string
          perm: string
          role: string
        }
        Update: {
          allowed?: boolean
          id?: string
          org_id?: string
          perm?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      safety_checks: {
        Row: {
          answers: Json
          controls: string | null
          created_at: string
          id: string
          job_id: string
          kind: string
          org_id: string
          user_id: string
        }
        Insert: {
          answers?: Json
          controls?: string | null
          created_at?: string
          id?: string
          job_id: string
          kind?: string
          org_id?: string
          user_id?: string
        }
        Update: {
          answers?: Json
          controls?: string | null
          created_at?: string
          id?: string
          job_id?: string
          kind?: string
          org_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "safety_checks_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_filters: {
        Row: {
          created_at: string
          id: string
          list: string
          name: string
          org_id: string
          params: Json
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          list: string
          name: string
          org_id?: string
          params?: Json
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          list?: string
          name?: string
          org_id?: string
          params?: Json
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_filters_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      service_plans: {
        Row: {
          active: boolean
          client_id: string
          created_at: string
          end_date: string | null
          every: number
          id: string
          job_title: string
          name: string
          next_visit: string
          org_id: string
          price: number
          site_id: string | null
          status: string
          unit: string
        }
        Insert: {
          active?: boolean
          client_id: string
          created_at?: string
          end_date?: string | null
          every?: number
          id?: string
          job_title: string
          name: string
          next_visit?: string
          org_id?: string
          price?: number
          site_id?: string | null
          status?: string
          unit?: string
        }
        Update: {
          active?: boolean
          client_id?: string
          created_at?: string
          end_date?: string | null
          every?: number
          id?: string
          job_title?: string
          name?: string
          next_visit?: string
          org_id?: string
          price?: number
          site_id?: string | null
          status?: string
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_plans_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_plans_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_plans_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "client_sites"
            referencedColumns: ["id"]
          },
        ]
      }
      signoffs: {
        Row: {
          created_at: string
          id: string
          job_id: string
          kind: string
          org_id: string
          signature_path: string | null
          signer_name: string
          terms: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          job_id: string
          kind?: string
          org_id?: string
          signature_path?: string | null
          signer_name: string
          terms: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          job_id?: string
          kind?: string
          org_id?: string
          signature_path?: string | null
          signer_name?: string
          terms?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "signoffs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      site_diagrams: {
        Row: {
          created_at: string
          created_by: string | null
          data: Json
          id: string
          job_id: string | null
          org_id: string
          site_id: string | null
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          data?: Json
          id?: string
          job_id?: string | null
          org_id?: string
          site_id?: string | null
          title?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          data?: Json
          id?: string
          job_id?: string | null
          org_id?: string
          site_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "site_diagrams_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "site_diagrams_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "site_diagrams_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "client_sites"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_licences: {
        Row: {
          alerted_at: string | null
          created_at: string
          expires_on: string | null
          id: string
          kind: string
          licence_no: string | null
          notes: string | null
          org_id: string
          state: string | null
          user_id: string
        }
        Insert: {
          alerted_at?: string | null
          created_at?: string
          expires_on?: string | null
          id?: string
          kind: string
          licence_no?: string | null
          notes?: string | null
          org_id?: string
          state?: string | null
          user_id?: string
        }
        Update: {
          alerted_at?: string | null
          created_at?: string
          expires_on?: string | null
          id?: string
          kind?: string
          licence_no?: string | null
          notes?: string | null
          org_id?: string
          state?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_licences_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_locations: {
        Row: {
          accuracy: number | null
          id: string
          job_id: string | null
          lat: number
          lng: number
          org_id: string
          recorded_at: string
          status: string | null
          user_id: string
        }
        Insert: {
          accuracy?: number | null
          id?: string
          job_id?: string | null
          lat: number
          lng: number
          org_id?: string
          recorded_at?: string
          status?: string | null
          user_id?: string
        }
        Update: {
          accuracy?: number | null
          id?: string
          job_id?: string | null
          lat?: number
          lng?: number
          org_id?: string
          recorded_at?: string
          status?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_locations_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_locations_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_locations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_permissions: {
        Row: {
          finance: boolean
          org_id: string
          scheduling: boolean
          see_pricing: boolean
          user_id: string
        }
        Insert: {
          finance?: boolean
          org_id?: string
          scheduling?: boolean
          see_pricing?: boolean
          user_id: string
        }
        Update: {
          finance?: boolean
          org_id?: string
          scheduling?: boolean
          see_pricing?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_permissions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_permissions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movements: {
        Row: {
          change: number
          created_at: string
          id: string
          invoice_line_id: string | null
          item_id: string
          org_id: string
          reason: string
        }
        Insert: {
          change: number
          created_at?: string
          id?: string
          invoice_line_id?: string | null
          item_id: string
          org_id?: string
          reason?: string
        }
        Update: {
          change?: number
          created_at?: string
          id?: string
          invoice_line_id?: string | null
          item_id?: string
          org_id?: string
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      subcontractor_bills: {
        Row: {
          amount: number
          bill_id: string | null
          created_at: string
          custom_values: Json
          description: string
          hours: number
          id: string
          job_id: string | null
          org_id: string
          status: string
          user_id: string
        }
        Insert: {
          amount?: number
          bill_id?: string | null
          created_at?: string
          custom_values?: Json
          description: string
          hours?: number
          id?: string
          job_id?: string | null
          org_id?: string
          status?: string
          user_id?: string
        }
        Update: {
          amount?: number
          bill_id?: string | null
          created_at?: string
          custom_values?: Json
          description?: string
          hours?: number
          id?: string
          job_id?: string | null
          org_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subcontractor_bills_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          billing_interval: string
          cancel_at_period_end: boolean
          coupon: string | null
          created_at: string
          current_period_end: string | null
          environment: string
          extra_seats: number
          org_id: string
          plan_id: string
          provider: string | null
          provider_customer: string | null
          provider_subscription: string | null
          status: string
          trial_ends_at: string | null
          updated_at: string
        }
        Insert: {
          billing_interval?: string
          cancel_at_period_end?: boolean
          coupon?: string | null
          created_at?: string
          current_period_end?: string | null
          environment?: string
          extra_seats?: number
          org_id: string
          plan_id?: string
          provider?: string | null
          provider_customer?: string | null
          provider_subscription?: string | null
          status?: string
          trial_ends_at?: string | null
          updated_at?: string
        }
        Update: {
          billing_interval?: string
          cancel_at_period_end?: boolean
          coupon?: string | null
          created_at?: string
          current_period_end?: string | null
          environment?: string
          extra_seats?: number
          org_id?: string
          plan_id?: string
          provider?: string | null
          provider_customer?: string | null
          provider_subscription?: string | null
          status?: string
          trial_ends_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          abn: string | null
          account_name: string | null
          account_no: string | null
          bsb: string | null
          created_at: string
          custom_values: Json
          email: string | null
          id: string
          name: string
          org_id: string
          phone: string | null
        }
        Insert: {
          abn?: string | null
          account_name?: string | null
          account_no?: string | null
          bsb?: string | null
          created_at?: string
          custom_values?: Json
          email?: string | null
          id?: string
          name: string
          org_id?: string
          phone?: string | null
        }
        Update: {
          abn?: string | null
          account_name?: string | null
          account_no?: string | null
          bsb?: string | null
          created_at?: string
          custom_values?: Json
          email?: string | null
          id?: string
          name?: string
          org_id?: string
          phone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "suppliers_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      sync_jobs: {
        Row: {
          attempts: number
          created_at: string
          done_at: string | null
          entity: string
          error: string | null
          external_id: string | null
          id: string
          org_id: string
          provider: string
          record_id: string | null
          status: string
        }
        Insert: {
          attempts?: number
          created_at?: string
          done_at?: string | null
          entity: string
          error?: string | null
          external_id?: string | null
          id?: string
          org_id?: string
          provider: string
          record_id?: string | null
          status?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          done_at?: string | null
          entity?: string
          error?: string | null
          external_id?: string | null
          id?: string
          org_id?: string
          provider?: string
          record_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "sync_jobs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      tags: {
        Row: {
          color: string
          created_at: string
          id: string
          name: string
          org_id: string
        }
        Insert: {
          color?: string
          created_at?: string
          id?: string
          name: string
          org_id?: string
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          name?: string
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tags_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      terminal_payments: {
        Row: {
          amount: number
          created_at: string
          error: string | null
          id: string
          invoice_id: string | null
          org_id: string
          provider: string
          provider_ref: string | null
          status: string
        }
        Insert: {
          amount: number
          created_at?: string
          error?: string | null
          id?: string
          invoice_id?: string | null
          org_id?: string
          provider: string
          provider_ref?: string | null
          status?: string
        }
        Update: {
          amount?: number
          created_at?: string
          error?: string | null
          id?: string
          invoice_id?: string | null
          org_id?: string
          provider?: string
          provider_ref?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "terminal_payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "terminal_payments_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      timesheets: {
        Row: {
          approved: boolean
          break_minutes: number
          clock_in: string
          clock_out: string | null
          created_at: string
          id: string
          kind: string
          notes: string | null
          org_id: string
          user_id: string
        }
        Insert: {
          approved?: boolean
          break_minutes?: number
          clock_in?: string
          clock_out?: string | null
          created_at?: string
          id?: string
          kind?: string
          notes?: string | null
          org_id?: string
          user_id?: string
        }
        Update: {
          approved?: boolean
          break_minutes?: number
          clock_in?: string
          clock_out?: string | null
          created_at?: string
          id?: string
          kind?: string
          notes?: string | null
          org_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "timesheets_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timesheets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      tool_logs: {
        Row: {
          by_user: string | null
          created_at: string
          done_on: string
          id: string
          kind: string
          next_due: string | null
          notes: string | null
          org_id: string
          result: string | null
          tool_id: string
        }
        Insert: {
          by_user?: string | null
          created_at?: string
          done_on?: string
          id?: string
          kind?: string
          next_due?: string | null
          notes?: string | null
          org_id?: string
          result?: string | null
          tool_id: string
        }
        Update: {
          by_user?: string | null
          created_at?: string
          done_on?: string
          id?: string
          kind?: string
          next_due?: string | null
          notes?: string | null
          org_id?: string
          result?: string | null
          tool_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tool_logs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tool_logs_tool_id_fkey"
            columns: ["tool_id"]
            isOneToOne: false
            referencedRelation: "tools"
            referencedColumns: ["id"]
          },
        ]
      }
      tools: {
        Row: {
          assigned_to: string | null
          calibration_due: string | null
          created_at: string
          id: string
          kind: string
          name: string
          notes: string | null
          org_id: string
          rego: string | null
          rego_due: string | null
          serial: string | null
          service_due: string | null
          test_tag_due: string | null
        }
        Insert: {
          assigned_to?: string | null
          calibration_due?: string | null
          created_at?: string
          id?: string
          kind?: string
          name: string
          notes?: string | null
          org_id?: string
          rego?: string | null
          rego_due?: string | null
          serial?: string | null
          service_due?: string | null
          test_tag_due?: string | null
        }
        Update: {
          assigned_to?: string | null
          calibration_due?: string | null
          created_at?: string
          id?: string
          kind?: string
          name?: string
          notes?: string | null
          org_id?: string
          rego?: string | null
          rego_due?: string | null
          serial?: string | null
          service_due?: string | null
          test_tag_due?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tools_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      user_preferences: {
        Row: {
          availability: Json
          columns: Json
          landing: string | null
          notify: Json
          theme: string
          updated_at: string
          user_id: string
        }
        Insert: {
          availability?: Json
          columns?: Json
          landing?: string | null
          notify?: Json
          theme?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          availability?: Json
          columns?: Json
          landing?: string | null
          notify?: Json
          theme?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      variations: {
        Row: {
          amount: number
          approved_at: string | null
          approved_by: string | null
          client_response: string | null
          cost: number
          created_at: string
          description: string | null
          id: string
          org_id: string
          project_id: string
          status: string
          title: string
        }
        Insert: {
          amount?: number
          approved_at?: string | null
          approved_by?: string | null
          client_response?: string | null
          cost?: number
          created_at?: string
          description?: string | null
          id?: string
          org_id?: string
          project_id: string
          status?: string
          title: string
        }
        Update: {
          amount?: number
          approved_at?: string | null
          approved_by?: string | null
          client_response?: string | null
          cost?: number
          created_at?: string
          description?: string | null
          id?: string
          org_id?: string
          project_id?: string
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "variations_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "variations_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      voice_memos: {
        Row: {
          created_at: string
          id: string
          job_id: string
          org_id: string
          path: string
          transcript: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          job_id: string
          org_id?: string
          path: string
          transcript?: string | null
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          job_id?: string
          org_id?: string
          path?: string
          transcript?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "voice_memos_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      weather_snapshots: {
        Row: {
          captured_at: string
          captured_by: string | null
          humidity: number | null
          id: string
          job_id: string
          lat: number | null
          lng: number | null
          org_id: string
          rain_mm: number | null
          temp_c: number | null
          wind_dir: number | null
          wind_kmh: number | null
        }
        Insert: {
          captured_at?: string
          captured_by?: string | null
          humidity?: number | null
          id?: string
          job_id: string
          lat?: number | null
          lng?: number | null
          org_id?: string
          rain_mm?: number | null
          temp_c?: number | null
          wind_dir?: number | null
          wind_kmh?: number | null
        }
        Update: {
          captured_at?: string
          captured_by?: string | null
          humidity?: number | null
          id?: string
          job_id?: string
          lat?: number | null
          lng?: number | null
          org_id?: string
          rain_mm?: number | null
          temp_c?: number | null
          wind_dir?: number | null
          wind_kmh?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "weather_snapshots_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weather_snapshots_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_invitation: { Args: { _token: string }; Returns: string }
      accept_quote: { Args: { _quote: string }; Returns: string }
      add_materials_to_invoice: { Args: { _job: string }; Returns: string }
      approve_subcontractor_bill: { Args: { _bill: string }; Returns: string }
      bill_job_time: { Args: { _job: string }; Returns: number }
      bill_purchase_order: { Args: { _po: string }; Returns: string }
      book_request: {
        Args: {
          _address: string
          _date: string
          _description: string
          _email: string
          _name: string
          _org: string
          _phone: string
          _start: string
          _window: string
        }
        Returns: string
      }
      booking_window_counts: {
        Args: { _from: string; _org: string; _to: string }
        Returns: {
          day: string
          n: number
          win: string
        }[]
      }
      bulk_update: {
        Args: { _action: string; _ids: string[]; _table: string; _value?: Json }
        Returns: number
      }
      checkout_job: { Args: { _entry: string }; Returns: undefined }
      claim_outbox: {
        Args: { _limit?: number }
        Returns: {
          attempts: number
          body: string
          channel: string
          claimed_at: string | null
          client_id: string | null
          created_at: string
          dedupe_key: string | null
          error: string | null
          id: string
          invoice_id: string | null
          job_id: string | null
          org_id: string
          quote_id: string | null
          sent_at: string | null
          status: string
          subject: string | null
          template_key: string | null
          to_addr: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "message_log"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      cleanup_eval_demos: { Args: never; Returns: number }
      clone_custom_role: {
        Args: { _base: string; _name: string; _source: string }
        Returns: string
      }
      complete_job: {
        Args: { _due: string; _invoice: boolean; _job: string }
        Returns: string
      }
      convert_request: { Args: { _req: string; _to: string }; Returns: string }
      create_client_with_site: {
        Args: { _client: Json; _site_address: string }
        Returns: string
      }
      create_job_with_services: {
        Args: { _internal_note?: string; _job: Json; _lines: Json }
        Returns: string
      }
      create_organization: {
        Args: {
          _abn?: string
          _country?: string
          _name: string
          _trade?: string
        }
        Returns: string
      }
      create_progress_claim: { Args: { _project: string }; Returns: string }
      create_purchase_order: {
        Args: {
          _expected: string
          _job: string
          _lines?: Json
          _notes: string
          _supplier: string
        }
        Returns: string
      }
      current_org_for: { Args: { _user: string }; Returns: string }
      current_org_id: { Args: never; Returns: string }
      dashboard_summary: { Args: never; Returns: Json }
      delete_custom_role: { Args: { _role: string }; Returns: undefined }
      duplicate_job: {
        Args: { _follow_up?: boolean; _job: string }
        Returns: string
      }
      duplicate_quote: { Args: { _quote: string }; Returns: string }
      expire_support_access: { Args: never; Returns: number }
      generate_recurring_jobs: { Args: never; Returns: number }
      generate_service_plan_jobs: { Args: never; Returns: number }
      global_search: {
        Args: { _limit?: number; _q: string }
        Returns: {
          id: string
          kind: string
          label: string
          sub: string
        }[]
      }
      has_feature: { Args: { _key: string; _org: string }; Returns: boolean }
      has_permission: { Args: { _perm: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      invoice_from_quote: {
        Args: { _due: string; _quote: string }
        Returns: string
      }
      invoice_job: { Args: { _due: string; _job: string }; Returns: string }
      invoice_settled: { Args: { _inv: string }; Returns: number }
      invoice_total: { Args: { _inv: string }; Returns: number }
      is_assigned: { Args: { _job: string; _user: string }; Returns: boolean }
      is_office: { Args: { _user_id: string }; Returns: boolean }
      is_org_member: { Args: { _org: string }; Returns: boolean }
      is_platform_admin: { Args: never; Returns: boolean }
      job_diary: {
        Args: { _job: string; _limit?: number }
        Returns: {
          at: string
          body: string
          kind: string
          meta: Json
          path: string
          ref_id: string
          title: string
          user_id: string
        }[]
      }
      job_discount_amount: {
        Args: { _subtotal: number; _type: string; _value: number }
        Returns: number
      }
      join_organization: { Args: { _code: string }; Returns: string }
      log_job_callback: { Args: { _job: string }; Returns: string }
      my_business_summary: {
        Args: never
        Returns: {
          invoiced_month: number
          jobs_open: number
          name: string
          org_id: string
          outstanding: number
          paid_month: number
          role: string
        }[]
      }
      my_features: { Args: never; Returns: string[] }
      notify_office: {
        Args: { _body: string; _link: string; _title: string }
        Returns: undefined
      }
      org_role: { Args: { _org: string }; Returns: string }
      org_writable: { Args: { _org: string }; Returns: boolean }
      owner_business_count: { Args: { _user: string }; Returns: number }
      owner_business_limit: { Args: { _user: string }; Returns: number }
      platform_demo_ids: { Args: never; Returns: string[] }
      platform_overview: {
        Args: never
        Returns: {
          billing_interval: string
          comped: boolean
          created_at: string
          extra_seats: number
          id: string
          invoices: number
          jobs: number
          last_activity: string
          members: number
          name: string
          plan_id: string
          slug: string
          status: string
          sub_status: string
          trial_ends_at: string
        }[]
      }
      platform_support_access: {
        Args: { _on: boolean; _org: string }
        Returns: undefined
      }
      platform_update_org: {
        Args: {
          _comped?: boolean
          _extend_trial_days?: number
          _org: string
          _plan?: string
          _status?: string
        }
        Returns: undefined
      }
      purge_old_locations: { Args: never; Returns: number }
      quality_summary: { Args: never; Returns: Json }
      queue_client_messages: {
        Args: {
          _audience: string
          _body: string
          _channel: string
          _months: number
          _subject: string
          _tag: string
        }
        Returns: number
      }
      queue_followups: { Args: never; Returns: number }
      queue_licence_alerts: { Args: never; Returns: number }
      queue_reminders: { Args: never; Returns: number }
      quote_from_job: { Args: { _job: string }; Returns: string }
      receive_purchase_order: { Args: { _po: string }; Returns: number }
      record_payment: {
        Args: {
          _amount: number
          _invoice: string
          _method: string
          _reference: string
        }
        Returns: Json
      }
      refresh_auto_badges: { Args: never; Returns: undefined }
      replace_doc_lines: {
        Args: { _doc: string; _kind: string; _lines: Json }
        Returns: number
      }
      report_summary: { Args: { _from: string; _to: string }; Returns: Json }
      require_permission: { Args: { _perm: string }; Returns: undefined }
      reschedule_job: {
        Args: {
          _assignee: string
          _end: string
          _force?: boolean
          _job: string
          _notify?: boolean
          _start: string
        }
        Returns: Json
      }
      revise_quote: { Args: { _quote: string }; Returns: number }
      run_campaign: { Args: { _campaign: string }; Returns: number }
      save_project_stage: {
        Args: { _project: string; _stage: string; _values: Json }
        Returns: string
      }
      save_project_tasks: {
        Args: { _changes: Json; _project: string }
        Returns: number
      }
      save_safety_check: {
        Args: { _answers: Json; _controls: string; _job: string; _kind: string }
        Returns: string
      }
      save_signoff: {
        Args: {
          _job: string
          _kind: string
          _path: string
          _signer: string
          _terms: string
        }
        Returns: string
      }
      schedule_follow_up: {
        Args: { _job: string; _months: number }
        Returns: string
      }
      search_clients: {
        Args: { _archived?: boolean; _q: string }
        Returns: {
          archived: boolean
          billing_address: string | null
          billing_client_id: string | null
          contact_name: string | null
          created_at: string
          custom_values: Json
          email: string | null
          id: string
          lead_source: string | null
          marketing_opt_out: boolean
          name: string
          notes: string | null
          org_id: string
          phone: string | null
          phone_digits: string | null
          portal_token: string
          preferred_contact: string | null
          private_notes: string | null
          tags: string[]
        }[]
        SetofOptions: {
          from: "*"
          to: "clients"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      search_invoices: {
        Args: { _archived?: boolean; _q: string; _status?: string }
        Returns: {
          archived: boolean
          client_id: string | null
          created_at: string
          custom_values: Json
          discount: number
          division_id: string | null
          due_date: string | null
          for_client_id: string | null
          id: string
          invoice_no: number
          issue_date: string
          job_id: string | null
          notes: string | null
          org_id: string
          paid_at: string | null
          quote_id: string | null
          status: Database["public"]["Enums"]["invoice_status"]
          tags: string[]
          tax_rate: number
        }[]
        SetofOptions: {
          from: "*"
          to: "invoices"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      search_jobs: {
        Args: {
          _archived?: boolean
          _q?: string
          _status?: string
          _tag?: string
        }
        Returns: {
          archived: boolean
          assigned_to: string | null
          badges: string[]
          callback_of: string | null
          category: string | null
          client_id: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          custom_values: Json
          customer_notes: string | null
          deposit_amount: number
          deposit_method: string | null
          description: string | null
          discount_type: string
          discount_value: number
          division_id: string | null
          eta_minutes: number | null
          feedback_token: string
          id: string
          job_no: number
          lead_source: string | null
          on_my_way_at: string | null
          org_id: string
          project_id: string | null
          queue_id: string | null
          recurring_rule_id: string | null
          route_order: number | null
          scheduled_end: string | null
          scheduled_start: string | null
          service_plan_id: string | null
          signature_url: string | null
          signed_by: string | null
          site_id: string | null
          stage_id: string | null
          status: Database["public"]["Enums"]["job_status"]
          tags: string[]
          title: string
          track_token: string
          warranty_until: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "jobs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      search_quotes: {
        Args: { _archived?: boolean; _q: string; _status?: string }
        Returns: {
          accepted_name: string | null
          accepted_signature: string | null
          archived: boolean
          chosen_option: string | null
          client_id: string | null
          created_at: string
          custom_values: Json
          decline_reason: string | null
          deposit_paid: number
          deposit_pct: number
          discount: number
          division_id: string | null
          id: string
          issue_date: string
          job_id: string | null
          notes: string | null
          org_id: string
          quote_no: number
          responded_at: string | null
          revision: number
          share_token: string
          status: Database["public"]["Enums"]["doc_status"]
          tags: string[]
          tax_rate: number
          title: string
          valid_until: string | null
          viewed_at: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "quotes"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      seat_count: { Args: { _org: string }; Returns: number }
      seat_limit: { Args: { _org: string }; Returns: number }
      seed_trade_services: { Args: { _org: string }; Returns: number }
      send_purchase_order: { Args: { _po: string }; Returns: undefined }
      set_default_plan: { Args: { _plan: string }; Returns: undefined }
      set_support_access: { Args: { _hours: number }; Returns: string }
      shares_org: { Args: { _other: string }; Returns: boolean }
      sms_threads: {
        Args: { _limit?: number }
        Returns: {
          body: string
          client_id: string
          created_at: string
          status: string
        }[]
      }
      staff_live_positions: {
        Args: never
        Returns: {
          color: string
          full_name: string
          job_id: string
          job_no: number
          job_title: string
          lat: number
          lng: number
          recorded_at: string
          status: string
          user_id: string
        }[]
      }
      status_transition_ok: {
        Args: { _from: string; _kind: string; _to: string }
        Returns: boolean
      }
      storage_path_allowed: { Args: { _name: string }; Returns: boolean }
      switch_organization: { Args: { _org: string }; Returns: undefined }
      timesheet_week_totals: {
        Args: { _from: string; _to: string; _user?: string }
        Returns: {
          entries: number
          full_name: string
          hours: number
          user_id: string
        }[]
      }
      uninvoiced_completed_jobs: {
        Args: never
        Returns: {
          client_id: string
          id: string
          status: Database["public"]["Enums"]["job_status"]
          title: string
        }[]
      }
    }
    Enums: {
      app_role: "admin" | "office" | "staff"
      doc_status: "draft" | "sent" | "accepted" | "declined"
      invoice_status: "draft" | "sent" | "paid" | "void"
      job_status:
        | "quote"
        | "work_order"
        | "in_progress"
        | "completed"
        | "invoiced"
        | "paid"
        | "cancelled"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "office", "staff"],
      doc_status: ["draft", "sent", "accepted", "declined"],
      invoice_status: ["draft", "sent", "paid", "void"],
      job_status: [
        "quote",
        "work_order",
        "in_progress",
        "completed",
        "invoiced",
        "paid",
        "cancelled",
      ],
    },
  },
} as const
