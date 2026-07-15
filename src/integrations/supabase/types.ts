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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      admin_settings: {
        Row: {
          adsense_client: string | null
          adsense_enabled: boolean
          adsense_position_channel: string
          adsense_position_home: string
          adsense_show_channel: boolean
          adsense_show_home: boolean
          adsense_slot_channel: string | null
          adsense_slot_home: string | null
          channels_enabled: boolean
          id: number
          max_file_mb: number
          updated_at: string
        }
        Insert: {
          adsense_client?: string | null
          adsense_enabled?: boolean
          adsense_position_channel?: string
          adsense_position_home?: string
          adsense_show_channel?: boolean
          adsense_show_home?: boolean
          adsense_slot_channel?: string | null
          adsense_slot_home?: string | null
          channels_enabled?: boolean
          id?: number
          max_file_mb?: number
          updated_at?: string
        }
        Update: {
          adsense_client?: string | null
          adsense_enabled?: boolean
          adsense_position_channel?: string
          adsense_position_home?: string
          adsense_show_channel?: boolean
          adsense_show_home?: boolean
          adsense_slot_channel?: string | null
          adsense_slot_home?: string | null
          channels_enabled?: boolean
          id?: number
          max_file_mb?: number
          updated_at?: string
        }
        Relationships: []
      }
      channels: {
        Row: {
          code: string
          created_at: string
          ended_at: string | null
          expires_at: string
          host_id: string | null
          host_token: string | null
          id: string
          receiver_id: string | null
          status: string
        }
        Insert: {
          code: string
          created_at?: string
          ended_at?: string | null
          expires_at?: string
          host_id?: string | null
          host_token?: string | null
          id?: string
          receiver_id?: string | null
          status?: string
        }
        Update: {
          code?: string
          created_at?: string
          ended_at?: string | null
          expires_at?: string
          host_id?: string | null
          host_token?: string | null
          id?: string
          receiver_id?: string | null
          status?: string
        }
        Relationships: []
      }
      event_logs: {
        Row: {
          actor: string | null
          channel_id: string | null
          code: string | null
          created_at: string
          detail: string | null
          event_type: string
          id: string
          status: string | null
        }
        Insert: {
          actor?: string | null
          channel_id?: string | null
          code?: string | null
          created_at?: string
          detail?: string | null
          event_type: string
          id?: string
          status?: string | null
        }
        Update: {
          actor?: string | null
          channel_id?: string | null
          code?: string | null
          created_at?: string
          detail?: string | null
          event_type?: string
          id?: string
          status?: string | null
        }
        Relationships: []
      }
      file_transfers: {
        Row: {
          channel_id: string
          checksum: string | null
          checksum_ok: boolean | null
          completed_at: string | null
          created_at: string
          filename: string
          id: string
          mime: string | null
          receiver_id: string | null
          sender_id: string | null
          size: number
          status: string
        }
        Insert: {
          channel_id: string
          checksum?: string | null
          checksum_ok?: boolean | null
          completed_at?: string | null
          created_at?: string
          filename: string
          id?: string
          mime?: string | null
          receiver_id?: string | null
          sender_id?: string | null
          size: number
          status?: string
        }
        Update: {
          channel_id?: string
          checksum?: string | null
          checksum_ok?: boolean | null
          completed_at?: string | null
          created_at?: string
          filename?: string
          id?: string
          mime?: string | null
          receiver_id?: string | null
          sender_id?: string | null
          size?: number
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "file_transfers_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "channels"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string | null
          id: string
        }
        Insert: {
          created_at?: string
          display_name?: string | null
          id: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      public_ad_settings: {
        Row: {
          adsense_client: string | null
          adsense_enabled: boolean | null
          adsense_slot_channel: string | null
          adsense_slot_home: string | null
          id: number | null
        }
        Insert: {
          adsense_client?: string | null
          adsense_enabled?: boolean | null
          adsense_slot_channel?: string | null
          adsense_slot_home?: string | null
          id?: number | null
        }
        Update: {
          adsense_client?: string | null
          adsense_enabled?: boolean | null
          adsense_slot_channel?: string | null
          adsense_slot_home?: string | null
          id?: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      find_channel_by_code: {
        Args: { _code: string }
        Returns: {
          code: string
          expires_at: string
          host_id: string
          id: string
          receiver_id: string
          status: string
        }[]
      }
      get_public_ad_settings: {
        Args: never
        Returns: {
          adsense_client: string
          adsense_enabled: boolean
          adsense_position_channel: string
          adsense_position_home: string
          adsense_show_channel: boolean
          adsense_show_home: boolean
          adsense_slot_channel: string
          adsense_slot_home: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "user"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      app_role: ["admin", "user"],
    },
  },
} as const
