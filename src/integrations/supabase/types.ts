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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      accountant_access: {
        Row: {
          access_token: string
          accountant_email: string
          accountant_name: string
          created_at: string
          expires_at: string | null
          id: string
          is_active: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_token?: string
          accountant_email: string
          accountant_name: string
          created_at?: string
          expires_at?: string | null
          id?: string
          is_active?: boolean
          user_id: string
        }
        Update: {
          access_token?: string
          accountant_email?: string
          accountant_name?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          is_active?: boolean
          user_id?: string
        }
        Relationships: []
      }
      admin_connection_logs: {
        Row: {
          country: string | null
          created_at: string
          device_type: string | null
          email: string | null
          event: string
          id: string
          ip_address: string | null
          last_activity_at: string | null
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          country?: string | null
          created_at?: string
          device_type?: string | null
          email?: string | null
          event: string
          id?: string
          ip_address?: string | null
          last_activity_at?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          country?: string | null
          created_at?: string
          device_type?: string | null
          email?: string | null
          event?: string
          id?: string
          ip_address?: string | null
          last_activity_at?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      admin_diagnostic_alerts: {
        Row: {
          alert_type: string
          created_at: string
          details: Json | null
          email_sent: boolean
          id: string
          message: string
          occurrences: number
          resolved: boolean
          resolved_at: string | null
          severity: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alert_type: string
          created_at?: string
          details?: Json | null
          email_sent?: boolean
          id?: string
          message: string
          occurrences?: number
          resolved?: boolean
          resolved_at?: string | null
          severity?: string
          title: string
          updated_at?: string
        }
        Update: {
          alert_type?: string
          created_at?: string
          details?: Json | null
          email_sent?: boolean
          id?: string
          message?: string
          occurrences?: number
          resolved?: boolean
          resolved_at?: string | null
          severity?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      admin_users: {
        Row: {
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      artisan_price_catalog: {
        Row: {
          category: string
          code: string
          created_at: string
          description: string
          equipment_price: number
          id: string
          labor_price: number
          material_price: number
          subcategory: string
          total_price: number
          unit: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          code: string
          created_at?: string
          description: string
          equipment_price?: number
          id?: string
          labor_price?: number
          material_price?: number
          subcategory?: string
          total_price?: number
          unit?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: string
          code?: string
          created_at?: string
          description?: string
          equipment_price?: number
          id?: string
          labor_price?: number
          material_price?: number
          subcategory?: string
          total_price?: number
          unit?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      artisan_pricing: {
        Row: {
          created_at: string
          enduit_full: number
          enduit_labor: number
          fenetre_full: number
          fenetre_labor: number
          id: string
          nettoyage_forfait: number
          peinture_mur_full: number
          peinture_mur_labor: number
          peinture_plafond_full: number
          peinture_plafond_labor: number
          ponçage_full: number
          sous_couche_full: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enduit_full?: number
          enduit_labor?: number
          fenetre_full?: number
          fenetre_labor?: number
          id?: string
          nettoyage_forfait?: number
          peinture_mur_full?: number
          peinture_mur_labor?: number
          peinture_plafond_full?: number
          peinture_plafond_labor?: number
          ponçage_full?: number
          sous_couche_full?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          enduit_full?: number
          enduit_labor?: number
          fenetre_full?: number
          fenetre_labor?: number
          id?: string
          nettoyage_forfait?: number
          peinture_mur_full?: number
          peinture_mur_labor?: number
          peinture_plafond_full?: number
          peinture_plafond_labor?: number
          ponçage_full?: number
          sous_couche_full?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      assistant_conversations: {
        Row: {
          created_at: string
          id: string
          messages: NonNullable<Json>
          title: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          messages?: NonNullable<Json>
          title?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          messages?: NonNullable<Json>
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      btp_analysis_attempts: {
        Row: {
          attempt_number: number
          detected_at: string | null
          duration_ms: number | null
          ended_at: string | null
          error_message: string | null
          error_type: string | null
          id: string
          job_id: string
          started_at: string
          status: string
          step: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          attempt_number: number
          detected_at?: string | null
          duration_ms?: number | null
          ended_at?: string | null
          error_message?: string | null
          error_type?: string | null
          id?: string
          job_id: string
          started_at?: string
          status?: string
          step: string
          worker_id: string
        }
        Update: {
          attempt_number?: number
          detected_at?: string | null
          duration_ms?: number | null
          ended_at?: string | null
          error_message?: string | null
          error_type?: string | null
          id?: string
          job_id?: string
          started_at?: string
          status?: string
          step?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "btp_analysis_attempts_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "btp_analysis_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      btp_analysis_calls: {
        Row: {
          attempt_number: number
          detected_at: string | null
          duration_ms: number | null
          ended_at: string | null
          error_message: string | null
          error_type: string | null
          estimated_tokens: number
          events: NonNullable<Json>
          http_status: number | null
          id: string
          input_chars: number
          input_tokens: number | null
          job_id: string
          model: string
          output_tokens: number | null
          provider_request_id: string | null
          request_bytes: number
          saved_at: string | null
          started_at: string
          status: string
          step: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          attempt_number: number
          detected_at?: string | null
          duration_ms?: number | null
          ended_at?: string | null
          error_message?: string | null
          error_type?: string | null
          estimated_tokens: number
          events?: NonNullable<Json>
          http_status?: number | null
          id?: string
          input_chars: number
          input_tokens?: number | null
          job_id: string
          model: string
          output_tokens?: number | null
          provider_request_id?: string | null
          request_bytes: number
          saved_at?: string | null
          started_at?: string
          status?: string
          step: string
          worker_id: string
        }
        Update: {
          attempt_number?: number
          detected_at?: string | null
          duration_ms?: number | null
          ended_at?: string | null
          error_message?: string | null
          error_type?: string | null
          estimated_tokens?: number
          events?: NonNullable<Json>
          http_status?: number | null
          id?: string
          input_chars?: number
          input_tokens?: number | null
          job_id?: string
          model?: string
          output_tokens?: number | null
          provider_request_id?: string | null
          request_bytes?: number
          saved_at?: string | null
          started_at?: string
          status?: string
          step?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "btp_analysis_calls_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "btp_analysis_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "btp_analysis_calls_job_id_worker_id_fkey"
            columns: ["job_id", "worker_id"]
            isOneToOne: false
            referencedRelation: "btp_analysis_attempts"
            referencedColumns: ["job_id", "worker_id"]
          },
        ]
      }
      btp_analysis_jobs: {
        Row: {
          attempts: number
          created_at: string
          current_step: string
          documents: NonNullable<Json>
          error_message: string | null
          final_report: string | null
          id: string
          language: string
          payload: NonNullable<Json>
          progress: number
          status: string
          step_results: NonNullable<Json>
          updated_at: string
          user_id: string
          user_text: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          current_step?: string
          documents?: NonNullable<Json>
          error_message?: string | null
          final_report?: string | null
          id?: string
          language?: string
          payload?: NonNullable<Json>
          progress?: number
          status?: string
          step_results?: NonNullable<Json>
          updated_at?: string
          user_id: string
          user_text?: string | null
        }
        Update: {
          attempts?: number
          created_at?: string
          current_step?: string
          documents?: NonNullable<Json>
          error_message?: string | null
          final_report?: string | null
          id?: string
          language?: string
          payload?: NonNullable<Json>
          progress?: number
          status?: string
          step_results?: NonNullable<Json>
          updated_at?: string
          user_id?: string
          user_text?: string | null
        }
        Relationships: []
      }
      btp_price_reference: {
        Row: {
          categorie: string
          created_at: string
          id: string
          prix_moyen: number
          travail: string
          unite: string
        }
        ComputedFields: never
        Insert: {
          categorie?: string
          created_at?: string
          id?: string
          prix_moyen?: number
          travail: string
          unite?: string
        }
        Update: {
          categorie?: string
          created_at?: string
          id?: string
          prix_moyen?: number
          travail?: string
          unite?: string
        }
        Relationships: []
      }
      chantier_invitations: {
        Row: {
          chantier_id: string
          created_at: string
          expires_at: string
          id: string
          phone: string | null
          status: string
          token: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chantier_id: string
          created_at?: string
          expires_at?: string
          id?: string
          phone?: string | null
          status?: string
          token?: string
          user_id: string
        }
        Update: {
          chantier_id?: string
          created_at?: string
          expires_at?: string
          id?: string
          phone?: string | null
          status?: string
          token?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chantier_invitations_chantier_id_fkey"
            columns: ["chantier_id"]
            isOneToOne: false
            referencedRelation: "chantiers"
            referencedColumns: ["id"]
          },
        ]
      }
      chantier_reports: {
        Row: {
          chantier_id: string | null
          client_id: string | null
          client_signature_data: string | null
          client_signature_token: string
          client_signed_at: string | null
          client_signer_name: string | null
          created_at: string
          created_at_timestamp: string | null
          gps_address: string | null
          gps_latitude: number | null
          gps_longitude: number | null
          hours_worked: string | null
          id: string
          materials_fr: string | null
          observations_fr: string | null
          pdf_url: string | null
          report_date: string | null
          report_number: string | null
          sent_to_client_at: string | null
          signed_pdf_url: string | null
          status: string
          submitted_by: string | null
          submitted_by_name: string | null
          supervisor_name: string | null
          user_id: string
          weather: string | null
          work_done_fr: string | null
          worker_count: number | null
          worker_names: string | null
        }
        ComputedFields: never
        Insert: {
          chantier_id?: string | null
          client_id?: string | null
          client_signature_data?: string | null
          client_signature_token?: string
          client_signed_at?: string | null
          client_signer_name?: string | null
          created_at?: string
          created_at_timestamp?: string | null
          gps_address?: string | null
          gps_latitude?: number | null
          gps_longitude?: number | null
          hours_worked?: string | null
          id?: string
          materials_fr?: string | null
          observations_fr?: string | null
          pdf_url?: string | null
          report_date?: string | null
          report_number?: string | null
          sent_to_client_at?: string | null
          signed_pdf_url?: string | null
          status?: string
          submitted_by?: string | null
          submitted_by_name?: string | null
          supervisor_name?: string | null
          user_id: string
          weather?: string | null
          work_done_fr?: string | null
          worker_count?: number | null
          worker_names?: string | null
        }
        Update: {
          chantier_id?: string | null
          client_id?: string | null
          client_signature_data?: string | null
          client_signature_token?: string
          client_signed_at?: string | null
          client_signer_name?: string | null
          created_at?: string
          created_at_timestamp?: string | null
          gps_address?: string | null
          gps_latitude?: number | null
          gps_longitude?: number | null
          hours_worked?: string | null
          id?: string
          materials_fr?: string | null
          observations_fr?: string | null
          pdf_url?: string | null
          report_date?: string | null
          report_number?: string | null
          sent_to_client_at?: string | null
          signed_pdf_url?: string | null
          status?: string
          submitted_by?: string | null
          submitted_by_name?: string | null
          supervisor_name?: string | null
          user_id?: string
          weather?: string | null
          work_done_fr?: string | null
          worker_count?: number | null
          worker_names?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chantier_reports_chantier_id_fkey"
            columns: ["chantier_id"]
            isOneToOne: false
            referencedRelation: "chantiers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chantier_reports_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      chantier_team_members: {
        Row: {
          chantier_id: string
          created_at: string
          id: string
          member_user_id: string
          patron_user_id: string
          role: string
        }
        ComputedFields: never
        Insert: {
          chantier_id: string
          created_at?: string
          id?: string
          member_user_id: string
          patron_user_id: string
          role?: string
        }
        Update: {
          chantier_id?: string
          created_at?: string
          id?: string
          member_user_id?: string
          patron_user_id?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "chantier_team_members_chantier_id_fkey"
            columns: ["chantier_id"]
            isOneToOne: false
            referencedRelation: "chantiers"
            referencedColumns: ["id"]
          },
        ]
      }
      chantiers: {
        Row: {
          budget: number | null
          client_id: string
          created_at: string
          id: string
          insurance_notes: string | null
          name: string
          reference_number: string | null
          site_address: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          budget?: number | null
          client_id: string
          created_at?: string
          id?: string
          insurance_notes?: string | null
          name: string
          reference_number?: string | null
          site_address?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          budget?: number | null
          client_id?: string
          created_at?: string
          id?: string
          insurance_notes?: string | null
          name?: string
          reference_number?: string | null
          site_address?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chantiers_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          address: string | null
          city: string | null
          client_type: string
          company_name: string | null
          contact_email: string | null
          contact_name: string | null
          contact_phone: string | null
          created_at: string
          id: string
          is_b2b: boolean
          name: string
          postal_code: string | null
          siren: string | null
          siret: string | null
          street: string | null
          tva_number: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          city?: string | null
          client_type?: string
          company_name?: string | null
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          id?: string
          is_b2b?: boolean
          name: string
          postal_code?: string | null
          siren?: string | null
          siret?: string | null
          street?: string | null
          tva_number?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          address?: string | null
          city?: string | null
          client_type?: string
          company_name?: string | null
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          id?: string
          is_b2b?: boolean
          name?: string
          postal_code?: string | null
          siren?: string | null
          siret?: string | null
          street?: string | null
          tva_number?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      creation_progress: {
        Row: {
          completed: boolean
          completed_at: string | null
          created_at: string
          id: string
          notes: string | null
          step_key: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed?: boolean
          completed_at?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          step_key: string
          updated_at?: string
          user_id: string
        }
        Update: {
          completed?: boolean
          completed_at?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          step_key?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      document_counters: {
        Row: {
          document_type: string
          id: string
          last_number: number
          updated_at: string
          user_id: string
          year: number
        }
        ComputedFields: never
        Insert: {
          document_type: string
          id?: string
          last_number?: number
          updated_at?: string
          user_id: string
          year: number
        }
        Update: {
          document_type?: string
          id?: string
          last_number?: number
          updated_at?: string
          user_id?: string
          year?: number
        }
        Relationships: []
      }
      documents: {
        Row: {
          amount: number | null
          created_at: string
          id: string
          nom_fichier: string
          numero: string | null
          pdf_url: string
          status: string | null
          storage_path: string
          taille_kb: number
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          created_at?: string
          id?: string
          nom_fichier: string
          numero?: string | null
          pdf_url: string
          status?: string | null
          storage_path: string
          taille_kb?: number
          type: string
          user_id?: string
        }
        Update: {
          amount?: number | null
          created_at?: string
          id?: string
          nom_fichier?: string
          numero?: string | null
          pdf_url?: string
          status?: string | null
          storage_path?: string
          taille_kb?: number
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      documents_comptables: {
        Row: {
          chantier_id: string | null
          client_address: string | null
          client_name: string
          converted_to_invoice: boolean
          created_at: string
          document_data: NonNullable<Json>
          document_number: string
          document_type: string
          facturx_url: string | null
          id: string
          linked_invoice_id: string | null
          nature_operation: string | null
          payment_status: string
          pdf_url: string | null
          sent_to_accountant_at: string | null
          status: string
          subtotal_ht: number
          total_ttc: number
          tva_amount: number
          tva_exempt: boolean
          tva_rate: number
          updated_at: string
          user_id: string
          work_site_address: string | null
        }
        ComputedFields: never
        Insert: {
          chantier_id?: string | null
          client_address?: string | null
          client_name?: string
          converted_to_invoice?: boolean
          created_at?: string
          document_data?: NonNullable<Json>
          document_number: string
          document_type?: string
          facturx_url?: string | null
          id?: string
          linked_invoice_id?: string | null
          nature_operation?: string | null
          payment_status?: string
          pdf_url?: string | null
          sent_to_accountant_at?: string | null
          status?: string
          subtotal_ht?: number
          total_ttc?: number
          tva_amount?: number
          tva_exempt?: boolean
          tva_rate?: number
          updated_at?: string
          user_id?: string
          work_site_address?: string | null
        }
        Update: {
          chantier_id?: string | null
          client_address?: string | null
          client_name?: string
          converted_to_invoice?: boolean
          created_at?: string
          document_data?: NonNullable<Json>
          document_number?: string
          document_type?: string
          facturx_url?: string | null
          id?: string
          linked_invoice_id?: string | null
          nature_operation?: string | null
          payment_status?: string
          pdf_url?: string | null
          sent_to_accountant_at?: string | null
          status?: string
          subtotal_ht?: number
          total_ttc?: number
          tva_amount?: number
          tva_exempt?: boolean
          tva_rate?: number
          updated_at?: string
          user_id?: string
          work_site_address?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "documents_comptables_chantier_id_fkey"
            columns: ["chantier_id"]
            isOneToOne: false
            referencedRelation: "chantiers"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          amount: number
          amount_type: string | null
          category: string
          chantier_id: string | null
          client_id: string | null
          created_at: string
          document_id: string | null
          expense_date: string
          id: string
          notes: string | null
          receipt_url: string | null
          sent_to_accountant_at: string | null
          supplier_invoice_id: string | null
          title: string
          tva_amount: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          amount_type?: string | null
          category?: string
          chantier_id?: string | null
          client_id?: string | null
          created_at?: string
          document_id?: string | null
          expense_date?: string
          id?: string
          notes?: string | null
          receipt_url?: string | null
          sent_to_accountant_at?: string | null
          supplier_invoice_id?: string | null
          title: string
          tva_amount?: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          amount?: number
          amount_type?: string | null
          category?: string
          chantier_id?: string | null
          client_id?: string | null
          created_at?: string
          document_id?: string | null
          expense_date?: string
          id?: string
          notes?: string | null
          receipt_url?: string | null
          sent_to_accountant_at?: string | null
          supplier_invoice_id?: string | null
          title?: string
          tva_amount?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "expenses_chantier_id_fkey"
            columns: ["chantier_id"]
            isOneToOne: false
            referencedRelation: "chantiers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents_comptables"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_supplier_invoice_id_fkey"
            columns: ["supplier_invoice_id"]
            isOneToOne: false
            referencedRelation: "supplier_invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_access_log: {
        Row: {
          accessed_at: string
          action: string
          id: string
          token_id: string
        }
        ComputedFields: never
        Insert: {
          accessed_at?: string
          action: string
          id?: string
          token_id: string
        }
        Update: {
          accessed_at?: string
          action?: string
          id?: string
          token_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoice_access_log_token_id_fkey"
            columns: ["token_id"]
            isOneToOne: false
            referencedRelation: "invoice_tokens"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_drafts: {
        Row: {
          created_at: string
          document_type: string
          draft_data: NonNullable<Json>
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          document_type?: string
          draft_data?: NonNullable<Json>
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          document_type?: string
          draft_data?: NonNullable<Json>
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      invoice_tokens: {
        Row: {
          client_email: string
          created_at: string
          document_id: string
          downloaded_at: string | null
          expires_at: string
          id: string
          status: string
          token: string
          user_id: string
          viewed_at: string | null
        }
        ComputedFields: never
        Insert: {
          client_email: string
          created_at?: string
          document_id: string
          downloaded_at?: string | null
          expires_at: string
          id?: string
          status?: string
          token: string
          user_id: string
          viewed_at?: string | null
        }
        Update: {
          client_email?: string
          created_at?: string
          document_id?: string
          downloaded_at?: string | null
          expires_at?: string
          id?: string
          status?: string
          token?: string
          user_id?: string
          viewed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoice_tokens_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents_comptables"
            referencedColumns: ["id"]
          },
        ]
      }
      lessons: {
        Row: {
          audio_url: string | null
          category: Database["public"]["Enums"]["lesson_category"]
          content: NonNullable<Json>
          created_at: string
          display_order: number
          id: string
          is_published: boolean
          title_ar: string
          title_fr: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audio_url?: string | null
          category?: Database["public"]["Enums"]["lesson_category"]
          content?: NonNullable<Json>
          created_at?: string
          display_order?: number
          id?: string
          is_published?: boolean
          title_ar: string
          title_fr: string
          updated_at?: string
        }
        Update: {
          audio_url?: string | null
          category?: Database["public"]["Enums"]["lesson_category"]
          content?: NonNullable<Json>
          created_at?: string
          display_order?: number
          id?: string
          is_published?: boolean
          title_ar?: string
          title_fr?: string
          updated_at?: string
        }
        Relationships: []
      }
      milestone_invoices: {
        Row: {
          created_at: string
          devis_id: string
          devis_number: string
          facture_id: string | null
          facture_number: string | null
          id: string
          milestone_index: number
          milestone_label: string | null
          milestone_percent: number | null
          montant_ttc: number | null
          statut: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          devis_id: string
          devis_number: string
          facture_id?: string | null
          facture_number?: string | null
          id?: string
          milestone_index: number
          milestone_label?: string | null
          milestone_percent?: number | null
          montant_ttc?: number | null
          statut?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          devis_id?: string
          devis_number?: string
          facture_id?: string | null
          facture_number?: string | null
          id?: string
          milestone_index?: number
          milestone_label?: string | null
          milestone_percent?: number | null
          montant_ttc?: number | null
          statut?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      opportunite_annonces: {
        Row: {
          attachments: NonNullable<Json>
          created_at: string
          data: NonNullable<Json>
          departement: string | null
          description: string | null
          disponibilite: string | null
          favorites_count: number
          id: string
          photo_url: string | null
          published_at: string
          reference: string
          sector: string | null
          shares_count: number
          status: string
          title: string
          type: string
          updated_at: string
          user_id: string
          views_count: number
          ville: string | null
        }
        ComputedFields: never
        Insert: {
          attachments?: NonNullable<Json>
          created_at?: string
          data?: NonNullable<Json>
          departement?: string | null
          description?: string | null
          disponibilite?: string | null
          favorites_count?: number
          id?: string
          photo_url?: string | null
          published_at?: string
          reference?: string
          sector?: string | null
          shares_count?: number
          status?: string
          title: string
          type: string
          updated_at?: string
          user_id: string
          views_count?: number
          ville?: string | null
        }
        Update: {
          attachments?: NonNullable<Json>
          created_at?: string
          data?: NonNullable<Json>
          departement?: string | null
          description?: string | null
          disponibilite?: string | null
          favorites_count?: number
          id?: string
          photo_url?: string | null
          published_at?: string
          reference?: string
          sector?: string | null
          shares_count?: number
          status?: string
          title?: string
          type?: string
          updated_at?: string
          user_id?: string
          views_count?: number
          ville?: string | null
        }
        Relationships: []
      }
      opportunite_conversations: {
        Row: {
          annonce_id: string
          closed_by_moderation: boolean
          contact_user_id: string
          created_at: string
          id: string
          last_message_at: string
          owner_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          annonce_id: string
          closed_by_moderation?: boolean
          contact_user_id: string
          created_at?: string
          id?: string
          last_message_at?: string
          owner_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          annonce_id?: string
          closed_by_moderation?: boolean
          contact_user_id?: string
          created_at?: string
          id?: string
          last_message_at?: string
          owner_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "opportunite_conversations_annonce_id_fkey"
            columns: ["annonce_id"]
            isOneToOne: false
            referencedRelation: "opportunite_annonces"
            referencedColumns: ["id"]
          },
        ]
      }
      opportunite_favoris: {
        Row: {
          annonce_id: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          annonce_id: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          annonce_id?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "opportunite_favoris_annonce_id_fkey"
            columns: ["annonce_id"]
            isOneToOne: false
            referencedRelation: "opportunite_annonces"
            referencedColumns: ["id"]
          },
        ]
      }
      opportunite_messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          hidden_by_moderation: boolean
          id: string
          is_deleted: boolean
          read_at: string | null
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          hidden_by_moderation?: boolean
          id?: string
          is_deleted?: boolean
          read_at?: string | null
          sender_id: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          hidden_by_moderation?: boolean
          id?: string
          is_deleted?: boolean
          read_at?: string | null
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "opportunite_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "opportunite_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      opportunite_reference_counters: {
        Row: {
          last_number: number
          updated_at: string
          year: number
        }
        ComputedFields: never
        Insert: {
          last_number?: number
          updated_at?: string
          year: number
        }
        Update: {
          last_number?: number
          updated_at?: string
          year?: number
        }
        Relationships: []
      }
      opportunite_reports: {
        Row: {
          admin_notes: string | null
          annonce_id: string | null
          conversation_id: string | null
          created_at: string
          details: string | null
          id: string
          message_id: string | null
          reason: string
          report_type: string
          reported_user_id: string | null
          reporter_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          annonce_id?: string | null
          conversation_id?: string | null
          created_at?: string
          details?: string | null
          id?: string
          message_id?: string | null
          reason: string
          report_type: string
          reported_user_id?: string | null
          reporter_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Update: {
          admin_notes?: string | null
          annonce_id?: string | null
          conversation_id?: string | null
          created_at?: string
          details?: string | null
          id?: string
          message_id?: string | null
          reason?: string
          report_type?: string
          reported_user_id?: string | null
          reporter_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "opportunite_reports_annonce_id_fkey"
            columns: ["annonce_id"]
            isOneToOne: false
            referencedRelation: "opportunite_annonces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunite_reports_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "opportunite_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunite_reports_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "opportunite_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          accountant_email: string | null
          address: string | null
          artisan_signature_url: string | null
          assurance_geographic_coverage: string | null
          assurance_policy_number: string | null
          assureur_address: string | null
          assureur_name: string | null
          bic: string | null
          caf_number: string | null
          capital_social: string | null
          code_naf: string | null
          company_address: string | null
          company_name: string | null
          created_at: string
          credits_balance: number
          daily_message_count: number
          dialect: string
          email: string | null
          foreigner_number: string | null
          full_name: string | null
          header_image_url: string | null
          header_type: string | null
          iban: string | null
          id: string
          is_rate: number
          job: string | null
          last_message_date: string | null
          legal_footer: string | null
          legal_status: string | null
          logo_url: string | null
          numero_tva: string | null
          phone: string | null
          siret: string | null
          social_security: string | null
          stamp_url: string | null
          tva_exempt: boolean
          updated_at: string
          urssaf_rate: number
          user_id: string
          ville_immatriculation: string | null
        }
        ComputedFields: never
        Insert: {
          accountant_email?: string | null
          address?: string | null
          artisan_signature_url?: string | null
          assurance_geographic_coverage?: string | null
          assurance_policy_number?: string | null
          assureur_address?: string | null
          assureur_name?: string | null
          bic?: string | null
          caf_number?: string | null
          capital_social?: string | null
          code_naf?: string | null
          company_address?: string | null
          company_name?: string | null
          created_at?: string
          credits_balance?: number
          daily_message_count?: number
          dialect?: string
          email?: string | null
          foreigner_number?: string | null
          full_name?: string | null
          header_image_url?: string | null
          header_type?: string | null
          iban?: string | null
          id?: string
          is_rate?: number
          job?: string | null
          last_message_date?: string | null
          legal_footer?: string | null
          legal_status?: string | null
          logo_url?: string | null
          numero_tva?: string | null
          phone?: string | null
          siret?: string | null
          social_security?: string | null
          stamp_url?: string | null
          tva_exempt?: boolean
          updated_at?: string
          urssaf_rate?: number
          user_id: string
          ville_immatriculation?: string | null
        }
        Update: {
          accountant_email?: string | null
          address?: string | null
          artisan_signature_url?: string | null
          assurance_geographic_coverage?: string | null
          assurance_policy_number?: string | null
          assureur_address?: string | null
          assureur_name?: string | null
          bic?: string | null
          caf_number?: string | null
          capital_social?: string | null
          code_naf?: string | null
          company_address?: string | null
          company_name?: string | null
          created_at?: string
          credits_balance?: number
          daily_message_count?: number
          dialect?: string
          email?: string | null
          foreigner_number?: string | null
          full_name?: string | null
          header_image_url?: string | null
          header_type?: string | null
          iban?: string | null
          id?: string
          is_rate?: number
          job?: string | null
          last_message_date?: string | null
          legal_footer?: string | null
          legal_status?: string | null
          logo_url?: string | null
          numero_tva?: string | null
          phone?: string | null
          siret?: string | null
          social_security?: string | null
          stamp_url?: string | null
          tva_exempt?: boolean
          updated_at?: string
          urssaf_rate?: number
          user_id?: string
          ville_immatriculation?: string | null
        }
        Relationships: []
      }
      promo_metrics: {
        Row: {
          clicks: number
          created_at: string
          id: string
          promo_id: string
          updated_at: string
          views: number
        }
        ComputedFields: never
        Insert: {
          clicks?: number
          created_at?: string
          id?: string
          promo_id: string
          updated_at?: string
          views?: number
        }
        Update: {
          clicks?: number
          created_at?: string
          id?: string
          promo_id?: string
          updated_at?: string
          views?: number
        }
        Relationships: []
      }
      questions: {
        Row: {
          correct_answer: number
          created_at: string
          display_order: number
          explanation_ar: string | null
          id: string
          is_published: boolean
          lesson_id: string | null
          options: NonNullable<Json>
          question_ar: string
          question_fr: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          correct_answer?: number
          created_at?: string
          display_order?: number
          explanation_ar?: string | null
          id?: string
          is_published?: boolean
          lesson_id?: string | null
          options?: NonNullable<Json>
          question_ar: string
          question_fr: string
          updated_at?: string
        }
        Update: {
          correct_answer?: number
          created_at?: string
          display_order?: number
          explanation_ar?: string | null
          id?: string
          is_published?: boolean
          lesson_id?: string | null
          options?: NonNullable<Json>
          question_ar?: string
          question_fr?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "questions_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      request_files: {
        Row: {
          created_at: string
          file_name: string
          file_type: string
          file_url: string
          id: string
          request_id: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          file_type?: string
          file_url: string
          id?: string
          request_id: string
          uploaded_by: string
        }
        Update: {
          created_at?: string
          file_name?: string
          file_type?: string
          file_url?: string
          id?: string
          request_id?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "request_files_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "service_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      request_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          request_id: string
          sender_id: string
          sender_role: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          request_id: string
          sender_id: string
          sender_role?: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          request_id?: string
          sender_id?: string
          sender_role?: string
        }
        Relationships: [
          {
            foreignKeyName: "request_messages_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "service_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      service_requests: {
        Row: {
          ai_requirements: string | null
          created_at: string
          description: string
          id: string
          price_eur: number
          service_type: string
          specialist_notes: string | null
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ai_requirements?: string | null
          created_at?: string
          description: string
          id?: string
          price_eur?: number
          service_type?: string
          specialist_notes?: string | null
          status?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          ai_requirements?: string | null
          created_at?: string
          description?: string
          id?: string
          price_eur?: number
          service_type?: string
          specialist_notes?: string | null
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      signature_requests: {
        Row: {
          created_at: string
          document_id: string
          document_snapshot: NonNullable<Json>
          html_snapshot: string | null
          id: string
          signature_data: string | null
          signed_at: string | null
          signed_pdf_path: string | null
          signed_pdf_url: string | null
          signer_name: string | null
          status: string
          token: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          document_id: string
          document_snapshot?: NonNullable<Json>
          html_snapshot?: string | null
          id?: string
          signature_data?: string | null
          signed_at?: string | null
          signed_pdf_path?: string | null
          signed_pdf_url?: string | null
          signer_name?: string | null
          status?: string
          token?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          document_id?: string
          document_snapshot?: NonNullable<Json>
          html_snapshot?: string | null
          id?: string
          signature_data?: string | null
          signed_at?: string | null
          signed_pdf_path?: string | null
          signed_pdf_url?: string | null
          signer_name?: string | null
          status?: string
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      supplier_invoice_lines: {
        Row: {
          amount_ht: number
          category_code: string | null
          created_at: string
          description: string | null
          id: string
          supplier_invoice_id: string
        }
        ComputedFields: never
        Insert: {
          amount_ht?: number
          category_code?: string | null
          created_at?: string
          description?: string | null
          id?: string
          supplier_invoice_id: string
        }
        Update: {
          amount_ht?: number
          category_code?: string | null
          created_at?: string
          description?: string | null
          id?: string
          supplier_invoice_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_invoice_lines_supplier_invoice_id_fkey"
            columns: ["supplier_invoice_id"]
            isOneToOne: false
            referencedRelation: "supplier_invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_invoices: {
        Row: {
          amount_ht: number
          amount_ttc: number
          amount_tva: number
          chantier_id: string | null
          chorus_reference: string
          created_at: string
          factur_x_url: string | null
          id: string
          invoice_date: string
          invoice_number: string
          notes: string | null
          pdf_url: string | null
          source: string
          status: string
          supplier_id: string | null
          supplier_reference: string | null
          tva_rate: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_ht?: number
          amount_ttc?: number
          amount_tva?: number
          chantier_id?: string | null
          chorus_reference?: string
          created_at?: string
          factur_x_url?: string | null
          id?: string
          invoice_date: string
          invoice_number: string
          notes?: string | null
          pdf_url?: string | null
          source?: string
          status?: string
          supplier_id?: string | null
          supplier_reference?: string | null
          tva_rate?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_ht?: number
          amount_ttc?: number
          amount_tva?: number
          chantier_id?: string | null
          chorus_reference?: string
          created_at?: string
          factur_x_url?: string | null
          id?: string
          invoice_date?: string
          invoice_number?: string
          notes?: string | null
          pdf_url?: string | null
          source?: string
          status?: string
          supplier_id?: string | null
          supplier_reference?: string | null
          tva_rate?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_invoices_chantier_id_fkey"
            columns: ["chantier_id"]
            isOneToOne: false
            referencedRelation: "chantiers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_invoices_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          bic: string | null
          created_at: string
          email: string | null
          iban: string | null
          id: string
          name: string
          phone: string | null
          siret: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bic?: string | null
          created_at?: string
          email?: string | null
          iban?: string | null
          id?: string
          name: string
          phone?: string | null
          siret?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          bic?: string | null
          created_at?: string
          email?: string | null
          iban?: string | null
          id?: string
          name?: string
          phone?: string | null
          siret?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      support_tickets: {
        Row: {
          admin_reply: string | null
          created_at: string
          id: string
          message: string
          replied_at: string | null
          status: string
          user_email: string | null
          user_id: string
          user_siret: string | null
        }
        ComputedFields: never
        Insert: {
          admin_reply?: string | null
          created_at?: string
          id?: string
          message: string
          replied_at?: string | null
          status?: string
          user_email?: string | null
          user_id: string
          user_siret?: string | null
        }
        Update: {
          admin_reply?: string | null
          created_at?: string
          id?: string
          message?: string
          replied_at?: string | null
          status?: string
          user_email?: string | null
          user_id?: string
          user_siret?: string | null
        }
        Relationships: []
      }
      transactions: {
        Row: {
          created_at: string
          id: string
          is_bundle: boolean
          price_eur: number
          service_key: string
          service_name: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_bundle?: boolean
          price_eur: number
          service_key: string
          service_name: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_bundle?: boolean
          price_eur?: number
          service_key?: string
          service_name?: string
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      transfer_waitlist: {
        Row: {
          created_at: string
          email: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
        }
        Relationships: []
      }
      translation_history: {
        Row: {
          created_at: string
          id: string
          source_lang: string
          source_text: string
          target_lang: string
          translated_text: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          source_lang: string
          source_text: string
          target_lang: string
          translated_text: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          source_lang?: string
          source_text?: string
          target_lang?: string
          translated_text?: string
          user_id?: string
        }
        Relationships: []
      }
      user_activity_logs: {
        Row: {
          action: string
          created_at: string
          device_info: string | null
          duration_seconds: number | null
          id: string
          ip_address: string | null
          is_guest: boolean | null
          metadata: Json | null
          page: string
          session_id: string | null
          user_email: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action?: string
          created_at?: string
          device_info?: string | null
          duration_seconds?: number | null
          id?: string
          ip_address?: string | null
          is_guest?: boolean | null
          metadata?: Json | null
          page: string
          session_id?: string | null
          user_email?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          device_info?: string | null
          duration_seconds?: number | null
          id?: string
          ip_address?: string | null
          is_guest?: boolean | null
          metadata?: Json | null
          page?: string
          session_id?: string | null
          user_email?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      user_api_keys: {
        Row: {
          created_at: string
          encrypted_key: string
          id: string
          key_name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          encrypted_key: string
          id?: string
          key_name?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          encrypted_key?: string
          id?: string
          key_name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_feedback: {
        Row: {
          created_at: string
          id: string
          message: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string
          user_id?: string
        }
        Relationships: []
      }
      visit_logs: {
        Row: {
          created_at: string
          id: string
          section: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          section: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          section?: string
          user_id?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      admin_transactions_view: {
        Row: {
          created_at: string | null
          email: string | null
          full_name: string | null
          id: string | null
          is_bundle: boolean | null
          price_eur: number | null
          service_key: string | null
          service_name: string | null
          status: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      admin_user_list: {
        Row: {
          created_at: string | null
          credits_balance: number | null
          daily_message_count: number | null
          full_name: string | null
          id: string | null
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          credits_balance?: number | null
          daily_message_count?: number | null
          full_name?: string | null
          id?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          credits_balance?: number | null
          daily_message_count?: number | null
          full_name?: string | null
          id?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      accept_chantier_invitation: { Args: { _token: string }; Returns: Json }
      analysis_close_failed_document: {
        Args: {
          _attempts: number
          _job_id: string
          _reason: string
          _step: string
        }
        Returns: boolean
      }
      analysis_next_step: {
        Args: { _payload: Json; _results: Json }
        Returns: string
      }
      analysis_step_limit: {
        Args: { _kind: string; _step: string }
        Returns: number
      }
      begin_analysis_call: {
        Args: {
          _bytes: number
          _chars: number
          _job_id: string
          _model: string
          _owner: string
          _step: string
          _tokens: number
        }
        Returns: string
      }
      claim_analysis_job: {
        Args: { _job_id: string; _owner: string }
        Returns: {
          attempts: number
          created_at: string
          current_step: string
          documents: NonNullable<Json>
          error_message: string | null
          final_report: string | null
          id: string
          language: string
          payload: NonNullable<Json>
          progress: number
          status: string
          step_results: NonNullable<Json>
          updated_at: string
          user_id: string
          user_text: string | null
        }
        SetofOptions: {
          from: "*"
          to: "btp_analysis_jobs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      commit_analysis_step: {
        Args: {
          _current_step: string
          _final_report?: string
          _job_id: string
          _owner: string
          _progress: number
          _result: Json
          _status: string
          _step: string
        }
        Returns: boolean
      }
      fail_analysis_step: {
        Args: {
          _job_id: string
          _message: string
          _owner: string
          _terminal?: boolean
        }
        Returns: string
      }
      generate_opportunite_reference: {
        Args: { _year: number }
        Returns: string
      }
      get_analysis_worker_token: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_chantier_invitation: {
        Args: { _token: string }
        Returns: {
          chantier_id: string
          chantier_name: string
          expires_at: string
          id: string
          patron_user_id: string
          status: string
        }[]
      }
      get_chantier_report_by_token: {
        Args: { _token: string }
        Returns: {
          chantier_name: string
          client_name: string
          client_signed_at: string
          client_signer_name: string
          id: string
          pdf_url: string
          report_date: string
          report_number: string
          signed_pdf_url: string
          status: string
          submitted_by_name: string
          supervisor_name: string
        }[]
      }
      get_document_verification: {
        Args: { _document_id: string }
        Returns: {
          client_name: string
          company_logo_url: string
          company_name: string
          created_at: string
          document_number: string
          document_type: string
          id: string
          payment_status: string
          status: string
          total_ttc: number
        }[]
      }
      get_next_document_number: {
        Args: { _document_type: string; _user_id: string }
        Returns: string
      }
      get_next_supplier_invoice_number: {
        Args: { _user_id: string }
        Returns: string
      }
      get_signature_request_by_token: {
        Args: { _token: string }
        Returns: {
          created_at: string
          document_id: string
          document_snapshot: Json
          id: string
          signed_at: string
          signed_pdf_url: string
          signer_name: string
          status: string
        }[]
      }
      get_team_chantier_context: {
        Args: { _chantier_id: string }
        Returns: {
          chantier_id: string
          chantier_name: string
          client_address: string
          client_id: string
          client_name: string
          patron_company_address: string
          patron_company_name: string
          patron_logo_url: string
          patron_siret: string
          patron_user_id: string
          site_address: string
        }[]
      }
      heartbeat_analysis_job: {
        Args: { _job_id: string; _owner: string }
        Returns: boolean
      }
      increment_annonce_shares: {
        Args: { _annonce_id: string }
        Returns: undefined
      }
      increment_annonce_views: {
        Args: { _annonce_id: string }
        Returns: undefined
      }
      increment_promo_clicks: {
        Args: { p_promo_id: string }
        Returns: undefined
      }
      increment_promo_views: {
        Args: { p_promo_id: string }
        Returns: undefined
      }
      is_admin: { Args: { _user_id: string }; Returns: boolean }
      is_chantier_team_member: {
        Args: { _chantier_id: string; _user_id: string }
        Returns: boolean
      }
      record_analysis_call: {
        Args: {
          _call_id: string
          _duration_ms: number
          _http_status?: number
          _input_tokens?: number
          _output_tokens?: number
          _owner: string
          _provider_id?: string
          _status: string
        }
        Returns: boolean
      }
      requeue_stale_analysis_jobs: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      rerun_quote_lines: { Args: { _job_id: string }; Returns: boolean }
      resume_analysis_job: { Args: { _job_id: string }; Returns: boolean }
      save_chantier_report: { Args: { _payload: Json }; Returns: string }
      submit_chantier_report_signature: {
        Args: { _signature_data: string; _signer_name: string; _token: string }
        Returns: Json
      }
      submit_signature: {
        Args: { _signature_data: string; _signer_name: string; _token: string }
        Returns: Json
      }
    }
    Enums: {
      lesson_category:
        | "vie_quotidienne"
        | "vie_professionnelle"
        | "droits_devoirs"
        | "histoire_culture"
        | "valeurs_republicaines"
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
      lesson_category: [
        "vie_quotidienne",
        "vie_professionnelle",
        "droits_devoirs",
        "histoire_culture",
        "valeurs_republicaines",
      ],
    },
  },
} as const
