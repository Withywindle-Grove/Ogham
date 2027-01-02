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
      earlier_rolls: {
        Row: {
          actor_event_id: string | null
          actor_id: string
          campaign_id: string
          class_index: number
          created_at: string
          created_by: string | null
          id: string
          kind: string
          level: number
          picks: Json
          undone: boolean
          updated_at: string
          version: number
        }
        Insert: {
          actor_event_id?: string | null
          actor_id: string
          campaign_id: string
          class_index?: number
          created_at?: string
          created_by?: string | null
          id?: string
          kind: string
          level: number
          picks?: Json
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Update: {
          actor_event_id?: string | null
          actor_id?: string
          campaign_id?: string
          class_index?: number
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          level?: number
          picks?: Json
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "earlier_rolls_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "earlier_rolls_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "earlier_rolls_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      grid_moves: {
        Row: {
          at_col: number
          at_row: number
          campaign_id: string
          clock_seconds: number
          created_at: string
          created_by: string | null
          explored: Json
          feet: number
          grid_id: string
          group_number: number
          id: string
          kind: string
          path: Json
          undone: boolean
          updated_at: string
          version: number
        }
        Insert: {
          at_col: number
          at_row: number
          campaign_id: string
          clock_seconds: number
          created_at?: string
          created_by?: string | null
          explored: Json
          feet: number
          grid_id: string
          group_number: number
          id?: string
          kind: string
          path: Json
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Update: {
          at_col?: number
          at_row?: number
          campaign_id?: string
          clock_seconds?: number
          created_at?: string
          created_by?: string | null
          explored?: Json
          feet?: number
          grid_id?: string
          group_number?: number
          id?: string
          kind?: string
          path?: Json
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "grid_moves_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grid_moves_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grid_moves_grid_id_fkey"
            columns: ["grid_id"]
            isOneToOne: false
            referencedRelation: "level_grids"
            referencedColumns: ["id"]
          },
        ]
      }
      grid_reveals: {
        Row: {
          campaign_id: string
          created_at: string
          created_by: string | null
          grid_id: string
          hidden: boolean
          id: string
          label: string | null
          squares: Json | null
          undone: boolean
          updated_at: string
          version: number
          whole: boolean
        }
        Insert: {
          campaign_id: string
          created_at?: string
          created_by?: string | null
          grid_id: string
          hidden?: boolean
          id?: string
          label?: string | null
          squares?: Json | null
          undone?: boolean
          updated_at?: string
          version?: number
          whole?: boolean
        }
        Update: {
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          grid_id?: string
          hidden?: boolean
          id?: string
          label?: string | null
          squares?: Json | null
          undone?: boolean
          updated_at?: string
          version?: number
          whole?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "grid_reveals_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grid_reveals_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grid_reveals_grid_id_fkey"
            columns: ["grid_id"]
            isOneToOne: false
            referencedRelation: "level_grids"
            referencedColumns: ["id"]
          },
        ]
      }
      level_grid_views: {
        Row: {
          asset_id: string | null
          campaign_id: string
          created_at: string
          created_by: string | null
          grid_id: string
          group_number: number
          id: string
          undone: boolean
          updated_at: string
          version: number
        }
        Insert: {
          asset_id?: string | null
          campaign_id: string
          created_at?: string
          created_by?: string | null
          grid_id: string
          group_number: number
          id?: string
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Update: {
          asset_id?: string | null
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          grid_id?: string
          group_number?: number
          id?: string
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "level_grid_views_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "level_grid_views_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "level_grid_views_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "level_grid_views_grid_id_fkey"
            columns: ["grid_id"]
            isOneToOne: false
            referencedRelation: "level_grids"
            referencedColumns: ["id"]
          },
        ]
      }
      level_grids: {
        Row: {
          asset_id: string | null
          campaign_id: string
          created_at: string
          created_by: string | null
          doors: Json
          feet: number
          height: number
          id: string
          pixels: number
          place_id: string
          replaced: boolean
          undone: boolean
          updated_at: string
          version: number
          view_asset_id: string | null
          walls: Json
          width: number
        }
        Insert: {
          asset_id?: string | null
          campaign_id: string
          created_at?: string
          created_by?: string | null
          doors?: Json
          feet: number
          height: number
          id?: string
          pixels: number
          place_id: string
          replaced?: boolean
          undone?: boolean
          updated_at?: string
          version?: number
          view_asset_id?: string | null
          walls?: Json
          width: number
        }
        Update: {
          asset_id?: string | null
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          doors?: Json
          feet?: number
          height?: number
          id?: string
          pixels?: number
          place_id?: string
          replaced?: boolean
          undone?: boolean
          updated_at?: string
          version?: number
          view_asset_id?: string | null
          walls?: Json
          width?: number
        }
        Relationships: [
          {
            foreignKeyName: "level_grids_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "level_grids_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "level_grids_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "level_grids_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "level_grids_view_asset_id_fkey"
            columns: ["view_asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_runs: {
        Row: {
          activity_id: string
          activity_name: string
          actor_ids: string[]
          campaign_id: string
          created_at: string
          created_by: string | null
          day: number | null
          expedition_id: string
          finder_id: string | null
          group_number: number
          id: string
          outcome: string
          rolls: Json
          spent: number
          travel_group_id: string | null
          undone: boolean
          updated_at: string
          version: number
          yield_line_id: string | null
          yield_name: string | null
          yield_qty: number
        }
        Insert: {
          activity_id: string
          activity_name: string
          actor_ids?: string[]
          campaign_id: string
          created_at?: string
          created_by?: string | null
          day?: number | null
          expedition_id: string
          finder_id?: string | null
          group_number: number
          id?: string
          outcome: string
          rolls?: Json
          spent?: number
          travel_group_id?: string | null
          undone?: boolean
          updated_at?: string
          version?: number
          yield_line_id?: string | null
          yield_name?: string | null
          yield_qty?: number
        }
        Update: {
          activity_id?: string
          activity_name?: string
          actor_ids?: string[]
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          day?: number | null
          expedition_id?: string
          finder_id?: string | null
          group_number?: number
          id?: string
          outcome?: string
          rolls?: Json
          spent?: number
          travel_group_id?: string | null
          undone?: boolean
          updated_at?: string
          version?: number
          yield_line_id?: string | null
          yield_name?: string | null
          yield_qty?: number
        }
        Relationships: [
          {
            foreignKeyName: "activity_runs_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_runs_campaign_id_group_number_fkey"
            columns: ["campaign_id", "group_number"]
            isOneToOne: false
            referencedRelation: "party_groups"
            referencedColumns: ["campaign_id", "number"]
          },
          {
            foreignKeyName: "activity_runs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_runs_expedition_id_fkey"
            columns: ["expedition_id"]
            isOneToOne: false
            referencedRelation: "expeditions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_runs_finder_id_fkey"
            columns: ["finder_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_runs_travel_group_id_fkey"
            columns: ["travel_group_id"]
            isOneToOne: false
            referencedRelation: "travel_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      actor_secrets: {
        Row: {
          actor_id: string
          created_at: string
          created_by: string | null
          gm_notes: string
          hp_current: number | null
          hp_max: number | null
          updated_at: string
        }
        Insert: {
          actor_id: string
          created_at?: string
          created_by?: string | null
          gm_notes?: string
          hp_current?: number | null
          hp_max?: number | null
          updated_at?: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          created_by?: string | null
          gm_notes?: string
          hp_current?: number | null
          hp_max?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "actor_secrets_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: true
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "actor_secrets_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      actors: {
        Row: {
          approval: string
          backstory: string
          bonus_hp: number | null
          bonus_hp_ends_at: number | null
          bonus_hp_source: Json | null
          bonus_hp_until_rest: boolean
          campaign_id: string
          carrying_treasure: boolean | null
          classes: Json
          company_id: string | null
          created_at: string
          created_by: string | null
          creation: Json
          edited_fields: string[]
          expertise: Json
          fields: Json
          hp_current: number | null
          hp_max: number | null
          id: string
          kind: string
          level: number
          name: string
          notes: string
          owner_type: string
          owner_user_id: string | null
          portrait_asset_id: string | null
          race_ref: string | null
          review_note: string
          review_sections: string[]
          spell_book: Json
          status: string
          updated_at: string
          weapon_skills: Json
        }
        Insert: {
          approval?: string
          backstory?: string
          bonus_hp?: number | null
          bonus_hp_ends_at?: number | null
          bonus_hp_source?: Json | null
          bonus_hp_until_rest?: boolean
          campaign_id: string
          carrying_treasure?: boolean | null
          classes?: Json
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          creation?: Json
          edited_fields?: string[]
          expertise?: Json
          fields?: Json
          hp_current?: number | null
          hp_max?: number | null
          id?: string
          kind: string
          level?: number
          name: string
          notes?: string
          owner_type: string
          owner_user_id?: string | null
          portrait_asset_id?: string | null
          race_ref?: string | null
          review_note?: string
          review_sections?: string[]
          spell_book?: Json
          status?: string
          updated_at?: string
          weapon_skills?: Json
        }
        Update: {
          approval?: string
          backstory?: string
          bonus_hp?: number | null
          bonus_hp_ends_at?: number | null
          bonus_hp_source?: Json | null
          bonus_hp_until_rest?: boolean
          campaign_id?: string
          carrying_treasure?: boolean | null
          classes?: Json
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          creation?: Json
          edited_fields?: string[]
          expertise?: Json
          fields?: Json
          hp_current?: number | null
          hp_max?: number | null
          id?: string
          kind?: string
          level?: number
          name?: string
          notes?: string
          owner_type?: string
          owner_user_id?: string | null
          portrait_asset_id?: string | null
          race_ref?: string | null
          review_note?: string
          review_sections?: string[]
          spell_book?: Json
          status?: string
          updated_at?: string
          weapon_skills?: Json
        }
        Relationships: [
          {
            foreignKeyName: "actors_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "actors_company_id_campaign_id_fkey"
            columns: ["company_id", "campaign_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id", "campaign_id"]
          },
          {
            foreignKeyName: "actors_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "actors_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "actors_portrait_asset_id_fkey"
            columns: ["portrait_asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
        ]
      }
      assets: {
        Row: {
          campaign_id: string
          created_at: string
          created_by: string | null
          id: string
          kind: string
          map_entry_id: string | null
          name: string
          revealed_at: string | null
          storage_path: string | null
          updated_at: string
          uploaded_by: string | null
          visibility: string
          visible_to: string[]
        }
        Insert: {
          campaign_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind: string
          map_entry_id?: string | null
          name?: string
          revealed_at?: string | null
          storage_path?: string | null
          updated_at?: string
          uploaded_by?: string | null
          visibility?: string
          visible_to?: string[]
        }
        Update: {
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          map_entry_id?: string | null
          name?: string
          revealed_at?: string | null
          storage_path?: string | null
          updated_at?: string
          uploaded_by?: string | null
          visibility?: string
          visible_to?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "assets_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assets_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assets_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      calls_seen: {
        Row: {
          campaign_id: string
          created_at: string
          id: string
          player_user_id: string | null
          seen_at: string
          send_id: string
          updated_at: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          id?: string
          player_user_id?: string | null
          seen_at?: string
          send_id: string
          updated_at?: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          id?: string
          player_user_id?: string | null
          seen_at?: string
          send_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "calls_seen_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calls_seen_player_user_id_fkey"
            columns: ["player_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calls_seen_send_id_fkey"
            columns: ["send_id"]
            isOneToOne: false
            referencedRelation: "hook_sends"
            referencedColumns: ["id"]
          },
        ]
      }
      camp_entries: {
        Row: {
          actor_id: string
          at: number
          camp_id: string
          campaign_id: string
          created_at: string
          created_by: string | null
          detail: Json
          food_kind: string | null
          food_name: string | null
          from_pot: boolean
          group_number: number
          id: string
          kind: string
          line_id: string | null
          outcome: string | null
          qty: number
          seconds: number
          undone: boolean
          updated_at: string
          version: number
        }
        Insert: {
          actor_id: string
          at?: number
          camp_id: string
          campaign_id: string
          created_at?: string
          created_by?: string | null
          detail?: Json
          food_kind?: string | null
          food_name?: string | null
          from_pot?: boolean
          group_number: number
          id?: string
          kind: string
          line_id?: string | null
          outcome?: string | null
          qty?: number
          seconds?: number
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Update: {
          actor_id?: string
          at?: number
          camp_id?: string
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          detail?: Json
          food_kind?: string | null
          food_name?: string | null
          from_pot?: boolean
          group_number?: number
          id?: string
          kind?: string
          line_id?: string | null
          outcome?: string | null
          qty?: number
          seconds?: number
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "camp_entries_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "camp_entries_camp_id_fkey"
            columns: ["camp_id"]
            isOneToOne: false
            referencedRelation: "camps"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "camp_entries_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "camp_entries_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_clocks: {
        Row: {
          campaign_id: string
          created_at: string
          id: string
          seconds: number
          updated_at: string
          version: number
        }
        Insert: {
          campaign_id: string
          created_at?: string
          id?: string
          seconds?: number
          updated_at?: string
          version?: number
        }
        Update: {
          campaign_id?: string
          created_at?: string
          id?: string
          seconds?: number
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "campaign_clocks_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: true
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_pack_secrets: {
        Row: {
          campaign_id: string
          created_at: string
          created_by: string | null
          id: string
          overrides: Json
          updated_at: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          created_by?: string | null
          id: string
          overrides?: Json
          updated_at?: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          overrides?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_pack_secrets_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_pack_secrets_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_pack_secrets_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "campaign_packs"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_packs: {
        Row: {
          campaign_id: string
          created_at: string
          created_by: string | null
          id: string
          option_choices: Json
          overrides: Json
          pack_id: string
          pack_name: string
          priority: number
          updated_at: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          option_choices?: Json
          overrides?: Json
          pack_id: string
          pack_name?: string
          priority?: number
          updated_at?: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          option_choices?: Json
          overrides?: Json
          pack_id?: string
          pack_name?: string
          priority?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_packs_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_packs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_packs_pack_id_fkey"
            columns: ["pack_id"]
            isOneToOne: false
            referencedRelation: "packs"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_rules_revs: {
        Row: {
          campaign_id: string
          known_rev: number
          seen_rev: number
        }
        Insert: {
          campaign_id: string
          known_rev?: number
          seen_rev?: number
        }
        Update: {
          campaign_id?: string
          known_rev?: number
          seen_rev?: number
        }
        Relationships: [
          {
            foreignKeyName: "campaign_rules_revs_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: true
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_timers: {
        Row: {
          campaign_id: string
          created_at: string
          ends_at: string | null
          id: string
          minutes: number
          paused_seconds: number | null
          updated_at: string
          vote_minutes: number
        }
        Insert: {
          campaign_id: string
          created_at?: string
          ends_at?: string | null
          id?: string
          minutes?: number
          paused_seconds?: number | null
          updated_at?: string
          vote_minutes?: number
        }
        Update: {
          campaign_id?: string
          created_at?: string
          ends_at?: string | null
          id?: string
          minutes?: number
          paused_seconds?: number | null
          updated_at?: string
          vote_minutes?: number
        }
        Relationships: [
          {
            foreignKeyName: "campaign_timers_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: true
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_ticks: {
        Row: {
          campaign_id: string
          id: number
          place_at: number
          rest_at: number
          tick: number
          user_id: string | null
        }
        Insert: {
          campaign_id: string
          id?: never
          place_at?: number
          rest_at?: number
          tick?: number
          user_id?: string | null
        }
        Update: {
          campaign_id?: string
          id?: never
          place_at?: number
          rest_at?: number
          tick?: number
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campaign_ticks_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_ticks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      campaigns: {
        Row: {
          active_night: boolean
          adventure_mode: string
          created_at: string
          created_by: string | null
          id: string
          mode: string
          name: string
          out_day: boolean
          retired_at: string | null
          season_not_now_at: string | null
          settings: Json
          sigil_asset_id: string | null
          updated_at: string
        }
        Insert: {
          active_night?: boolean
          adventure_mode?: string
          created_at?: string
          created_by?: string | null
          id?: string
          mode?: string
          name: string
          out_day?: boolean
          retired_at?: string | null
          season_not_now_at?: string | null
          settings?: Json
          sigil_asset_id?: string | null
          updated_at?: string
        }
        Update: {
          active_night?: boolean
          adventure_mode?: string
          created_at?: string
          created_by?: string | null
          id?: string
          mode?: string
          name?: string
          out_day?: boolean
          retired_at?: string | null
          season_not_now_at?: string | null
          settings?: Json
          sigil_asset_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaigns_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaigns_sigil_asset_id_fkey"
            columns: ["sigil_asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
        ]
      }
      camps: {
        Row: {
          applied_at: number | null
          campaign_id: string
          created_at: string
          created_by: string | null
          day: number
          expedition_id: string
          fire_name: string | null
          fire_type_id: string | null
          fuel_item: string | null
          group_number: number
          id: string
          quick: boolean
          undone: boolean
          updated_at: string
          version: number
        }
        Insert: {
          applied_at?: number | null
          campaign_id: string
          created_at?: string
          created_by?: string | null
          day: number
          expedition_id: string
          fire_name?: string | null
          fire_type_id?: string | null
          fuel_item?: string | null
          group_number: number
          id?: string
          quick?: boolean
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Update: {
          applied_at?: number | null
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          day?: number
          expedition_id?: string
          fire_name?: string | null
          fire_type_id?: string | null
          fuel_item?: string | null
          group_number?: number
          id?: string
          quick?: boolean
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "camps_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "camps_campaign_id_group_number_fkey"
            columns: ["campaign_id", "group_number"]
            isOneToOne: false
            referencedRelation: "party_groups"
            referencedColumns: ["campaign_id", "number"]
          },
          {
            foreignKeyName: "camps_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "camps_expedition_id_fkey"
            columns: ["expedition_id"]
            isOneToOne: false
            referencedRelation: "expeditions"
            referencedColumns: ["id"]
          },
        ]
      }
      carrier_loads: {
        Row: {
          actor_id: string
          campaign_id: string
          tier: string
          updated_at: string
        }
        Insert: {
          actor_id: string
          campaign_id: string
          tier: string
          updated_at?: string
        }
        Update: {
          actor_id?: string
          campaign_id?: string
          tier?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "carrier_loads_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: true
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "carrier_loads_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      character_alignments: {
        Row: {
          actor_id: string
          alignment: string
          campaign_id: string
          created_at: string
          owner_user_id: string | null
          updated_at: string
        }
        Insert: {
          actor_id: string
          alignment: string
          campaign_id: string
          created_at?: string
          owner_user_id?: string | null
          updated_at?: string
        }
        Update: {
          actor_id?: string
          alignment?: string
          campaign_id?: string
          created_at?: string
          owner_user_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "character_alignments_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: true
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "character_alignments_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "character_alignments_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      character_layouts: {
        Row: {
          actor_id: string
          campaign_id: string
          sections: Json
          updated_at: string
        }
        Insert: {
          actor_id: string
          campaign_id: string
          sections?: Json
          updated_at?: string
        }
        Update: {
          actor_id?: string
          campaign_id?: string
          sections?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "character_layouts_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: true
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "character_layouts_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      character_lights: {
        Row: {
          actor_id: string
          before_cast: Json | null
          burn_seconds: number | null
          campaign_id: string
          consumed: boolean
          created_at: string
          fuel_item: string | null
          full_seconds: number | null
          id: string
          keep_lit: boolean
          left_seconds: number | null
          line_id: string | null
          lit_at: number | null
          name: string
          out_at: number | null
          spell_id: string | null
          type_id: string | null
          updated_at: string
          version: number
          warn_seconds: number | null
        }
        Insert: {
          actor_id: string
          before_cast?: Json | null
          burn_seconds?: number | null
          campaign_id: string
          consumed?: boolean
          created_at?: string
          fuel_item?: string | null
          full_seconds?: number | null
          id?: string
          keep_lit?: boolean
          left_seconds?: number | null
          line_id?: string | null
          lit_at?: number | null
          name?: string
          out_at?: number | null
          spell_id?: string | null
          type_id?: string | null
          updated_at?: string
          version?: number
          warn_seconds?: number | null
        }
        Update: {
          actor_id?: string
          before_cast?: Json | null
          burn_seconds?: number | null
          campaign_id?: string
          consumed?: boolean
          created_at?: string
          fuel_item?: string | null
          full_seconds?: number | null
          id?: string
          keep_lit?: boolean
          left_seconds?: number | null
          line_id?: string | null
          lit_at?: number | null
          name?: string
          out_at?: number | null
          spell_id?: string | null
          type_id?: string | null
          updated_at?: string
          version?: number
          warn_seconds?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "character_lights_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: true
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "character_lights_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      character_play: {
        Row: {
          ac_override: number | null
          actor_id: string
          campaign_id: string
          chosen: Json | null
          form_id: string | null
          form_name: string | null
          pins: Json
          prepared: Json
          rested_once: boolean
          spells_cast: Json
          updated_at: string
          uses_spent: Json
        }
        Insert: {
          ac_override?: number | null
          actor_id: string
          campaign_id: string
          chosen?: Json | null
          form_id?: string | null
          form_name?: string | null
          pins?: Json
          prepared?: Json
          rested_once?: boolean
          spells_cast?: Json
          updated_at?: string
          uses_spent?: Json
        }
        Update: {
          ac_override?: number | null
          actor_id?: string
          campaign_id?: string
          chosen?: Json | null
          form_id?: string | null
          form_name?: string | null
          pins?: Json
          prepared?: Json
          rested_once?: boolean
          spells_cast?: Json
          updated_at?: string
          uses_spent?: Json
        }
        Relationships: [
          {
            foreignKeyName: "character_play_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: true
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "character_play_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      character_rests: {
        Row: {
          actor_id: string
          called_at: number | null
          called_by: string | null
          campaign_id: string
          chosen_at: number | null
          created_at: string
          id: string
          next_due: Json | null
          period_from: number | null
          pushed_on_at: number | null
          pushing_at: number | null
          rested_at: number | null
          updated_at: string
          version: number
        }
        Insert: {
          actor_id: string
          called_at?: number | null
          called_by?: string | null
          campaign_id: string
          chosen_at?: number | null
          created_at?: string
          id?: string
          next_due?: Json | null
          period_from?: number | null
          pushed_on_at?: number | null
          pushing_at?: number | null
          rested_at?: number | null
          updated_at?: string
          version?: number
        }
        Update: {
          actor_id?: string
          called_at?: number | null
          called_by?: string | null
          campaign_id?: string
          chosen_at?: number | null
          created_at?: string
          id?: string
          next_due?: Json | null
          period_from?: number | null
          pushed_on_at?: number | null
          pushing_at?: number | null
          rested_at?: number | null
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "character_rests_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: true
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "character_rests_called_by_fkey"
            columns: ["called_by"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "character_rests_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      character_settlements: {
        Row: {
          actor_id: string
          arrived_seconds: number
          campaign_id: string
          created_at: string
          created_by: string | null
          expedition_id: string | null
          id: string
          left_by: string | null
          named_by_move: boolean
          place_id: string
          spot: string | null
          undone: boolean
          updated_at: string
        }
        Insert: {
          actor_id: string
          arrived_seconds: number
          campaign_id: string
          created_at?: string
          created_by?: string | null
          expedition_id?: string | null
          id?: string
          left_by?: string | null
          named_by_move?: boolean
          place_id: string
          spot?: string | null
          undone?: boolean
          updated_at?: string
        }
        Update: {
          actor_id?: string
          arrived_seconds?: number
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          expedition_id?: string | null
          id?: string
          left_by?: string | null
          named_by_move?: boolean
          place_id?: string
          spot?: string | null
          undone?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "character_settlements_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "character_settlements_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "character_settlements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "character_settlements_expedition_id_fkey"
            columns: ["expedition_id"]
            isOneToOne: false
            referencedRelation: "expeditions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "character_settlements_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
      character_statuses: {
        Row: {
          actor_id: string
          campaign_id: string
          caster_id: string | null
          concentration_id: string | null
          condition_id: string | null
          created_at: string
          end_reason: string | null
          ended_at: number | null
          ended_for: string | null
          ends_at: number | null
          icon: string | null
          id: string
          length_figures: Json | null
          level: number | null
          levels: Json | null
          name: string
          note: string | null
          secret: boolean
          source: string
          stacking: boolean
          stacks: number
          started_at: number
          tone: string | null
          total_seconds: number | null
          undone: boolean
          unit: string | null
          until_rest: boolean
          updated_at: string
          version: number
        }
        Insert: {
          actor_id: string
          campaign_id: string
          caster_id?: string | null
          concentration_id?: string | null
          condition_id?: string | null
          created_at?: string
          end_reason?: string | null
          ended_at?: number | null
          ended_for?: string | null
          ends_at?: number | null
          icon?: string | null
          id?: string
          length_figures?: Json | null
          level?: number | null
          levels?: Json | null
          name: string
          note?: string | null
          secret?: boolean
          source?: string
          stacking?: boolean
          stacks?: number
          started_at?: number
          tone?: string | null
          total_seconds?: number | null
          undone?: boolean
          unit?: string | null
          until_rest?: boolean
          updated_at?: string
          version?: number
        }
        Update: {
          actor_id?: string
          campaign_id?: string
          caster_id?: string | null
          concentration_id?: string | null
          condition_id?: string | null
          created_at?: string
          end_reason?: string | null
          ended_at?: number | null
          ended_for?: string | null
          ends_at?: number | null
          icon?: string | null
          id?: string
          length_figures?: Json | null
          level?: number | null
          levels?: Json | null
          name?: string
          note?: string | null
          secret?: boolean
          source?: string
          stacking?: boolean
          stacks?: number
          started_at?: number
          tone?: string | null
          total_seconds?: number | null
          undone?: boolean
          unit?: string | null
          until_rest?: boolean
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "character_statuses_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "character_statuses_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      character_switches: {
        Row: {
          actor_id: string
          answered_at: string | null
          answered_by: string | null
          campaign_id: string
          created_at: string
          end_reason: string | null
          expedition_id: string
          id: string
          player_user_id: string | null
          status: string
          undone: boolean
          updated_at: string
          version: number
        }
        Insert: {
          actor_id: string
          answered_at?: string | null
          answered_by?: string | null
          campaign_id: string
          created_at?: string
          end_reason?: string | null
          expedition_id: string
          id?: string
          player_user_id?: string | null
          status?: string
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Update: {
          actor_id?: string
          answered_at?: string | null
          answered_by?: string | null
          campaign_id?: string
          created_at?: string
          end_reason?: string | null
          expedition_id?: string
          id?: string
          player_user_id?: string | null
          status?: string
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "character_switches_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "character_switches_answered_by_fkey"
            columns: ["answered_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "character_switches_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "character_switches_expedition_id_fkey"
            columns: ["expedition_id"]
            isOneToOne: false
            referencedRelation: "expeditions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "character_switches_player_user_id_fkey"
            columns: ["player_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      check_dismissals: {
        Row: {
          campaign_id: string
          check_key: string
          clock_seconds: number
          created_at: string
          created_by: string | null
          expedition_id: string | null
          id: string
          name: string
          undone: boolean
          updated_at: string
          version: number
        }
        Insert: {
          campaign_id: string
          check_key: string
          clock_seconds?: number
          created_at?: string
          created_by?: string | null
          expedition_id?: string | null
          id?: string
          name: string
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Update: {
          campaign_id?: string
          check_key?: string
          clock_seconds?: number
          created_at?: string
          created_by?: string | null
          expedition_id?: string | null
          id?: string
          name?: string
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "check_dismissals_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "check_dismissals_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "check_dismissals_expedition_id_fkey"
            columns: ["expedition_id"]
            isOneToOne: false
            referencedRelation: "expeditions"
            referencedColumns: ["id"]
          },
        ]
      }
      check_results: {
        Row: {
          at_seconds: number
          campaign_id: string
          check_key: string
          created_at: string
          created_by: string | null
          expedition_id: string | null
          id: string
          modifiers: Json
          name: string
          note: string | null
          outcome: string
          revealed: boolean
          revealed_by_hand: boolean
          roll: string | null
          row_text: string | null
          secret: boolean
          source: string
          table_id: string | null
          undone: boolean
          updated_at: string
          version: number
        }
        Insert: {
          at_seconds?: number
          campaign_id: string
          check_key: string
          created_at?: string
          created_by?: string | null
          expedition_id?: string | null
          id?: string
          modifiers?: Json
          name: string
          note?: string | null
          outcome: string
          revealed?: boolean
          revealed_by_hand?: boolean
          roll?: string | null
          row_text?: string | null
          secret?: boolean
          source?: string
          table_id?: string | null
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Update: {
          at_seconds?: number
          campaign_id?: string
          check_key?: string
          created_at?: string
          created_by?: string | null
          expedition_id?: string | null
          id?: string
          modifiers?: Json
          name?: string
          note?: string | null
          outcome?: string
          revealed?: boolean
          revealed_by_hand?: boolean
          roll?: string | null
          row_text?: string | null
          secret?: boolean
          source?: string
          table_id?: string | null
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "check_results_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "check_results_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "check_results_expedition_id_fkey"
            columns: ["expedition_id"]
            isOneToOne: false
            referencedRelation: "expeditions"
            referencedColumns: ["id"]
          },
        ]
      }
      check_reveals: {
        Row: {
          campaign_id: string
          check_result_id: string
          created_at: string
          id: string
          shown_at: string
          taken_back: boolean
          updated_at: string
          words: string
        }
        Insert: {
          campaign_id: string
          check_result_id: string
          created_at?: string
          id?: string
          shown_at?: string
          taken_back?: boolean
          updated_at?: string
          words: string
        }
        Update: {
          campaign_id?: string
          check_result_id?: string
          created_at?: string
          id?: string
          shown_at?: string
          taken_back?: boolean
          updated_at?: string
          words?: string
        }
        Relationships: [
          {
            foreignKeyName: "check_reveals_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "check_reveals_check_result_id_fkey"
            columns: ["check_result_id"]
            isOneToOne: false
            referencedRelation: "check_results"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          campaign_id: string
          created_at: string
          created_by: string | null
          founder_ids: string[]
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          created_by?: string | null
          founder_ids?: string[]
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          founder_ids?: string[]
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "companies_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "companies_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      company_invitations: {
        Row: {
          actor_id: string
          campaign_id: string
          company_id: string
          created_at: string
          created_by: string | null
          id: string
          kind: string
          status: string
          updated_at: string
        }
        Insert: {
          actor_id: string
          campaign_id: string
          company_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind: string
          status?: string
          updated_at?: string
        }
        Update: {
          actor_id?: string
          campaign_id?: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_invitations_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_invitations_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_invitations_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_invitations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      door_states: {
        Row: {
          campaign_id: string
          created_at: string
          created_by: string | null
          door_number: number | null
          grid_id: string | null
          id: string
          label: string | null
          pack_id: string | null
          route_entry_id: string | null
          state: string
          under: string | null
          undone: boolean
          updated_at: string
          version: number
        }
        Insert: {
          campaign_id: string
          created_at?: string
          created_by?: string | null
          door_number?: number | null
          grid_id?: string | null
          id?: string
          label?: string | null
          pack_id?: string | null
          route_entry_id?: string | null
          state: string
          under?: string | null
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Update: {
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          door_number?: number | null
          grid_id?: string | null
          id?: string
          label?: string | null
          pack_id?: string | null
          route_entry_id?: string | null
          state?: string
          under?: string | null
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "door_states_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "door_states_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "door_states_grid_id_fkey"
            columns: ["grid_id"]
            isOneToOne: false
            referencedRelation: "level_grids"
            referencedColumns: ["id"]
          },
        ]
      }
      group_sights: {
        Row: {
          campaign_id: string
          created_at: string
          created_by: string | null
          grid_id: string
          group_number: number | null
          id: string
          looks: Json
          rooms: Json
          undone: boolean
          updated_at: string
          version: number
        }
        Insert: {
          campaign_id: string
          created_at?: string
          created_by?: string | null
          grid_id: string
          group_number?: number | null
          id?: string
          looks?: Json
          rooms?: Json
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Update: {
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          grid_id?: string
          group_number?: number | null
          id?: string
          looks?: Json
          rooms?: Json
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "group_sights_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_sights_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_sights_grid_id_fkey"
            columns: ["grid_id"]
            isOneToOne: false
            referencedRelation: "level_grids"
            referencedColumns: ["id"]
          },
        ]
      }
      level_door_ties: {
        Row: {
          campaign_id: string
          grid_id: string
          pack_id: string | null
          shape: string | null
          ties: Json
          updated_at: string
          ways: Json
        }
        Insert: {
          campaign_id: string
          grid_id: string
          pack_id?: string | null
          shape?: string | null
          ties?: Json
          updated_at?: string
          ways?: Json
        }
        Update: {
          campaign_id?: string
          grid_id?: string
          pack_id?: string | null
          shape?: string | null
          ties?: Json
          updated_at?: string
          ways?: Json
        }
        Relationships: [
          {
            foreignKeyName: "level_door_ties_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "level_door_ties_grid_id_fkey"
            columns: ["grid_id"]
            isOneToOne: true
            referencedRelation: "level_grids"
            referencedColumns: ["id"]
          },
        ]
      }
      level_drawings: {
        Row: {
          campaign_id: string
          drawing: Json | null
          grid_id: string
          group_number: number
          updated_at: string
        }
        Insert: {
          campaign_id: string
          drawing?: Json | null
          grid_id: string
          group_number: number
          updated_at?: string
        }
        Update: {
          campaign_id?: string
          drawing?: Json | null
          grid_id?: string
          group_number?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "level_drawings_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "level_drawings_grid_id_fkey"
            columns: ["grid_id"]
            isOneToOne: false
            referencedRelation: "level_grids"
            referencedColumns: ["id"]
          },
        ]
      }
      encounter_answers: {
        Row: {
          answer: string | null
          campaign_id: string
          created_at: string
          created_by: string | null
          distance: number | null
          encounter_id: string
          group_number: number | null
          id: string
          kind: string
          other_name: string
          run: number
          undone: boolean
          unit: string | null
          updated_at: string
          version: number
        }
        Insert: {
          answer?: string | null
          campaign_id: string
          created_at?: string
          created_by?: string | null
          distance?: number | null
          encounter_id: string
          group_number?: number | null
          id?: string
          kind: string
          other_name: string
          run: number
          undone?: boolean
          unit?: string | null
          updated_at?: string
          version?: number
        }
        Update: {
          answer?: string | null
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          distance?: number | null
          encounter_id?: string
          group_number?: number | null
          id?: string
          kind?: string
          other_name?: string
          run?: number
          undone?: boolean
          unit?: string | null
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "encounter_answers_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encounter_answers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encounter_answers_encounter_id_fkey"
            columns: ["encounter_id"]
            isOneToOne: false
            referencedRelation: "waiting_encounters"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          actor_user_id: string | null
          after: Json | null
          audience: string
          before: Json | null
          campaign_id: string
          created_at: string
          fiat: boolean
          group_number: number | null
          group_user_ids: string[] | null
          id: string
          level: string
          owner_user_id: string | null
          reason: string | null
          request_id: string | null
          request_part: number | null
          reveal_at: string
          reverts_event_id: string | null
          seq: number
          target_id: string | null
          target_table: string
          type: string
        }
        Insert: {
          actor_user_id?: string | null
          after?: Json | null
          audience: string
          before?: Json | null
          campaign_id: string
          created_at?: string
          fiat?: boolean
          group_number?: number | null
          group_user_ids?: string[] | null
          id?: string
          level?: string
          owner_user_id?: string | null
          reason?: string | null
          request_id?: string | null
          request_part?: number | null
          reveal_at?: string
          reverts_event_id?: string | null
          seq?: never
          target_id?: string | null
          target_table: string
          type: string
        }
        Update: {
          actor_user_id?: string | null
          after?: Json | null
          audience?: string
          before?: Json | null
          campaign_id?: string
          created_at?: string
          fiat?: boolean
          group_number?: number | null
          group_user_ids?: string[] | null
          id?: string
          level?: string
          owner_user_id?: string | null
          reason?: string | null
          request_id?: string | null
          request_part?: number | null
          reveal_at?: string
          reverts_event_id?: string | null
          seq?: never
          target_id?: string | null
          target_table?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_reverts_event_id_fkey"
            columns: ["reverts_event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      expedition_places: {
        Row: {
          campaign_id: string
          created_at: string
          created_by: string | null
          expedition_id: string
          id: string
          mode: string
          name: string
          undone: boolean
          updated_at: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          created_by?: string | null
          expedition_id: string
          id?: string
          mode: string
          name: string
          undone?: boolean
          updated_at?: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          expedition_id?: string
          id?: string
          mode?: string
          name?: string
          undone?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "expedition_places_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expedition_places_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expedition_places_expedition_id_fkey"
            columns: ["expedition_id"]
            isOneToOne: true
            referencedRelation: "expeditions"
            referencedColumns: ["id"]
          },
        ]
      }
      expeditions: {
        Row: {
          campaign_id: string
          created_at: string
          ended_at: number | null
          ended_safe: boolean | null
          id: string
          mode: string
          safe_paths: boolean
          session_id: string | null
          started_at: number
          started_by: string | null
          steps_from: number | null
          summary: Json | null
          undone: boolean
          updated_at: string
          version: number
          who_went: string[]
        }
        Insert: {
          campaign_id: string
          created_at?: string
          ended_at?: number | null
          ended_safe?: boolean | null
          id?: string
          mode: string
          safe_paths?: boolean
          session_id?: string | null
          started_at?: number
          started_by?: string | null
          steps_from?: number | null
          summary?: Json | null
          undone?: boolean
          updated_at?: string
          version?: number
          who_went?: string[]
        }
        Update: {
          campaign_id?: string
          created_at?: string
          ended_at?: number | null
          ended_safe?: boolean | null
          id?: string
          mode?: string
          safe_paths?: boolean
          session_id?: string | null
          started_at?: number
          started_by?: string | null
          steps_from?: number | null
          summary?: Json | null
          undone?: boolean
          updated_at?: string
          version?: number
          who_went?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "expeditions_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expeditions_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expeditions_started_by_fkey"
            columns: ["started_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      exploration_choices: {
        Row: {
          campaign_id: string
          created_at: string
          created_by: string | null
          id: string
          outdoors: boolean | null
          over_mark: boolean
          place_id: string
          undone: boolean
          updated_at: string
          way: string | null
        }
        Insert: {
          campaign_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          outdoors?: boolean | null
          over_mark?: boolean
          place_id: string
          undone?: boolean
          updated_at?: string
          way?: string | null
        }
        Update: {
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          outdoors?: boolean | null
          over_mark?: boolean
          place_id?: string
          undone?: boolean
          updated_at?: string
          way?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exploration_choices_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exploration_choices_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exploration_choices_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
      field_definitions: {
        Row: {
          applies_to: string
          campaign_id: string
          choices: string[]
          created_at: string
          created_by: string | null
          field_group: string
          fill: string | null
          from_list: string | null
          hidden: boolean
          id: string
          key: string
          label: string
          required: boolean
          show_on_card: boolean
          sort_order: number
          type: string
          updated_at: string
        }
        Insert: {
          applies_to?: string
          campaign_id: string
          choices?: string[]
          created_at?: string
          created_by?: string | null
          field_group?: string
          fill?: string | null
          from_list?: string | null
          hidden?: boolean
          id?: string
          key: string
          label: string
          required?: boolean
          show_on_card?: boolean
          sort_order?: number
          type: string
          updated_at?: string
        }
        Update: {
          applies_to?: string
          campaign_id?: string
          choices?: string[]
          created_at?: string
          created_by?: string | null
          field_group?: string
          fill?: string | null
          from_list?: string | null
          hidden?: boolean
          id?: string
          key?: string
          label?: string
          required?: boolean
          show_on_card?: boolean
          sort_order?: number
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "field_definitions_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "field_definitions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      finds_seen: {
        Row: {
          actor_id: string
          campaign_id: string
          created_at: string
          id: string
          seen_at: string
          updated_at: string
        }
        Insert: {
          actor_id: string
          campaign_id: string
          created_at?: string
          id?: string
          seen_at?: string
          updated_at?: string
        }
        Update: {
          actor_id?: string
          campaign_id?: string
          created_at?: string
          id?: string
          seen_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "finds_seen_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: true
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finds_seen_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      given_levels: {
        Row: {
          actor_id: string
          campaign_id: string
          class_index: number
          created_at: string
          created_by: string | null
          id: string
          level: number
          reason: string
          undone: boolean
          updated_at: string
          version: number
        }
        Insert: {
          actor_id: string
          campaign_id: string
          class_index: number
          created_at?: string
          created_by?: string | null
          id?: string
          level: number
          reason: string
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Update: {
          actor_id?: string
          campaign_id?: string
          class_index?: number
          created_at?: string
          created_by?: string | null
          id?: string
          level?: number
          reason?: string
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "given_levels_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "given_levels_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "given_levels_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      gm_messages: {
        Row: {
          body: string
          burn: boolean
          campaign_id: string
          created_at: string
          created_by: string | null
          everyone: boolean
          id: string
          keep: boolean
          kind: string
          undone: boolean
          updated_at: string
        }
        Insert: {
          body: string
          burn?: boolean
          campaign_id: string
          created_at?: string
          created_by?: string | null
          everyone?: boolean
          id?: string
          keep?: boolean
          kind?: string
          undone?: boolean
          updated_at?: string
        }
        Update: {
          body?: string
          burn?: boolean
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          everyone?: boolean
          id?: string
          keep?: boolean
          kind?: string
          undone?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gm_messages_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gm_messages_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_lost: {
        Row: {
          attempts: number
          campaign_id: string
          created_at: string
          created_by: string | null
          expedition_id: string
          found_day: number | null
          group_number: number
          id: string
          note: string
          roll: string | null
          roll_by: string | null
          since_day: number
          undone: boolean
          updated_at: string
          version: number
        }
        Insert: {
          attempts?: number
          campaign_id: string
          created_at?: string
          created_by?: string | null
          expedition_id: string
          found_day?: number | null
          group_number: number
          id?: string
          note?: string
          roll?: string | null
          roll_by?: string | null
          since_day?: number
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Update: {
          attempts?: number
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          expedition_id?: string
          found_day?: number | null
          group_number?: number
          id?: string
          note?: string
          roll?: string | null
          roll_by?: string | null
          since_day?: number
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "group_lost_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_lost_campaign_id_group_number_fkey"
            columns: ["campaign_id", "group_number"]
            isOneToOne: false
            referencedRelation: "party_groups"
            referencedColumns: ["campaign_id", "number"]
          },
          {
            foreignKeyName: "group_lost_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_lost_expedition_id_fkey"
            columns: ["expedition_id"]
            isOneToOne: false
            referencedRelation: "expeditions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_lost_roll_by_fkey"
            columns: ["roll_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_place_signals: {
        Row: {
          campaign_id: string
          group_number: number
          tick: number
          updated_at: string
        }
        Insert: {
          campaign_id: string
          group_number: number
          tick?: number
          updated_at?: string
        }
        Update: {
          campaign_id?: string
          group_number?: number
          tick?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_place_signals_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_place_signals_campaign_id_group_number_fkey"
            columns: ["campaign_id", "group_number"]
            isOneToOne: true
            referencedRelation: "party_groups"
            referencedColumns: ["campaign_id", "number"]
          },
        ]
      }
      group_places: {
        Row: {
          came_at: string | null
          campaign_id: string
          created_at: string
          created_by: string | null
          expedition_id: string
          group_number: number
          id: string
          moved_on: boolean
          place_id: string | null
          shown: boolean
          town_shown_at: string | null
          undone: boolean
          updated_at: string
        }
        Insert: {
          came_at?: string | null
          campaign_id: string
          created_at?: string
          created_by?: string | null
          expedition_id: string
          group_number: number
          id?: string
          moved_on?: boolean
          place_id?: string | null
          shown?: boolean
          town_shown_at?: string | null
          undone?: boolean
          updated_at?: string
        }
        Update: {
          came_at?: string | null
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          expedition_id?: string
          group_number?: number
          id?: string
          moved_on?: boolean
          place_id?: string | null
          shown?: boolean
          town_shown_at?: string | null
          undone?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_places_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_places_campaign_id_group_number_fkey"
            columns: ["campaign_id", "group_number"]
            isOneToOne: false
            referencedRelation: "party_groups"
            referencedColumns: ["campaign_id", "number"]
          },
          {
            foreignKeyName: "group_places_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_places_expedition_id_fkey"
            columns: ["expedition_id"]
            isOneToOne: false
            referencedRelation: "expeditions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_places_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
      group_nights: {
        Row: {
          began_at: number
          broken: boolean
          campaign_id: string
          closed: string | null
          created_at: string
          created_by: string | null
          ends_at: number
          expedition_id: string
          group_number: number
          id: string
          undone: boolean
          updated_at: string
        }
        Insert: {
          began_at: number
          broken?: boolean
          campaign_id: string
          closed?: string | null
          created_at?: string
          created_by?: string | null
          ends_at: number
          expedition_id: string
          group_number: number
          id?: string
          undone?: boolean
          updated_at?: string
        }
        Update: {
          began_at?: number
          broken?: boolean
          campaign_id?: string
          closed?: string | null
          created_at?: string
          created_by?: string | null
          ends_at?: number
          expedition_id?: string
          group_number?: number
          id?: string
          undone?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_nights_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_nights_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_nights_expedition_id_fkey"
            columns: ["expedition_id"]
            isOneToOne: false
            referencedRelation: "expeditions"
            referencedColumns: ["id"]
          },
        ]
      }
      group_plans: {
        Row: {
          campaign_id: string
          created_at: string
          created_by: string | null
          from_move_id: string
          grid_id: string
          group_number: number
          id: string
          path: Json
          undone: boolean
          updated_at: string
          visit_id: string
          way: string | null
        }
        Insert: {
          campaign_id: string
          created_at?: string
          created_by?: string | null
          from_move_id: string
          grid_id: string
          group_number: number
          id?: string
          path: Json
          undone?: boolean
          updated_at?: string
          visit_id: string
          way?: string | null
        }
        Update: {
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          from_move_id?: string
          grid_id?: string
          group_number?: number
          id?: string
          path?: Json
          undone?: boolean
          updated_at?: string
          visit_id?: string
          way?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "group_plans_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_plans_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_plans_from_move_id_fkey"
            columns: ["from_move_id"]
            isOneToOne: false
            referencedRelation: "grid_moves"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_plans_grid_id_fkey"
            columns: ["grid_id"]
            isOneToOne: false
            referencedRelation: "level_grids"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_plans_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "group_places"
            referencedColumns: ["id"]
          },
        ]
      }
      hook_send_ends: {
        Row: {
          campaign_id: string
          created_at: string
          id: string
          send_id: string
          undone: boolean
          updated_at: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          id?: string
          send_id: string
          undone?: boolean
          updated_at?: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          id?: string
          send_id?: string
          undone?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hook_send_ends_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hook_send_ends_send_id_fkey"
            columns: ["send_id"]
            isOneToOne: false
            referencedRelation: "hook_sends"
            referencedColumns: ["id"]
          },
        ]
      }
      hook_send_givers: {
        Row: {
          campaign_id: string
          created_at: string
          name: string
          role: string
          send_id: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          name: string
          role?: string
          send_id: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          name?: string
          role?: string
          send_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hook_send_givers_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hook_send_givers_send_id_fkey"
            columns: ["send_id"]
            isOneToOne: true
            referencedRelation: "hook_sends"
            referencedColumns: ["id"]
          },
        ]
      }
      hook_send_places: {
        Row: {
          campaign_id: string
          created_at: string
          place_id: string
          send_id: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          place_id: string
          send_id: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          place_id?: string
          send_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hook_send_places_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hook_send_places_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hook_send_places_send_id_fkey"
            columns: ["send_id"]
            isOneToOne: true
            referencedRelation: "hook_sends"
            referencedColumns: ["id"]
          },
        ]
      }
      hook_sends: {
        Row: {
          actor_id: string | null
          body: string
          campaign_id: string
          clock_seconds: number
          created_at: string
          created_by: string | null
          hook_key: string
          id: string
          kind: string
          name: string
          pack_id: string
          pays: string
          player_user_id: string | null
          undone: boolean
          updated_at: string
          version: number
        }
        Insert: {
          actor_id?: string | null
          body: string
          campaign_id: string
          clock_seconds?: number
          created_at?: string
          created_by?: string | null
          hook_key: string
          id?: string
          kind?: string
          name: string
          pack_id: string
          pays?: string
          player_user_id?: string | null
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Update: {
          actor_id?: string | null
          body?: string
          campaign_id?: string
          clock_seconds?: number
          created_at?: string
          created_by?: string | null
          hook_key?: string
          id?: string
          kind?: string
          name?: string
          pack_id?: string
          pays?: string
          player_user_id?: string | null
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "hook_sends_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hook_sends_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hook_sends_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hook_sends_player_user_id_fkey"
            columns: ["player_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_line_secrets: {
        Row: {
          campaign_id: string
          charges: Json | null
          charges_total: number | null
          id: string
          kept: Json | null
          last_roll: string | null
          spent: boolean
          value: Json | null
        }
        Insert: {
          campaign_id: string
          charges?: Json | null
          charges_total?: number | null
          id: string
          kept?: Json | null
          last_roll?: string | null
          spent?: boolean
          value?: Json | null
        }
        Update: {
          campaign_id?: string
          charges?: Json | null
          charges_total?: number | null
          id?: string
          kept?: Json | null
          last_roll?: string | null
          spent?: boolean
          value?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_line_secrets_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_line_secrets_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "inventory_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_lines: {
        Row: {
          actor_id: string | null
          appears_as: string
          approval: string
          at_hand_hidden: boolean
          base_armour_id: string | null
          campaign_id: string
          category: string
          charges_hidden: boolean
          charges_left: number | null
          charges_used: number
          conditions: Json
          container_line_id: string | null
          cost: string
          created_at: string
          created_by: string | null
          equipped: boolean
          fuel_left_seconds: number | null
          given_to: string | null
          how_got: string
          id: string
          identified: boolean
          item_data: Json
          last_roll: string | null
          left_item_id: string | null
          library_entry_id: string | null
          location_id: string | null
          mode_id: string | null
          name: string
          needs_fuel: boolean
          notes: string
          noticed: string
          per_units: number
          pinned: boolean
          qty: number
          revealed_fields: string[]
          slots: number | null
          source_entry_id: string | null
          source_pack_id: string | null
          spent_shown: boolean
          stack: number
          updated_at: string
          version: number
          weight_coin: number | null
        }
        Insert: {
          actor_id?: string | null
          appears_as?: string
          approval?: string
          at_hand_hidden?: boolean
          base_armour_id?: string | null
          campaign_id: string
          category?: string
          charges_hidden?: boolean
          charges_left?: number | null
          charges_used?: number
          conditions?: Json
          container_line_id?: string | null
          cost?: string
          created_at?: string
          created_by?: string | null
          equipped?: boolean
          fuel_left_seconds?: number | null
          given_to?: string | null
          how_got: string
          id?: string
          identified?: boolean
          item_data?: Json
          last_roll?: string | null
          left_item_id?: string | null
          library_entry_id?: string | null
          location_id?: string | null
          mode_id?: string | null
          name: string
          needs_fuel?: boolean
          notes?: string
          noticed?: string
          per_units?: number
          pinned?: boolean
          qty?: number
          revealed_fields?: string[]
          slots?: number | null
          source_entry_id?: string | null
          source_pack_id?: string | null
          spent_shown?: boolean
          stack?: number
          updated_at?: string
          version?: number
          weight_coin?: number | null
        }
        Update: {
          actor_id?: string | null
          appears_as?: string
          approval?: string
          at_hand_hidden?: boolean
          base_armour_id?: string | null
          campaign_id?: string
          category?: string
          charges_hidden?: boolean
          charges_left?: number | null
          charges_used?: number
          conditions?: Json
          container_line_id?: string | null
          cost?: string
          created_at?: string
          created_by?: string | null
          equipped?: boolean
          fuel_left_seconds?: number | null
          given_to?: string | null
          how_got?: string
          id?: string
          identified?: boolean
          item_data?: Json
          last_roll?: string | null
          left_item_id?: string | null
          library_entry_id?: string | null
          location_id?: string | null
          mode_id?: string | null
          name?: string
          needs_fuel?: boolean
          notes?: string
          noticed?: string
          per_units?: number
          pinned?: boolean
          qty?: number
          revealed_fields?: string[]
          slots?: number | null
          source_entry_id?: string | null
          source_pack_id?: string | null
          spent_shown?: boolean
          stack?: number
          updated_at?: string
          version?: number
          weight_coin?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_lines_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_lines_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_lines_container_line_id_fkey"
            columns: ["container_line_id"]
            isOneToOne: false
            referencedRelation: "inventory_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_lines_left_item_id_fkey"
            columns: ["left_item_id"]
            isOneToOne: true
            referencedRelation: "town_left_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_lines_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      invites: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          campaign_id: string
          code: string
          created_at: string
          created_by: string | null
          email: string | null
          expires_at: string
          id: string
          invited_by: string | null
          status: string
          updated_at: string
        }
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          campaign_id: string
          code?: string
          created_at?: string
          created_by?: string | null
          email?: string | null
          expires_at?: string
          id?: string
          invited_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          campaign_id?: string
          code?: string
          created_at?: string
          created_by?: string | null
          email?: string | null
          expires_at?: string
          id?: string
          invited_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invites_accepted_by_fkey"
            columns: ["accepted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invites_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invites_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_shares: {
        Row: {
          body: Json | null
          campaign_id: string
          created_at: string
          created_by: string | null
          entry_id: string
          group_number: number
          heading: string
          id: string
          pack_id: string
          place_name: string
          section_at: number
          shared: boolean
          shared_clock: number
          undone: boolean
          updated_at: string
        }
        Insert: {
          body?: Json | null
          campaign_id: string
          created_at?: string
          created_by?: string | null
          entry_id: string
          group_number: number
          heading?: string
          id?: string
          pack_id: string
          place_name?: string
          section_at: number
          shared: boolean
          shared_clock?: number
          undone?: boolean
          updated_at?: string
        }
        Update: {
          body?: Json | null
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          entry_id?: string
          group_number?: number
          heading?: string
          id?: string
          pack_id?: string
          place_name?: string
          section_at?: number
          shared?: boolean
          shared_clock?: number
          undone?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_shares_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "knowledge_shares_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "knowledge_shares_pack_id_fkey"
            columns: ["pack_id"]
            isOneToOne: false
            referencedRelation: "packs"
            referencedColumns: ["id"]
          },
        ]
      }
      known_items: {
        Row: {
          campaign_id: string
          item_id: string
          known_rev: number
          known_since: string
          revealed_facts: Json
        }
        Insert: {
          campaign_id: string
          item_id: string
          known_rev?: number
          known_since?: string
          revealed_facts?: Json
        }
        Update: {
          campaign_id?: string
          item_id?: string
          known_rev?: number
          known_since?: string
          revealed_facts?: Json
        }
        Relationships: [
          {
            foreignKeyName: "known_items_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      level_ups: {
        Row: {
          actor_event_id: string | null
          actor_id: string
          campaign_id: string
          class_index: number
          created_at: string
          created_by: string | null
          hp_gain: number
          hp_roll: number | null
          id: string
          level: number
          mentor_id: string | null
          mentor_name: string | null
          picks: Json
          training_id: string | null
          undone: boolean
          updated_at: string
          version: number
        }
        Insert: {
          actor_event_id?: string | null
          actor_id: string
          campaign_id: string
          class_index: number
          created_at?: string
          created_by?: string | null
          hp_gain: number
          hp_roll?: number | null
          id?: string
          level: number
          mentor_id?: string | null
          mentor_name?: string | null
          picks?: Json
          training_id?: string | null
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Update: {
          actor_event_id?: string | null
          actor_id?: string
          campaign_id?: string
          class_index?: number
          created_at?: string
          created_by?: string | null
          hp_gain?: number
          hp_roll?: number | null
          id?: string
          level?: number
          mentor_id?: string | null
          mentor_name?: string | null
          picks?: Json
          training_id?: string | null
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "level_ups_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "level_ups_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "level_ups_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      library_entries: {
        Row: {
          data: Json
          id: string
          kind: string
          name: string
          pack_entry_id: string
          pack_id: string
          removed: boolean
        }
        Insert: {
          data?: Json
          id?: string
          kind: string
          name: string
          pack_entry_id: string
          pack_id: string
          removed?: boolean
        }
        Update: {
          data?: Json
          id?: string
          kind?: string
          name?: string
          pack_entry_id?: string
          pack_id?: string
          removed?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "library_entries_pack_id_fkey"
            columns: ["pack_id"]
            isOneToOne: false
            referencedRelation: "packs"
            referencedColumns: ["id"]
          },
        ]
      }
      library_entry_secrets: {
        Row: {
          data: Json
          id: string
          pack_id: string
        }
        Insert: {
          data?: Json
          id: string
          pack_id: string
        }
        Update: {
          data?: Json
          id?: string
          pack_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "library_entry_secrets_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "library_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "library_entry_secrets_pack_id_fkey"
            columns: ["pack_id"]
            isOneToOne: false
            referencedRelation: "packs"
            referencedColumns: ["id"]
          },
        ]
      }
      lifestyle_days: {
        Row: {
          actor_id: string
          at_seconds: number
          campaign_id: string
          created_at: string
          created_by: string | null
          id: string
          name: string
          price: Json | null
          room_id: string | null
          town_id: string
          undone: boolean
          updated_at: string
          way: string
          what: string
        }
        Insert: {
          actor_id: string
          at_seconds: number
          campaign_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          price?: Json | null
          room_id?: string | null
          town_id: string
          undone?: boolean
          updated_at?: string
          way: string
          what: string
        }
        Update: {
          actor_id?: string
          at_seconds?: number
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          price?: Json | null
          room_id?: string | null
          town_id?: string
          undone?: boolean
          updated_at?: string
          way?: string
          what?: string
        }
        Relationships: [
          {
            foreignKeyName: "lifestyle_days_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lifestyle_days_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lifestyle_days_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lifestyle_days_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "town_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lifestyle_days_town_id_fkey"
            columns: ["town_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
      town_leavings: {
        Row: {
          actor_id: string
          answers: string | null
          campaign_id: string
          created_at: string
          created_by: string | null
          expedition_id: string
          id: string
          left_seconds: number
          nights: number | null
          paid: Json | null
          room_id: string | null
          town_id: string
          undone: boolean
          until_seconds: number | null
          updated_at: string
        }
        Insert: {
          actor_id: string
          answers?: string | null
          campaign_id: string
          created_at?: string
          created_by?: string | null
          expedition_id: string
          id?: string
          left_seconds: number
          nights?: number | null
          paid?: Json | null
          room_id?: string | null
          town_id: string
          undone?: boolean
          until_seconds?: number | null
          updated_at?: string
        }
        Update: {
          actor_id?: string
          answers?: string | null
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          expedition_id?: string
          id?: string
          left_seconds?: number
          nights?: number | null
          paid?: Json | null
          room_id?: string | null
          town_id?: string
          undone?: boolean
          until_seconds?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "town_leavings_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_leavings_answers_fkey"
            columns: ["answers"]
            isOneToOne: false
            referencedRelation: "town_leavings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_leavings_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_leavings_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_leavings_expedition_id_fkey"
            columns: ["expedition_id"]
            isOneToOne: false
            referencedRelation: "expeditions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_leavings_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "town_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_leavings_town_id_fkey"
            columns: ["town_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
      town_rest_gains: {
        Row: {
          actor_id: string
          at_seconds: number
          campaign_id: string
          created_at: string
          created_by: string | null
          heal: Json | null
          id: string
          prepared: boolean
          rest_id: string
          town_id: string
          undone: boolean
          updated_at: string
          used: boolean
          what: string
        }
        Insert: {
          actor_id: string
          at_seconds: number
          campaign_id: string
          created_at?: string
          created_by?: string | null
          heal?: Json | null
          id?: string
          prepared?: boolean
          rest_id: string
          town_id: string
          undone?: boolean
          updated_at?: string
          used?: boolean
          what: string
        }
        Update: {
          actor_id?: string
          at_seconds?: number
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          heal?: Json | null
          id?: string
          prepared?: boolean
          rest_id?: string
          town_id?: string
          undone?: boolean
          updated_at?: string
          used?: boolean
          what?: string
        }
        Relationships: [
          {
            foreignKeyName: "town_rest_gains_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_rest_gains_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_rest_gains_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_rest_gains_rest_id_fkey"
            columns: ["rest_id"]
            isOneToOne: false
            referencedRelation: "town_rests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_rest_gains_town_id_fkey"
            columns: ["town_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
      town_rests: {
        Row: {
          actor_id: string
          began_seconds: number
          campaign_id: string
          created_at: string
          created_by: string | null
          ended_by: string | null
          ended_seconds: number | null
          ends_seconds: number | null
          id: string
          kind: string
          town_id: string
          undone: boolean
          updated_at: string
        }
        Insert: {
          actor_id: string
          began_seconds: number
          campaign_id: string
          created_at?: string
          created_by?: string | null
          ended_by?: string | null
          ended_seconds?: number | null
          ends_seconds?: number | null
          id?: string
          kind: string
          town_id: string
          undone?: boolean
          updated_at?: string
        }
        Update: {
          actor_id?: string
          began_seconds?: number
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          ended_by?: string | null
          ended_seconds?: number | null
          ends_seconds?: number | null
          id?: string
          kind?: string
          town_id?: string
          undone?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "town_rests_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_rests_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_rests_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_rests_town_id_fkey"
            columns: ["town_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
      lifestyle_picks: {
        Row: {
          actor_id: string
          campaign_id: string
          created_at: string
          created_by: string | null
          ended_seconds: number | null
          id: string
          name: string
          picked_seconds: number
          undone: boolean
          updated_at: string
          way: string
        }
        Insert: {
          actor_id: string
          campaign_id: string
          created_at?: string
          created_by?: string | null
          ended_seconds?: number | null
          id?: string
          name: string
          picked_seconds: number
          undone?: boolean
          updated_at?: string
          way: string
        }
        Update: {
          actor_id?: string
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          ended_seconds?: number | null
          id?: string
          name?: string
          picked_seconds?: number
          undone?: boolean
          updated_at?: string
          way?: string
        }
        Relationships: [
          {
            foreignKeyName: "lifestyle_picks_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lifestyle_picks_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lifestyle_picks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      locations: {
        Row: {
          campaign_id: string
          created_at: string
          id: string
          kind: string
          name: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          id?: string
          kind: string
          name: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          id?: string
          kind?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "locations_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      logged_commands: {
        Row: {
          gm_only: boolean
          level: string
          name: string
        }
        Insert: {
          gm_only?: boolean
          level?: string
          name: string
        }
        Update: {
          gm_only?: boolean
          level?: string
          name?: string
        }
        Relationships: []
      }
      marching_orders: {
        Row: {
          campaign_id: string
          created_at: string
          group_number: number
          id: string
          last_preset: string | null
          locked: boolean
          presets: Json
          rows: Json
          updated_at: string
          version: number
        }
        Insert: {
          campaign_id: string
          created_at?: string
          group_number?: number
          id?: string
          last_preset?: string | null
          locked?: boolean
          presets?: Json
          rows?: Json
          updated_at?: string
          version?: number
        }
        Update: {
          campaign_id?: string
          created_at?: string
          group_number?: number
          id?: string
          last_preset?: string | null
          locked?: boolean
          presets?: Json
          rows?: Json
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "marching_orders_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marching_orders_group"
            columns: ["campaign_id", "group_number"]
            isOneToOne: true
            referencedRelation: "party_groups"
            referencedColumns: ["campaign_id", "number"]
          },
        ]
      }
      members: {
        Row: {
          active_actor_id: string | null
          base_role: string
          campaign_id: string
          created_at: string
          created_by: string | null
          id: string
          joined_at: string
          updated_at: string
          user_id: string
        }
        Insert: {
          active_actor_id?: string | null
          base_role: string
          campaign_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          joined_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          active_actor_id?: string | null
          base_role?: string
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          joined_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "members_active_actor_id_fkey"
            columns: ["active_actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "members_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "members_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      mentors: {
        Row: {
          actor_id: string | null
          campaign_id: string
          classes: Json
          created_at: string
          created_by: string | null
          entry_id: string | null
          from_pack: boolean
          id: string
          level: number
          marked: boolean
          name: string
          pack_id: string | null
          place: string
          shown: boolean
          trains_to: number | null
          undone: boolean
          updated_at: string
          version: number
        }
        Insert: {
          actor_id?: string | null
          campaign_id: string
          classes: Json
          created_at?: string
          created_by?: string | null
          entry_id?: string | null
          from_pack?: boolean
          id?: string
          level: number
          marked?: boolean
          name: string
          pack_id?: string | null
          place?: string
          shown?: boolean
          trains_to?: number | null
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Update: {
          actor_id?: string | null
          campaign_id?: string
          classes?: Json
          created_at?: string
          created_by?: string | null
          entry_id?: string | null
          from_pack?: boolean
          id?: string
          level?: number
          marked?: boolean
          name?: string
          pack_id?: string | null
          place?: string
          shown?: boolean
          trains_to?: number | null
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "mentors_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mentors_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mentors_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mentors_pack_id_fkey"
            columns: ["pack_id"]
            isOneToOne: false
            referencedRelation: "packs"
            referencedColumns: ["id"]
          },
        ]
      }
      message_recipients: {
        Row: {
          actor_id: string
          campaign_id: string
          closed_at: string | null
          created_at: string
          id: string
          message_id: string
          undone: boolean
          updated_at: string
          user_id: string | null
        }
        Insert: {
          actor_id: string
          campaign_id: string
          closed_at?: string | null
          created_at?: string
          id?: string
          message_id: string
          undone?: boolean
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          actor_id?: string
          campaign_id?: string
          closed_at?: string | null
          created_at?: string
          id?: string
          message_id?: string
          undone?: boolean
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "message_recipients_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_recipients_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_recipients_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "gm_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_recipients_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          actor_id: string
          attachment_name: string | null
          attachment_size: number | null
          attachment_type: string | null
          body: string
          campaign_id: string
          created_at: string
          disappears: boolean
          from_gm: boolean
          id: string
          player_user_id: string | null
          read_at: string | null
          sender_user_id: string | null
          undone: boolean
          updated_at: string
        }
        Insert: {
          actor_id: string
          attachment_name?: string | null
          attachment_size?: number | null
          attachment_type?: string | null
          body?: string
          campaign_id: string
          created_at?: string
          disappears?: boolean
          from_gm: boolean
          id?: string
          player_user_id?: string | null
          read_at?: string | null
          sender_user_id?: string | null
          undone?: boolean
          updated_at?: string
        }
        Update: {
          actor_id?: string
          attachment_name?: string | null
          attachment_size?: number | null
          attachment_type?: string | null
          body?: string
          campaign_id?: string
          created_at?: string
          disappears?: boolean
          from_gm?: boolean
          id?: string
          player_user_id?: string | null
          read_at?: string | null
          sender_user_id?: string | null
          undone?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_player_user_id_fkey"
            columns: ["player_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_user_id_fkey"
            columns: ["sender_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notes: {
        Row: {
          about_actor_id: string | null
          annotates_event_id: string | null
          audience: string
          campaign_id: string
          created_at: string
          created_by: string | null
          group_user_ids: string[] | null
          id: string
          owner_user_id: string | null
          reveal_at: string
          text: string
          updated_at: string
        }
        Insert: {
          about_actor_id?: string | null
          annotates_event_id?: string | null
          audience?: string
          campaign_id: string
          created_at?: string
          created_by?: string | null
          group_user_ids?: string[] | null
          id?: string
          owner_user_id?: string | null
          reveal_at?: string
          text: string
          updated_at?: string
        }
        Update: {
          about_actor_id?: string | null
          annotates_event_id?: string | null
          audience?: string
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          group_user_ids?: string[] | null
          id?: string
          owner_user_id?: string | null
          reveal_at?: string
          text?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notes_about_actor_id_fkey"
            columns: ["about_actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notes_annotates_event_id_fkey"
            columns: ["annotates_event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notes_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      packs: {
        Row: {
          campaign_id: string | null
          content_rev: number
          created_at: string
          created_by: string | null
          extra_meta: Json
          format_version: number
          id: string
          kind: string
          name: string
          notes: string
          owner_user_id: string | null
          source: string
          updated_at: string
          version: string
        }
        Insert: {
          campaign_id?: string | null
          content_rev?: number
          created_at?: string
          created_by?: string | null
          extra_meta?: Json
          format_version?: number
          id?: string
          kind?: string
          name: string
          notes?: string
          owner_user_id?: string | null
          source?: string
          updated_at?: string
          version?: string
        }
        Update: {
          campaign_id?: string | null
          content_rev?: number
          created_at?: string
          created_by?: string | null
          extra_meta?: Json
          format_version?: number
          id?: string
          kind?: string
          name?: string
          notes?: string
          owner_user_id?: string | null
          source?: string
          updated_at?: string
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "packs_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "packs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "packs_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      party_group_members: {
        Row: {
          actor_id: string
          campaign_id: string
          created_at: string
          group_number: number
          id: string
          updated_at: string
          version: number
        }
        Insert: {
          actor_id: string
          campaign_id: string
          created_at?: string
          group_number?: number
          id: string
          updated_at?: string
          version?: number
        }
        Update: {
          actor_id?: string
          campaign_id?: string
          created_at?: string
          group_number?: number
          id?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "party_group_members_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: true
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "party_group_members_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "party_group_members_campaign_id_group_number_fkey"
            columns: ["campaign_id", "group_number"]
            isOneToOne: false
            referencedRelation: "party_groups"
            referencedColumns: ["campaign_id", "number"]
          },
        ]
      }
      party_groups: {
        Row: {
          campaign_id: string
          created_at: string
          id: string
          number: number
        }
        Insert: {
          campaign_id: string
          created_at?: string
          id?: string
          number: number
        }
        Update: {
          campaign_id?: string
          created_at?: string
          id?: string
          number?: number
        }
        Relationships: [
          {
            foreignKeyName: "party_groups_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      party_xp_counts: {
        Row: {
          campaign_id: string
          line_id: string
          units: number
          xp_line_id: string
        }
        Insert: {
          campaign_id: string
          line_id: string
          units: number
          xp_line_id: string
        }
        Update: {
          campaign_id?: string
          line_id?: string
          units?: number
          xp_line_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "party_xp_counts_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "party_xp_counts_xp_line_id_fkey"
            columns: ["xp_line_id"]
            isOneToOne: false
            referencedRelation: "party_xp_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      party_xp_lines: {
        Row: {
          amount: number
          campaign_id: string
          created_at: string
          created_by: string | null
          from_kind: string | null
          from_ref: string | null
          id: string
          removed: boolean
          shared_in: string | null
          source: string
          undone: boolean
          updated_at: string
          version: number
          what: string
        }
        Insert: {
          amount: number
          campaign_id: string
          created_at?: string
          created_by?: string | null
          from_kind?: string | null
          from_ref?: string | null
          id?: string
          removed?: boolean
          shared_in?: string | null
          source: string
          undone?: boolean
          updated_at?: string
          version?: number
          what: string
        }
        Update: {
          amount?: number
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          from_kind?: string | null
          from_ref?: string | null
          id?: string
          removed?: boolean
          shared_in?: string | null
          source?: string
          undone?: boolean
          updated_at?: string
          version?: number
          what?: string
        }
        Relationships: [
          {
            foreignKeyName: "party_xp_lines_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "party_xp_lines_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      patron_standings: {
        Row: {
          actor_id: string
          atone: string | null
          campaign_id: string
          created_at: string
          favoured: boolean
          other: string | null
          rolls: number | null
          since: number | null
          spells_a_day: Json
          updated_at: string
          why: string | null
        }
        Insert: {
          actor_id: string
          atone?: string | null
          campaign_id: string
          created_at?: string
          favoured?: boolean
          other?: string | null
          rolls?: number | null
          since?: number | null
          spells_a_day?: Json
          updated_at?: string
          why?: string | null
        }
        Update: {
          actor_id?: string
          atone?: string | null
          campaign_id?: string
          created_at?: string
          favoured?: boolean
          other?: string | null
          rolls?: number | null
          since?: number | null
          spells_a_day?: Json
          updated_at?: string
          why?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "patron_standings_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: true
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patron_standings_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      piece_shows: {
        Row: {
          campaign_id: string
          created_at: string
          created_by: string | null
          group_number: number
          group_place_id: string
          id: string
          piece_id: string
          shown: boolean
          shown_at: string
          undone: boolean
          updated_at: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          created_by?: string | null
          group_number: number
          group_place_id: string
          id?: string
          piece_id: string
          shown?: boolean
          shown_at?: string
          undone?: boolean
          updated_at?: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          group_number?: number
          group_place_id?: string
          id?: string
          piece_id?: string
          shown?: boolean
          shown_at?: string
          undone?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "piece_shows_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "piece_shows_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "piece_shows_group_place_id_fkey"
            columns: ["group_place_id"]
            isOneToOne: false
            referencedRelation: "group_places"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "piece_shows_piece_id_fkey"
            columns: ["piece_id"]
            isOneToOne: false
            referencedRelation: "place_pieces"
            referencedColumns: ["id"]
          },
        ]
      }
      place_moves: {
        Row: {
          campaign_id: string
          created_at: string
          created_by: string | null
          expedition_id: string
          from_group_place_id: string | null
          group_number: number
          group_place_id: string
          id: string
          seconds: number
          turns: number
          undone: boolean
          updated_at: string
          way_by: string | null
          way_name: string | null
        }
        Insert: {
          campaign_id: string
          created_at?: string
          created_by?: string | null
          expedition_id: string
          from_group_place_id?: string | null
          group_number: number
          group_place_id: string
          id?: string
          seconds: number
          turns: number
          undone?: boolean
          updated_at?: string
          way_by?: string | null
          way_name?: string | null
        }
        Update: {
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          expedition_id?: string
          from_group_place_id?: string | null
          group_number?: number
          group_place_id?: string
          id?: string
          seconds?: number
          turns?: number
          undone?: boolean
          updated_at?: string
          way_by?: string | null
          way_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "place_moves_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "place_moves_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "place_moves_expedition_id_fkey"
            columns: ["expedition_id"]
            isOneToOne: false
            referencedRelation: "expeditions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "place_moves_from_group_place_id_fkey"
            columns: ["from_group_place_id"]
            isOneToOne: false
            referencedRelation: "group_places"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "place_moves_group_place_id_fkey"
            columns: ["group_place_id"]
            isOneToOne: false
            referencedRelation: "group_places"
            referencedColumns: ["id"]
          },
        ]
      }
      place_notes: {
        Row: {
          campaign_id: string
          created_at: string
          doors: string
          encounters: string
          id: string
          puzzles: string
          traps: string
          treasure: string
          undone: boolean
          updated_at: string
          version: number
        }
        Insert: {
          campaign_id: string
          created_at?: string
          doors?: string
          encounters?: string
          id: string
          puzzles?: string
          traps?: string
          treasure?: string
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Update: {
          campaign_id?: string
          created_at?: string
          doors?: string
          encounters?: string
          id?: string
          puzzles?: string
          traps?: string
          treasure?: string
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "place_notes_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "place_notes_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
      place_pieces: {
        Row: {
          asset_id: string | null
          body: string
          campaign_id: string
          created_at: string
          created_by: string | null
          gm_stat_line: string
          gm_trigger: string
          gm_value: string
          id: string
          kind: string
          lead: string | null
          place_id: string
          position: number
          undone: boolean
          updated_at: string
          version: number
        }
        Insert: {
          asset_id?: string | null
          body: string
          campaign_id: string
          created_at?: string
          created_by?: string | null
          gm_stat_line?: string
          gm_trigger?: string
          gm_value?: string
          id?: string
          kind: string
          lead?: string | null
          place_id: string
          position?: number
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Update: {
          asset_id?: string | null
          body?: string
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          gm_stat_line?: string
          gm_trigger?: string
          gm_value?: string
          id?: string
          kind?: string
          lead?: string | null
          place_id?: string
          position?: number
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "place_pieces_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "place_pieces_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "place_pieces_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "place_pieces_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
      magic_items: {
        Row: {
          campaign_id: string
          created_at: string
          face: string
          id: string
          line_ids: string[]
          list_length: number | null
          name: string
          names: string[]
          pack_id: string
          place_id: string | null
          property_ids: string[]
          source: string
          spot: number
          twin: boolean
          updated_at: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          face: string
          id?: string
          line_ids?: string[]
          list_length?: number | null
          name: string
          names?: string[]
          pack_id: string
          place_id?: string | null
          property_ids?: string[]
          source: string
          spot: number
          twin?: boolean
          updated_at?: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          face?: string
          id?: string
          line_ids?: string[]
          list_length?: number | null
          name?: string
          names?: string[]
          pack_id?: string
          place_id?: string | null
          property_ids?: string[]
          source?: string
          spot?: number
          twin?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "magic_items_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "magic_items_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
      spell_books: {
        Row: {
          actor_id: string
          campaign_id: string
          created_at: string
          id: string
          name: string
          place: number
          spells: Json
          state: string | null
          undone: boolean
          updated_at: string
        }
        Insert: {
          actor_id: string
          campaign_id: string
          created_at?: string
          id?: string
          name: string
          place: number
          spells?: Json
          state?: string | null
          undone?: boolean
          updated_at?: string
        }
        Update: {
          actor_id?: string
          campaign_id?: string
          created_at?: string
          id?: string
          name?: string
          place?: number
          spells?: Json
          state?: string | null
          undone?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "spell_books_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "spell_books_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      spell_failures: {
        Row: {
          actor_id: string
          again_at_level: number | null
          campaign_id: string
          created_at: string
          id: string
          spell: string
          undone: boolean
          updated_at: string
        }
        Insert: {
          actor_id: string
          again_at_level?: number | null
          campaign_id: string
          created_at?: string
          id?: string
          spell: string
          undone?: boolean
          updated_at?: string
        }
        Update: {
          actor_id?: string
          again_at_level?: number | null
          campaign_id?: string
          created_at?: string
          id?: string
          spell?: string
          undone?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "spell_failures_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "spell_failures_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      spell_risks: {
        Row: {
          actor_id: string
          campaign_id: string
          created_at: string
          expedition_id: string | null
          id: string
          reason: string | null
          updated_at: string
        }
        Insert: {
          actor_id: string
          campaign_id: string
          created_at?: string
          expedition_id?: string | null
          id?: string
          reason?: string | null
          updated_at?: string
        }
        Update: {
          actor_id?: string
          campaign_id?: string
          created_at?: string
          expedition_id?: string | null
          id?: string
          reason?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "spell_risks_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: true
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "spell_risks_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "spell_risks_expedition_id_fkey"
            columns: ["expedition_id"]
            isOneToOne: false
            referencedRelation: "expeditions"
            referencedColumns: ["id"]
          },
        ]
      }
      magic_row_shows: {
        Row: {
          book_order: number
          campaign_id: string
          created_at: string
          face: string
          id: string
          lead: string
          magic_item_id: string
          others: Json
          row_id: string
          shown: boolean
          shown_at: string
          undone: boolean
          updated_at: string
          words: string
        }
        Insert: {
          book_order: number
          campaign_id: string
          created_at?: string
          face: string
          id?: string
          lead?: string
          magic_item_id: string
          others?: Json
          row_id: string
          shown?: boolean
          shown_at?: string
          undone?: boolean
          updated_at?: string
          words: string
        }
        Update: {
          book_order?: number
          campaign_id?: string
          created_at?: string
          face?: string
          id?: string
          lead?: string
          magic_item_id?: string
          others?: Json
          row_id?: string
          shown?: boolean
          shown_at?: string
          undone?: boolean
          updated_at?: string
          words?: string
        }
        Relationships: [
          {
            foreignKeyName: "magic_row_shows_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "magic_row_shows_magic_item_id_fkey"
            columns: ["magic_item_id"]
            isOneToOne: false
            referencedRelation: "magic_items"
            referencedColumns: ["id"]
          },
        ]
      }
      picture_put_aways: {
        Row: {
          asset_id: string
          campaign_id: string
          created_at: string
          id: string
          player_user_id: string | null
          undone: boolean
          updated_at: string
        }
        Insert: {
          asset_id: string
          campaign_id: string
          created_at?: string
          id?: string
          player_user_id?: string | null
          undone?: boolean
          updated_at?: string
        }
        Update: {
          asset_id?: string
          campaign_id?: string
          created_at?: string
          id?: string
          player_user_id?: string | null
          undone?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "picture_put_aways_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "picture_put_aways_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "picture_put_aways_player_user_id_fkey"
            columns: ["player_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      picture_shows: {
        Row: {
          alt: string
          asset_id: string
          campaign_id: string
          carried: boolean
          created_at: string
          created_by: string | null
          entry_id: string
          entry_kind: string
          entry_name: string
          group_number: number
          id: string
          pack_id: string
          replaced: boolean
          replaced_at: string | null
          shown: boolean
          shown_at: string
          undone: boolean
          updated_at: string
        }
        Insert: {
          alt: string
          asset_id: string
          campaign_id: string
          carried?: boolean
          created_at?: string
          created_by?: string | null
          entry_id: string
          entry_kind: string
          entry_name: string
          group_number: number
          id?: string
          pack_id: string
          replaced?: boolean
          replaced_at?: string | null
          shown?: boolean
          shown_at?: string
          undone?: boolean
          updated_at?: string
        }
        Update: {
          alt?: string
          asset_id?: string
          campaign_id?: string
          carried?: boolean
          created_at?: string
          created_by?: string | null
          entry_id?: string
          entry_kind?: string
          entry_name?: string
          group_number?: number
          id?: string
          pack_id?: string
          replaced?: boolean
          replaced_at?: string | null
          shown?: boolean
          shown_at?: string
          undone?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "picture_shows_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "picture_shows_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "picture_shows_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      place_row_shows: {
        Row: {
          book_order: number
          campaign_id: string
          carried: boolean
          created_at: string
          created_by: string | null
          group_number: number
          id: string
          place_id: string
          replaced: boolean
          replaced_at: string | null
          row_id: string
          shown: boolean
          shown_at: string
          stands_on: string[]
          stands_only: boolean
          table_row: number | null
          undone: boolean
          updated_at: string
          words: Json
        }
        Insert: {
          book_order: number
          campaign_id: string
          carried?: boolean
          created_at?: string
          created_by?: string | null
          group_number: number
          id?: string
          place_id: string
          replaced?: boolean
          replaced_at?: string | null
          row_id: string
          shown?: boolean
          shown_at?: string
          stands_on?: string[]
          stands_only?: boolean
          table_row?: number | null
          undone?: boolean
          updated_at?: string
          words: Json
        }
        Update: {
          book_order?: number
          campaign_id?: string
          carried?: boolean
          created_at?: string
          created_by?: string | null
          group_number?: number
          id?: string
          place_id?: string
          replaced?: boolean
          replaced_at?: string | null
          row_id?: string
          shown?: boolean
          shown_at?: string
          stands_on?: string[]
          stands_only?: boolean
          table_row?: number | null
          undone?: boolean
          updated_at?: string
          words?: Json
        }
        Relationships: [
          {
            foreignKeyName: "place_row_shows_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "place_row_shows_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "place_row_shows_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
      place_rows_ahead: {
        Row: {
          arrival_id: string | null
          campaign_id: string
          created_at: string
          group_number: number
          id: string
          pack_entry_id: string
          pack_id: string
          replaced: boolean
          row_id: string
          show_id: string | null
          table_row: number | null
          undone: boolean
          updated_at: string
          waiting: boolean
        }
        Insert: {
          arrival_id?: string | null
          campaign_id: string
          created_at?: string
          group_number: number
          id?: string
          pack_entry_id: string
          pack_id: string
          replaced?: boolean
          row_id: string
          show_id?: string | null
          table_row?: number | null
          undone?: boolean
          updated_at?: string
          waiting?: boolean
        }
        Update: {
          arrival_id?: string | null
          campaign_id?: string
          created_at?: string
          group_number?: number
          id?: string
          pack_entry_id?: string
          pack_id?: string
          replaced?: boolean
          row_id?: string
          show_id?: string | null
          table_row?: number | null
          undone?: boolean
          updated_at?: string
          waiting?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "place_rows_ahead_arrival_id_fkey"
            columns: ["arrival_id"]
            isOneToOne: false
            referencedRelation: "group_places"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "place_rows_ahead_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "place_rows_ahead_pack_id_fkey"
            columns: ["pack_id"]
            isOneToOne: false
            referencedRelation: "packs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "place_rows_ahead_show_id_fkey"
            columns: ["show_id"]
            isOneToOne: false
            referencedRelation: "place_row_shows"
            referencedColumns: ["id"]
          },
        ]
      }
      place_rule_switches: {
        Row: {
          campaign_id: string
          created_at: string
          created_by: string | null
          entry_id: string
          id: string
          pack_id: string
          place_name: string
          rule_id: string
          rule_name: string
          undone: boolean
          updated_at: string
          value: boolean
          which: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          created_by?: string | null
          entry_id: string
          id?: string
          pack_id: string
          place_name?: string
          rule_id: string
          rule_name?: string
          undone?: boolean
          updated_at?: string
          value: boolean
          which: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          entry_id?: string
          id?: string
          pack_id?: string
          place_name?: string
          rule_id?: string
          rule_name?: string
          undone?: boolean
          updated_at?: string
          value?: boolean
          which?: string
        }
        Relationships: [
          {
            foreignKeyName: "place_rule_switches_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "place_rule_switches_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "place_rule_switches_pack_id_fkey"
            columns: ["pack_id"]
            isOneToOne: false
            referencedRelation: "packs"
            referencedColumns: ["id"]
          },
        ]
      }
      place_units_gone: {
        Row: {
          campaign_id: string
          coin: string | null
          created_at: string
          given_to: string | null
          id: string
          name: string
          place_id: string
          qty: number
          row_key: string
          undone: boolean
          updated_at: string
        }
        Insert: {
          campaign_id: string
          coin?: string | null
          created_at?: string
          given_to?: string | null
          id?: string
          name: string
          place_id: string
          qty: number
          row_key: string
          undone?: boolean
          updated_at?: string
        }
        Update: {
          campaign_id?: string
          coin?: string | null
          created_at?: string
          given_to?: string | null
          id?: string
          name?: string
          place_id?: string
          qty?: number
          row_key?: string
          undone?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "place_units_gone_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "place_units_gone_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
      places: {
        Row: {
          campaign_id: string
          common_shut: boolean
          created_at: string
          created_by: string | null
          description: string
          id: string
          image_asset_id: string | null
          key_shown: boolean
          map_asset_id: string | null
          name: string
          pack_entry_id: string | null
          pack_id: string | null
          pack_key: string | null
          pack_parent_id: string | null
          pack_type: string | null
          players_name: string
          region_id: string | null
          safety: string | null
          settlement: Json | null
          terrain_id: string | null
          town: Json
          undone: boolean
          updated_at: string
          version: number
        }
        Insert: {
          campaign_id: string
          common_shut?: boolean
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          image_asset_id?: string | null
          key_shown?: boolean
          map_asset_id?: string | null
          name: string
          pack_entry_id?: string | null
          pack_id?: string | null
          pack_key?: string | null
          pack_parent_id?: string | null
          pack_type?: string | null
          players_name?: string
          region_id?: string | null
          safety?: string | null
          settlement?: Json | null
          terrain_id?: string | null
          town?: Json
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Update: {
          campaign_id?: string
          common_shut?: boolean
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          image_asset_id?: string | null
          key_shown?: boolean
          map_asset_id?: string | null
          name?: string
          pack_entry_id?: string | null
          pack_id?: string | null
          pack_key?: string | null
          pack_parent_id?: string | null
          pack_type?: string | null
          players_name?: string
          region_id?: string | null
          safety?: string | null
          settlement?: Json | null
          terrain_id?: string | null
          town?: Json
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "places_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "places_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "places_image_asset_id_fkey"
            columns: ["image_asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "places_map_asset_id_fkey"
            columns: ["map_asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
        ]
      }
      player_marks: {
        Row: {
          about: string
          campaign_id: string
          created_at: string
          id: string
          kind: string
          mark: string
          player_user_id: string | null
          undone: boolean
          updated_at: string
        }
        Insert: {
          about: string
          campaign_id: string
          created_at?: string
          id?: string
          kind: string
          mark: string
          player_user_id?: string | null
          undone?: boolean
          updated_at?: string
        }
        Update: {
          about?: string
          campaign_id?: string
          created_at?: string
          id?: string
          kind?: string
          mark?: string
          player_user_id?: string | null
          undone?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_marks_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_marks_player_user_id_fkey"
            columns: ["player_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      added_note_marks: {
        Row: {
          campaign_id: string
          created_at: string
          id: string
          player_user_id: string | null
          through_seq: number
          undone: boolean
          updated_at: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          id?: string
          player_user_id?: string | null
          through_seq: number
          undone?: boolean
          updated_at?: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          id?: string
          player_user_id?: string | null
          through_seq?: number
          undone?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "added_note_marks_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "added_note_marks_player_user_id_fkey"
            columns: ["player_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      player_notes: {
        Row: {
          body: string
          campaign_id: string
          created_at: string
          id: string
          player_user_id: string | null
          undone: boolean
          updated_at: string
          version: number
        }
        Insert: {
          body?: string
          campaign_id: string
          created_at?: string
          id?: string
          player_user_id?: string | null
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Update: {
          body?: string
          campaign_id?: string
          created_at?: string
          id?: string
          player_user_id?: string | null
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "player_notes_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_notes_player_user_id_fkey"
            columns: ["player_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_asset_id: string | null
          created_at: string
          created_by: string | null
          display_name: string
          id: string
          named_at: string | null
          updated_at: string
        }
        Insert: {
          avatar_asset_id?: string | null
          created_at?: string
          created_by?: string | null
          display_name?: string
          id: string
          named_at?: string | null
          updated_at?: string
        }
        Update: {
          avatar_asset_id?: string | null
          created_at?: string
          created_by?: string | null
          display_name?: string
          id?: string
          named_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      purses: {
        Row: {
          actor_id: string | null
          campaign_id: string
          coins: Json
          created_at: string
          id: string
          location_id: string | null
          updated_at: string
          version: number
        }
        Insert: {
          actor_id?: string | null
          campaign_id: string
          coins?: Json
          created_at?: string
          id?: string
          location_id?: string | null
          updated_at?: string
          version?: number
        }
        Update: {
          actor_id?: string | null
          campaign_id?: string
          coins?: Json
          created_at?: string
          id?: string
          location_id?: string | null
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "purses_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: true
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purses_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purses_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: true
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      reminders: {
        Row: {
          active: boolean
          anchor: number
          campaign_id: string
          chance: Json | null
          created_at: string
          created_by: string | null
          encounter_check: boolean
          every_unit: string
          every_value: number
          id: string
          is_public: boolean
          kind: string
          label: string
          note: string | null
          table_id: string | null
          undone: boolean
          updated_at: string
          version: number
        }
        Insert: {
          active?: boolean
          anchor?: number
          campaign_id: string
          chance?: Json | null
          created_at?: string
          created_by?: string | null
          encounter_check?: boolean
          every_unit: string
          every_value: number
          id?: string
          is_public?: boolean
          kind?: string
          label: string
          note?: string | null
          table_id?: string | null
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Update: {
          active?: boolean
          anchor?: number
          campaign_id?: string
          chance?: Json | null
          created_at?: string
          created_by?: string | null
          encounter_check?: boolean
          every_unit?: string
          every_value?: number
          id?: string
          is_public?: boolean
          kind?: string
          label?: string
          note?: string | null
          table_id?: string | null
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "reminders_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      removed_players: {
        Row: {
          active_actor_id: string | null
          base_role: string
          campaign_id: string
          closes_links: boolean
          id: string
          joined_at: string
          member_created_at: string
          member_created_by: string | null
          member_id: string
          name: string
          removed_at: string
          removed_by: string | null
          undone: boolean
          user_id: string
        }
        Insert: {
          active_actor_id?: string | null
          base_role: string
          campaign_id: string
          closes_links: boolean
          id?: string
          joined_at: string
          member_created_at: string
          member_created_by?: string | null
          member_id: string
          name: string
          removed_at?: string
          removed_by?: string | null
          undone?: boolean
          user_id: string
        }
        Update: {
          active_actor_id?: string | null
          base_role?: string
          campaign_id?: string
          closes_links?: boolean
          id?: string
          joined_at?: string
          member_created_at?: string
          member_created_by?: string | null
          member_id?: string
          name?: string
          removed_at?: string
          removed_by?: string | null
          undone?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "removed_players_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "removed_players_member_created_by_fkey"
            columns: ["member_created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "removed_players_removed_by_fkey"
            columns: ["removed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "removed_players_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      requests: {
        Row: {
          actor_id: string | null
          answer: Json | null
          answer_kind: string
          answered_at: string | null
          answered_by: string | null
          campaign_id: string
          closed: string | null
          cost_text: string
          created_at: string
          created_by: string | null
          direction: string
          entry: Json | null
          expedition_id: string | null
          group_number: number | null
          id: string
          kind: string
          prompt: Json
          ready_seconds: number | null
          replied_at: string | null
          reply: string | null
          requester_id: string | null
          status: string
          text: string
          undone: boolean
          updated_at: string
          version: number
        }
        Insert: {
          actor_id?: string | null
          answer?: Json | null
          answer_kind?: string
          answered_at?: string | null
          answered_by?: string | null
          campaign_id: string
          closed?: string | null
          cost_text?: string
          created_at?: string
          created_by?: string | null
          direction: string
          entry?: Json | null
          expedition_id?: string | null
          group_number?: number | null
          id?: string
          kind: string
          prompt?: Json
          ready_seconds?: number | null
          replied_at?: string | null
          reply?: string | null
          requester_id?: string | null
          status?: string
          text?: string
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Update: {
          actor_id?: string | null
          answer?: Json | null
          answer_kind?: string
          answered_at?: string | null
          answered_by?: string | null
          campaign_id?: string
          closed?: string | null
          cost_text?: string
          created_at?: string
          created_by?: string | null
          direction?: string
          entry?: Json | null
          expedition_id?: string | null
          group_number?: number | null
          id?: string
          kind?: string
          prompt?: Json
          ready_seconds?: number | null
          replied_at?: string | null
          reply?: string | null
          requester_id?: string | null
          status?: string
          text?: string
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "requests_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requests_answered_by_fkey"
            columns: ["answered_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requests_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requests_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requests_expedition_id_fkey"
            columns: ["expedition_id"]
            isOneToOne: false
            referencedRelation: "expeditions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requests_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rolls: {
        Row: {
          campaign_id: string
          created_at: string
          entered_by: string
          expression: string
          gm_only: boolean
          id: string
          label: string
          method: string
          purpose: string
          result: number
        }
        Insert: {
          campaign_id: string
          created_at?: string
          entered_by?: string
          expression: string
          gm_only?: boolean
          id?: string
          label?: string
          method?: string
          purpose: string
          result: number
        }
        Update: {
          campaign_id?: string
          created_at?: string
          entered_by?: string
          expression?: string
          gm_only?: boolean
          id?: string
          label?: string
          method?: string
          purpose?: string
          result?: number
        }
        Relationships: [
          {
            foreignKeyName: "rolls_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      rule_hits: {
        Row: {
          campaign_id: string
          condition: Json | null
          created_at: string
          created_by: string | null
          entry_id: string
          group_number: number
          hits: Json
          id: string
          pack_id: string
          place_id: string
          place_name: string
          rule_id: string
          rule_name: string
          undone: boolean
          updated_at: string
        }
        Insert: {
          campaign_id: string
          condition?: Json | null
          created_at?: string
          created_by?: string | null
          entry_id: string
          group_number: number
          hits: Json
          id?: string
          pack_id: string
          place_id: string
          place_name: string
          rule_id: string
          rule_name: string
          undone?: boolean
          updated_at?: string
        }
        Update: {
          campaign_id?: string
          condition?: Json | null
          created_at?: string
          created_by?: string | null
          entry_id?: string
          group_number?: number
          hits?: Json
          id?: string
          pack_id?: string
          place_id?: string
          place_name?: string
          rule_id?: string
          rule_name?: string
          undone?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rule_hits_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rule_hits_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rule_hits_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
      scene_ballots: {
        Row: {
          campaign_id: string
          choice: string | null
          created_at: string
          id: string
          player_user_id: string | null
          updated_at: string
          vote_id: string
        }
        Insert: {
          campaign_id: string
          choice?: string | null
          created_at?: string
          id?: string
          player_user_id?: string | null
          updated_at?: string
          vote_id: string
        }
        Update: {
          campaign_id?: string
          choice?: string | null
          created_at?: string
          id?: string
          player_user_id?: string | null
          updated_at?: string
          vote_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "scene_ballots_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scene_ballots_player_user_id_fkey"
            columns: ["player_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scene_ballots_vote_id_fkey"
            columns: ["vote_id"]
            isOneToOne: false
            referencedRelation: "scene_votes"
            referencedColumns: ["id"]
          },
        ]
      }
      scene_suggestions: {
        Row: {
          actor_id: string
          campaign_id: string
          created_at: string
          doors: Json | null
          ended_at: string | null
          ended_by: string | null
          feet: number | null
          grid_id: string | null
          id: string
          kind: string
          passed_at: string | null
          passed_by: string | null
          path: Json | null
          place_id: string | null
          player_user_id: string | null
          rest_length: string | null
          route_id: string | null
          to_gm: boolean
          undone: boolean
          updated_at: string
          wait_for: string | null
          way_by: string | null
        }
        Insert: {
          actor_id: string
          campaign_id: string
          created_at?: string
          doors?: Json | null
          ended_at?: string | null
          ended_by?: string | null
          feet?: number | null
          grid_id?: string | null
          id?: string
          kind: string
          passed_at?: string | null
          passed_by?: string | null
          path?: Json | null
          place_id?: string | null
          player_user_id?: string | null
          rest_length?: string | null
          route_id?: string | null
          to_gm?: boolean
          undone?: boolean
          updated_at?: string
          wait_for?: string | null
          way_by?: string | null
        }
        Update: {
          actor_id?: string
          campaign_id?: string
          created_at?: string
          doors?: Json | null
          ended_at?: string | null
          ended_by?: string | null
          feet?: number | null
          grid_id?: string | null
          id?: string
          kind?: string
          passed_at?: string | null
          passed_by?: string | null
          path?: Json | null
          place_id?: string | null
          player_user_id?: string | null
          rest_length?: string | null
          route_id?: string | null
          to_gm?: boolean
          undone?: boolean
          updated_at?: string
          wait_for?: string | null
          way_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "scene_suggestions_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scene_suggestions_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scene_suggestions_grid_id_fkey"
            columns: ["grid_id"]
            isOneToOne: false
            referencedRelation: "level_grids"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scene_suggestions_passed_by_fkey"
            columns: ["passed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scene_suggestions_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scene_suggestions_player_user_id_fkey"
            columns: ["player_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      scene_suggestions_put_away: {
        Row: {
          by_gm: boolean
          by_user_id: string | null
          campaign_id: string
          created_at: string
          id: string
          suggestion_id: string
          undone: boolean
        }
        Insert: {
          by_gm: boolean
          by_user_id?: string | null
          campaign_id: string
          created_at?: string
          id?: string
          suggestion_id: string
          undone?: boolean
        }
        Update: {
          by_gm?: boolean
          by_user_id?: string | null
          campaign_id?: string
          created_at?: string
          id?: string
          suggestion_id?: string
          undone?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "scene_suggestions_put_away_by_user_id_fkey"
            columns: ["by_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scene_suggestions_put_away_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scene_suggestions_put_away_suggestion_id_fkey"
            columns: ["suggestion_id"]
            isOneToOne: false
            referencedRelation: "scene_suggestions"
            referencedColumns: ["id"]
          },
        ]
      }
      scene_votes: {
        Row: {
          called_by: string | null
          campaign_id: string
          created_at: string
          ends_at: string | null
          group_number: number
          id: string
          length_seconds: number
          paused_seconds: number | null
          result: string | null
          state: string
          undone: boolean
          updated_at: string
        }
        Insert: {
          called_by?: string | null
          campaign_id: string
          created_at?: string
          ends_at?: string | null
          group_number?: number
          id?: string
          length_seconds?: number
          paused_seconds?: number | null
          result?: string | null
          state?: string
          undone?: boolean
          updated_at?: string
        }
        Update: {
          called_by?: string | null
          campaign_id?: string
          created_at?: string
          ends_at?: string | null
          group_number?: number
          id?: string
          length_seconds?: number
          paused_seconds?: number | null
          result?: string | null
          state?: string
          undone?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "scene_votes_called_by_fkey"
            columns: ["called_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scene_votes_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      sessions: {
        Row: {
          campaign_id: string
          created_at: string
          ended_at: string | null
          ended_by: string | null
          id: string
          number: number
          started_at: string
          started_by: string | null
          undone: boolean
          updated_at: string
          version: number
        }
        Insert: {
          campaign_id: string
          created_at?: string
          ended_at?: string | null
          ended_by?: string | null
          id?: string
          number: number
          started_at?: string
          started_by?: string | null
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Update: {
          campaign_id?: string
          created_at?: string
          ended_at?: string | null
          ended_by?: string | null
          id?: string
          number?: number
          started_at?: string
          started_by?: string | null
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "sessions_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sessions_ended_by_fkey"
            columns: ["ended_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sessions_started_by_fkey"
            columns: ["started_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sheet_changes: {
        Row: {
          actor_id: string
          answered_at: string | null
          answered_by: string | null
          campaign_id: string
          created_at: string
          created_by: string | null
          field: string
          from_value: number | null
          id: string
          label: string
          reason: string
          requester_id: string | null
          status: string
          to_value: number
          undone: boolean
          updated_at: string
          version: number
        }
        Insert: {
          actor_id: string
          answered_at?: string | null
          answered_by?: string | null
          campaign_id: string
          created_at?: string
          created_by?: string | null
          field: string
          from_value?: number | null
          id?: string
          label: string
          reason?: string
          requester_id?: string | null
          status?: string
          to_value: number
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Update: {
          actor_id?: string
          answered_at?: string | null
          answered_by?: string | null
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          field?: string
          from_value?: number | null
          id?: string
          label?: string
          reason?: string
          requester_id?: string | null
          status?: string
          to_value?: number
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "sheet_changes_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sheet_changes_answered_by_fkey"
            columns: ["answered_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sheet_changes_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sheet_changes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sheet_changes_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_stock: {
        Row: {
          answer: string
          campaign_id: string
          created_at: string
          created_by: string | null
          day: number
          id: string
          item_id: string
          service_id: string
          undone: boolean
          updated_at: string
        }
        Insert: {
          answer: string
          campaign_id: string
          created_at?: string
          created_by?: string | null
          day: number
          id?: string
          item_id: string
          service_id: string
          undone?: boolean
          updated_at?: string
        }
        Update: {
          answer?: string
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          day?: number
          id?: string
          item_id?: string
          service_id?: string
          undone?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shop_stock_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shop_stock_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      status_hidden_parts: {
        Row: {
          campaign_id: string
          condition_id: string
          created_at: string
          id: string
          levels: Json | null
          name: string
          note: string | null
          parts: string[]
          players_name: string
          shown: string[]
          updated_at: string
          version: number
        }
        Insert: {
          campaign_id: string
          condition_id: string
          created_at?: string
          id: string
          levels?: Json | null
          name: string
          note?: string | null
          parts: string[]
          players_name: string
          shown?: string[]
          updated_at?: string
          version?: number
        }
        Update: {
          campaign_id?: string
          condition_id?: string
          created_at?: string
          id?: string
          levels?: Json | null
          name?: string
          note?: string | null
          parts?: string[]
          players_name?: string
          shown?: string[]
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "status_hidden_parts_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "status_hidden_parts_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "character_statuses"
            referencedColumns: ["id"]
          },
        ]
      }
      status_secrets: {
        Row: {
          campaign_id: string
          created_at: string
          ends_at: number
          id: string
          length_figures: Json | null
          total_seconds: number
          unit: string | null
          updated_at: string
          version: number
        }
        Insert: {
          campaign_id: string
          created_at?: string
          ends_at: number
          id: string
          length_figures?: Json | null
          total_seconds: number
          unit?: string | null
          updated_at?: string
          version?: number
        }
        Update: {
          campaign_id?: string
          created_at?: string
          ends_at?: number
          id?: string
          length_figures?: Json | null
          total_seconds?: number
          unit?: string | null
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "status_secrets_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "status_secrets_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "character_statuses"
            referencedColumns: ["id"]
          },
        ]
      }
      table_pins: {
        Row: {
          campaign_id: string
          created_at: string
          created_by: string | null
          id: string
          pinned_at: string
          table_id: string
          undone: boolean
          unpinned_at: string | null
          updated_at: string
          version: number
        }
        Insert: {
          campaign_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          pinned_at?: string
          table_id: string
          undone?: boolean
          unpinned_at?: string | null
          updated_at?: string
          version?: number
        }
        Update: {
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          pinned_at?: string
          table_id?: string
          undone?: boolean
          unpinned_at?: string | null
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "table_pins_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "table_pins_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      table_reads: {
        Row: {
          at_seconds: number
          campaign_id: string
          created_at: string
          created_by: string | null
          expedition_id: string | null
          id: string
          roll: string
          row_text: string
          table_id: string
          undone: boolean
          updated_at: string
          version: number
        }
        Insert: {
          at_seconds?: number
          campaign_id: string
          created_at?: string
          created_by?: string | null
          expedition_id?: string | null
          id?: string
          roll: string
          row_text: string
          table_id: string
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Update: {
          at_seconds?: number
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          expedition_id?: string | null
          id?: string
          roll?: string
          row_text?: string
          table_id?: string
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "table_reads_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "table_reads_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "table_reads_expedition_id_fkey"
            columns: ["expedition_id"]
            isOneToOne: false
            referencedRelation: "expeditions"
            referencedColumns: ["id"]
          },
        ]
      }
      town_left_answers: {
        Row: {
          answer: string
          campaign_id: string
          id: string
          updated_at: string
        }
        Insert: {
          answer?: string
          campaign_id: string
          id: string
          updated_at?: string
        }
        Update: {
          answer?: string
          campaign_id?: string
          id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "town_left_answers_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_left_answers_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "town_left_items"
            referencedColumns: ["id"]
          },
        ]
      }
      town_coin_asks: {
        Row: {
          actor_id: string
          asked_seconds: number
          campaign_id: string
          coin: string
          count: number
          created_at: string
          created_by: string | null
          ended_by: string | null
          ended_seconds: number | null
          fee: Json | null
          id: string
          town_id: string
        }
        Insert: {
          actor_id: string
          asked_seconds: number
          campaign_id: string
          coin: string
          count: number
          created_at?: string
          created_by?: string | null
          ended_by?: string | null
          ended_seconds?: number | null
          fee?: Json | null
          id?: string
          town_id: string
        }
        Update: {
          actor_id?: string
          asked_seconds?: number
          campaign_id?: string
          coin?: string
          count?: number
          created_at?: string
          created_by?: string | null
          ended_by?: string | null
          ended_seconds?: number | null
          fee?: Json | null
          id?: string
          town_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "town_coin_asks_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_coin_asks_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_coin_asks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_coin_asks_town_id_fkey"
            columns: ["town_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
      town_deposits: {
        Row: {
          actor_id: string
          campaign_id: string
          coin: string
          count: number
          count_left: number
          created_at: string
          created_by: string | null
          id: string
          stored_seconds: number
          town_id: string
          undone: boolean
        }
        Insert: {
          actor_id: string
          campaign_id: string
          coin: string
          count: number
          count_left: number
          created_at?: string
          created_by?: string | null
          id?: string
          stored_seconds: number
          town_id: string
          undone?: boolean
        }
        Update: {
          actor_id?: string
          campaign_id?: string
          coin?: string
          count?: number
          count_left?: number
          created_at?: string
          created_by?: string | null
          id?: string
          stored_seconds?: number
          town_id?: string
          undone?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "town_deposits_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_deposits_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_deposits_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_deposits_town_id_fkey"
            columns: ["town_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
      town_left_items: {
        Row: {
          actor_id: string
          campaign_id: string
          created_at: string
          created_by: string | null
          ended_by: string | null
          ended_seconds: number | null
          id: string
          left_seconds: number
          line_id: string | null
          place_key: string
          price: Json
          ready_days: number | null
          service: string
          service_ref: string
          town_id: string
          undone: boolean
          updated_at: string
        }
        Insert: {
          actor_id: string
          campaign_id: string
          created_at?: string
          created_by?: string | null
          ended_by?: string | null
          ended_seconds?: number | null
          id?: string
          left_seconds: number
          line_id?: string | null
          place_key: string
          price: Json
          ready_days?: number | null
          service: string
          service_ref: string
          town_id: string
          undone?: boolean
          updated_at?: string
        }
        Update: {
          actor_id?: string
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          ended_by?: string | null
          ended_seconds?: number | null
          id?: string
          left_seconds?: number
          line_id?: string | null
          place_key?: string
          price?: Json
          ready_days?: number | null
          service?: string
          service_ref?: string
          town_id?: string
          undone?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "town_left_items_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_left_items_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_left_items_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_left_items_town_id_fkey"
            columns: ["town_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
      town_piece_resets: {
        Row: {
          campaign_id: string
          group_number: number
          id: string
          reset_at: string
        }
        Insert: {
          campaign_id: string
          group_number: number
          id?: string
          reset_at?: string
        }
        Update: {
          campaign_id?: string
          group_number?: number
          id?: string
          reset_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "town_piece_resets_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      town_piece_shows: {
        Row: {
          campaign_id: string
          created_at: string
          created_by: string | null
          group_number: number
          group_place_id: string
          id: string
          piece_id: string
          shown: boolean
          shown_at: string
          undone: boolean
          updated_at: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          created_by?: string | null
          group_number: number
          group_place_id: string
          id?: string
          piece_id: string
          shown?: boolean
          shown_at?: string
          undone?: boolean
          updated_at?: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          group_number?: number
          group_place_id?: string
          id?: string
          piece_id?: string
          shown?: boolean
          shown_at?: string
          undone?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "town_piece_shows_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_piece_shows_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_piece_shows_group_place_id_fkey"
            columns: ["group_place_id"]
            isOneToOne: false
            referencedRelation: "group_places"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_piece_shows_piece_id_fkey"
            columns: ["piece_id"]
            isOneToOne: false
            referencedRelation: "place_pieces"
            referencedColumns: ["id"]
          },
        ]
      }
      town_nights: {
        Row: {
          actor_id: string
          at_seconds: number
          campaign_id: string
          created_at: string
          created_by: string | null
          id: string
          price: Json | null
          room_id: string
          undone: boolean
          updated_at: string
          what: string
        }
        Insert: {
          actor_id: string
          at_seconds: number
          campaign_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          price?: Json | null
          room_id: string
          undone?: boolean
          updated_at?: string
          what: string
        }
        Update: {
          actor_id?: string
          at_seconds?: number
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          price?: Json | null
          room_id?: string
          undone?: boolean
          updated_at?: string
          what?: string
        }
        Relationships: [
          {
            foreignKeyName: "town_nights_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_nights_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_nights_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_nights_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "town_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      town_room_shares: {
        Row: {
          actor_id: string
          began_seconds: number
          campaign_id: string
          created_at: string
          created_by: string | null
          ended_by: string | null
          ended_seconds: number | null
          id: string
          room_id: string
          undone: boolean
          updated_at: string
        }
        Insert: {
          actor_id: string
          began_seconds: number
          campaign_id: string
          created_at?: string
          created_by?: string | null
          ended_by?: string | null
          ended_seconds?: number | null
          id?: string
          room_id: string
          undone?: boolean
          updated_at?: string
        }
        Update: {
          actor_id?: string
          began_seconds?: number
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          ended_by?: string | null
          ended_seconds?: number | null
          id?: string
          room_id?: string
          undone?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "town_room_shares_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_room_shares_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_room_shares_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_room_shares_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "town_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      town_rooms: {
        Row: {
          actor_id: string
          campaign_id: string
          created_at: string
          created_by: string | null
          ended_by: string | null
          ended_seconds: number | null
          id: string
          inn: string
          name: string
          nights_ahead: number
          nights_slept: number
          pay: string
          price: Json
          quality: string | null
          room: string
          taken_seconds: number
          town_id: string
          undone: boolean
          updated_at: string
        }
        Insert: {
          actor_id: string
          campaign_id: string
          created_at?: string
          created_by?: string | null
          ended_by?: string | null
          ended_seconds?: number | null
          id?: string
          inn: string
          name: string
          nights_ahead?: number
          nights_slept?: number
          pay: string
          price: Json
          quality?: string | null
          room: string
          taken_seconds: number
          town_id: string
          undone?: boolean
          updated_at?: string
        }
        Update: {
          actor_id?: string
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          ended_by?: string | null
          ended_seconds?: number | null
          id?: string
          inn?: string
          name?: string
          nights_ahead?: number
          nights_slept?: number
          pay?: string
          price?: Json
          quality?: string | null
          room?: string
          taken_seconds?: number
          town_id?: string
          undone?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "town_rooms_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_rooms_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_rooms_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_rooms_town_id_fkey"
            columns: ["town_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
      town_shop_marks: {
        Row: {
          campaign_id: string
          created_at: string
          created_by: string | null
          id: string
          item: string
          make: string
          shop: string
          town_id: string
          trade: string
          undone: boolean
          updated_at: string
          value: Json | null
          what: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          item?: string
          make?: string
          shop: string
          town_id: string
          trade?: string
          undone?: boolean
          updated_at?: string
          value?: Json | null
          what: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          item?: string
          make?: string
          shop?: string
          town_id?: string
          trade?: string
          undone?: boolean
          updated_at?: string
          value?: Json | null
          what?: string
        }
        Relationships: [
          {
            foreignKeyName: "town_shop_marks_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_shop_marks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_shop_marks_town_id_fkey"
            columns: ["town_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
      trainings: {
        Row: {
          actor_id: string
          campaign_id: string
          cost: Json
          created_at: string
          created_by: string | null
          id: string
          level: number
          mentor_id: string | null
          mentor_name: string | null
          request_id: string | null
          started_clock: number | null
          state: string
          undone: boolean
          updated_at: string
          version: number
          weeks: number
        }
        Insert: {
          actor_id: string
          campaign_id: string
          cost?: Json
          created_at?: string
          created_by?: string | null
          id?: string
          level: number
          mentor_id?: string | null
          mentor_name?: string | null
          request_id?: string | null
          started_clock?: number | null
          state?: string
          undone?: boolean
          updated_at?: string
          version?: number
          weeks: number
        }
        Update: {
          actor_id?: string
          campaign_id?: string
          cost?: Json
          created_at?: string
          created_by?: string | null
          id?: string
          level?: number
          mentor_id?: string | null
          mentor_name?: string | null
          request_id?: string | null
          started_clock?: number | null
          state?: string
          undone?: boolean
          updated_at?: string
          version?: number
          weeks?: number
        }
        Relationships: [
          {
            foreignKeyName: "trainings_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trainings_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trainings_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      trap_alerts: {
        Row: {
          actor_id: string
          campaign_id: string
          change_id: string
          created_at: string
          damage: number
          effects: Json
          id: string
          player_user_id: string | null
        }
        Insert: {
          actor_id: string
          campaign_id: string
          change_id: string
          created_at?: string
          damage: number
          effects: Json
          id?: string
          player_user_id?: string | null
        }
        Update: {
          actor_id?: string
          campaign_id?: string
          change_id?: string
          created_at?: string
          damage?: number
          effects?: Json
          id?: string
          player_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trap_alerts_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trap_alerts_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trap_alerts_change_id_fkey"
            columns: ["change_id"]
            isOneToOne: false
            referencedRelation: "trap_changes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trap_alerts_player_user_id_fkey"
            columns: ["player_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      trap_answer_rows: {
        Row: {
          campaign_id: string
          check_result_id: string
          created_at: string
          row_id: string
        }
        Insert: {
          campaign_id: string
          check_result_id: string
          created_at?: string
          row_id: string
        }
        Update: {
          campaign_id?: string
          check_result_id?: string
          created_at?: string
          row_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trap_answer_rows_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trap_answer_rows_check_result_id_fkey"
            columns: ["check_result_id"]
            isOneToOne: true
            referencedRelation: "check_results"
            referencedColumns: ["id"]
          },
        ]
      }
      trap_changes: {
        Row: {
          campaign_id: string
          caught: Json | null
          created_at: string
          created_by: string | null
          id: string
          place_id: string
          row_id: string
          state: string
          trap_name: string
          undone: boolean
          updated_at: string
        }
        Insert: {
          campaign_id: string
          caught?: Json | null
          created_at?: string
          created_by?: string | null
          id?: string
          place_id: string
          row_id: string
          state: string
          trap_name: string
          undone?: boolean
          updated_at?: string
        }
        Update: {
          campaign_id?: string
          caught?: Json | null
          created_at?: string
          created_by?: string | null
          id?: string
          place_id?: string
          row_id?: string
          state?: string
          trap_name?: string
          undone?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trap_changes_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trap_changes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trap_changes_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
      trap_spring_lines: {
        Row: {
          campaign_id: string
          caught: Json
          change_id: string
          created_at: string
          id: string
          trap_name: string | null
          undone: boolean
          updated_at: string
        }
        Insert: {
          campaign_id: string
          caught: Json
          change_id: string
          created_at?: string
          id?: string
          trap_name?: string | null
          undone?: boolean
          updated_at?: string
        }
        Update: {
          campaign_id?: string
          caught?: Json
          change_id?: string
          created_at?: string
          id?: string
          trap_name?: string | null
          undone?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trap_spring_lines_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trap_spring_lines_change_id_fkey"
            columns: ["change_id"]
            isOneToOne: true
            referencedRelation: "trap_changes"
            referencedColumns: ["id"]
          },
        ]
      }
      travel_group_secrets: {
        Row: {
          campaign_id: string
          created_at: string
          id: string
          pending_place_id: string | null
          pending_place_name: string | null
          updated_at: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          id: string
          pending_place_id?: string | null
          pending_place_name?: string | null
          updated_at?: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          id?: string
          pending_place_id?: string | null
          pending_place_name?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "travel_group_secrets_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "travel_group_secrets_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "travel_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "travel_group_secrets_pending_place_id_fkey"
            columns: ["pending_place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
      travel_groups: {
        Row: {
          campaign_id: string
          created_at: string
          created_by: string | null
          day: number
          expedition_id: string
          forced: number
          gm_per_day: number | null
          group_number: number
          id: string
          pace: string
          pending_owed: number | null
          pending_place_id: string | null
          pending_place_name: string | null
          pending_route_id: string | null
          pending_terrain_id: string | null
          route_id: string | null
          spent: number
          terrain_id: string | null
          total: number
          undone: boolean
          updated_at: string
          version: number
        }
        Insert: {
          campaign_id: string
          created_at?: string
          created_by?: string | null
          day?: number
          expedition_id: string
          forced?: number
          gm_per_day?: number | null
          group_number: number
          id?: string
          pace?: string
          pending_owed?: number | null
          pending_place_id?: string | null
          pending_place_name?: string | null
          pending_route_id?: string | null
          pending_terrain_id?: string | null
          route_id?: string | null
          spent?: number
          terrain_id?: string | null
          total?: number
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Update: {
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          day?: number
          expedition_id?: string
          forced?: number
          gm_per_day?: number | null
          group_number?: number
          id?: string
          pace?: string
          pending_owed?: number | null
          pending_place_id?: string | null
          pending_place_name?: string | null
          pending_route_id?: string | null
          pending_terrain_id?: string | null
          route_id?: string | null
          spent?: number
          terrain_id?: string | null
          total?: number
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "travel_groups_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "travel_groups_campaign_id_group_number_fkey"
            columns: ["campaign_id", "group_number"]
            isOneToOne: false
            referencedRelation: "party_groups"
            referencedColumns: ["campaign_id", "number"]
          },
          {
            foreignKeyName: "travel_groups_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "travel_groups_expedition_id_fkey"
            columns: ["expedition_id"]
            isOneToOne: false
            referencedRelation: "expeditions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "travel_groups_pending_place_id_fkey"
            columns: ["pending_place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
      turn_actions: {
        Row: {
          action_id: string
          action_name: string
          actor_id: string
          campaign_id: string
          clock_seconds: number
          closed: string | null
          created_at: string
          created_by: string | null
          group_number: number
          id: string
          place_id: string | null
          undone: boolean
          updated_at: string
          version: number
          words: string | null
        }
        Insert: {
          action_id: string
          action_name: string
          actor_id: string
          campaign_id: string
          clock_seconds: number
          closed?: string | null
          created_at?: string
          created_by?: string | null
          group_number: number
          id?: string
          place_id?: string | null
          undone?: boolean
          updated_at?: string
          version?: number
          words?: string | null
        }
        Update: {
          action_id?: string
          action_name?: string
          actor_id?: string
          campaign_id?: string
          clock_seconds?: number
          closed?: string | null
          created_at?: string
          created_by?: string | null
          group_number?: number
          id?: string
          place_id?: string | null
          undone?: boolean
          updated_at?: string
          version?: number
          words?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "turn_actions_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turn_actions_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turn_actions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turn_actions_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
      turn_states: {
        Row: {
          campaign_id: string
          clock_seconds: number
          closed: boolean
          created_at: string
          created_by: string | null
          familiar: boolean
          group_number: number
          id: string
          undone: boolean
          updated_at: string
          version: number
        }
        Insert: {
          campaign_id: string
          clock_seconds: number
          closed?: boolean
          created_at?: string
          created_by?: string | null
          familiar: boolean
          group_number: number
          id?: string
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Update: {
          campaign_id?: string
          clock_seconds?: number
          closed?: boolean
          created_at?: string
          created_by?: string | null
          familiar?: boolean
          group_number?: number
          id?: string
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "turn_states_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turn_states_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      undoable_deletions: {
        Row: {
          name: string
        }
        Insert: {
          name: string
        }
        Update: {
          name?: string
        }
        Relationships: []
      }
      undoable_makings: {
        Row: {
          name: string
        }
        Insert: {
          name: string
        }
        Update: {
          name?: string
        }
        Relationships: []
      }
      undoable_tables: {
        Row: {
          name: string
        }
        Insert: {
          name: string
        }
        Update: {
          name?: string
        }
        Relationships: []
      }
      waiting_encounters: {
        Row: {
          campaign_id: string
          check_result_id: string | null
          created_at: string
          created_by: string | null
          dismissed_at: string | null
          expedition_id: string | null
          group_number: number | null
          id: string
          pieces: Json | null
          place_id: string | null
          started_at: string | null
          state: string
          undone: boolean
          updated_at: string
          version: number
          watch: string | null
          who: string[] | null
        }
        Insert: {
          campaign_id: string
          check_result_id?: string | null
          created_at?: string
          created_by?: string | null
          dismissed_at?: string | null
          expedition_id?: string | null
          group_number?: number | null
          id?: string
          pieces?: Json | null
          place_id?: string | null
          started_at?: string | null
          state?: string
          undone?: boolean
          updated_at?: string
          version?: number
          watch?: string | null
          who?: string[] | null
        }
        Update: {
          campaign_id?: string
          check_result_id?: string | null
          created_at?: string
          created_by?: string | null
          dismissed_at?: string | null
          expedition_id?: string | null
          group_number?: number | null
          id?: string
          pieces?: Json | null
          place_id?: string | null
          started_at?: string | null
          state?: string
          undone?: boolean
          updated_at?: string
          version?: number
          watch?: string | null
          who?: string[] | null
        }
        Relationships: [
          {
            foreignKeyName: "waiting_encounters_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waiting_encounters_check_result_id_fkey"
            columns: ["check_result_id"]
            isOneToOne: false
            referencedRelation: "check_results"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waiting_encounters_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waiting_encounters_expedition_id_fkey"
            columns: ["expedition_id"]
            isOneToOne: false
            referencedRelation: "expeditions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waiting_encounters_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
      way_reveals: {
        Row: {
          campaign_id: string
          created_at: string
          created_by: string | null
          id: string
          label: string | null
          pack_id: string
          route_entry_id: string
          shown: boolean
          undone: boolean
          updated_at: string
          version: number
        }
        Insert: {
          campaign_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          label?: string | null
          pack_id: string
          route_entry_id: string
          shown?: boolean
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Update: {
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          label?: string | null
          pack_id?: string
          route_entry_id?: string
          shown?: boolean
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "way_reveals_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "way_reveals_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      way_states: {
        Row: {
          campaign_id: string
          created_at: string
          created_by: string | null
          id: string
          label: string | null
          pack_id: string
          route_entry_id: string
          state: string
          undone: boolean
          updated_at: string
          version: number
        }
        Insert: {
          campaign_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          label?: string | null
          pack_id: string
          route_entry_id: string
          state: string
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Update: {
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          label?: string | null
          pack_id?: string
          route_entry_id?: string
          state?: string
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "way_states_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "way_states_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      weather_rolls: {
        Row: {
          campaign_id: string
          corrected_by: string | null
          created_at: string
          entered_at: string
          entered_by: string | null
          expedition_id: string | null
          icon: string | null
          id: string
          period: number
          result: string
          roll: string
          starts_at: number
          table_id: string
          tags: Json
          undone: boolean
          updated_at: string
          version: number
        }
        Insert: {
          campaign_id: string
          corrected_by?: string | null
          created_at?: string
          entered_at?: string
          entered_by?: string | null
          expedition_id?: string | null
          icon?: string | null
          id?: string
          period: number
          result: string
          roll: string
          starts_at?: number
          table_id: string
          tags?: Json
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Update: {
          campaign_id?: string
          corrected_by?: string | null
          created_at?: string
          entered_at?: string
          entered_by?: string | null
          expedition_id?: string | null
          icon?: string | null
          id?: string
          period?: number
          result?: string
          roll?: string
          starts_at?: number
          table_id?: string
          tags?: Json
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "weather_rolls_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weather_rolls_corrected_by_fkey"
            columns: ["corrected_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weather_rolls_entered_by_fkey"
            columns: ["entered_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weather_rolls_expedition_id_fkey"
            columns: ["expedition_id"]
            isOneToOne: false
            referencedRelation: "expeditions"
            referencedColumns: ["id"]
          },
        ]
      }
      xp_shares: {
        Row: {
          actor_id: string
          campaign_id: string
          created_at: string
          created_by: string | null
          given: number
          id: string
          parts: Json
          share_out: string
          undone: boolean
          updated_at: string
          version: number
        }
        Insert: {
          actor_id: string
          campaign_id: string
          created_at?: string
          created_by?: string | null
          given: number
          id?: string
          parts?: Json
          share_out: string
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Update: {
          actor_id?: string
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          given?: number
          id?: string
          parts?: Json
          share_out?: string
          undone?: boolean
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "xp_shares_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "xp_shares_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "xp_shares_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_level_grid: {
        Args: { asset: string; doors?: Json; feet: number; height: number; pixels: number; place: string; walls?: Json; width: number }
        Returns: {
          asset_id: string | null
          campaign_id: string
          created_at: string
          created_by: string | null
          doors: Json
          feet: number
          height: number
          id: string
          pixels: number
          place_id: string
          replaced: boolean
          undone: boolean
          updated_at: string
          version: number
          view_asset_id: string | null
          walls: Json
          width: number
        }
        SetofOptions: {
          from: "*"
          to: "level_grids"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      draw_level_grid: {
        Args: { doors?: Json; feet: number; height: number; place: string; walls?: Json; width: number }
        Returns: {
          asset_id: string | null
          campaign_id: string
          created_at: string
          created_by: string | null
          doors: Json
          feet: number
          height: number
          id: string
          pixels: number
          place_id: string
          replaced: boolean
          undone: boolean
          updated_at: string
          version: number
          view_asset_id: string | null
          walls: Json
          width: number
        }
        SetofOptions: {
          from: "*"
          to: "level_grids"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      add_to_town_shop: {
        Args: {
          campaign: string
          item?: string
          made?: Json
          make?: string
          shop: string
          town: string
          trade: string
        }
        Returns: {
          campaign_id: string
          created_at: string
          created_by: string | null
          id: string
          item: string
          make: string
          shop: string
          town_id: string
          trade: string
          undone: boolean
          updated_at: string
          value: Json | null
          what: string
        }
        SetofOptions: {
          from: "*"
          to: "town_shop_marks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      collect_left_item: { Args: { item: string }; Returns: string }
      destroy_treasure: {
        Args: {
          campaign: string
          how_many: number
          of_all: number
          the_key: string
          the_place: string
          thing_name: string
        }
        Returns: {
          campaign_id: string
          coin: string | null
          created_at: string
          given_to: string | null
          id: string
          name: string
          place_id: string
          qty: number
          row_key: string
          undone: boolean
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "place_units_gone"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      end_condition: {
        Args: { condition_id: string; line: string; seen_version?: number }
        Returns: string
      }
      hide_grid_reveal: {
        Args: { reveal: string }
        Returns: {
          campaign_id: string
          created_at: string
          created_by: string | null
          grid_id: string
          hidden: boolean
          id: string
          label: string | null
          squares: Json | null
          undone: boolean
          updated_at: string
          version: number
          whole: boolean
        }
        SetofOptions: {
          from: "*"
          to: "grid_reveals"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      hit_by_rule: {
        Args: {
          campaign: string
          condition?: Json
          entry_id: string
          party_group: number
          people: Json
          place: string
          rule_id: string
        }
        Returns: {
          campaign_id: string
          condition: Json | null
          created_at: string
          created_by: string | null
          entry_id: string
          group_number: number
          hits: Json
          id: string
          pack_id: string
          place_id: string
          place_name: string
          rule_id: string
          rule_name: string
          undone: boolean
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "rule_hits"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      ask_town_service: {
        Args: { actor: string; campaign: string; entry_key: string; ref?: string; words?: string }
        Returns: string
      }
      answer_service_ask: {
        Args: { ask: string; price: Json; seen_version?: number }
        Returns: string
      }
      buy_service_ask: {
        Args: { ask: string; container?: string; equipped?: boolean; seen_price: Json }
        Returns: string
      }
      drop_service_ask: {
        Args: { ask: string; seen_version: number }
        Returns: string
      }
      leave_for_service_ask: {
        Args: { ask: string; line: string; seen_price: Json; seen_version?: number }
        Returns: string
      }
      pay_service_ask: { Args: { ask: string; seen_price: Json }; Returns: string }
      service_asks_for_gm: { Args: { campaign: string }; Returns: Json }
      answer_shop_sale: {
        Args: { ask: string; price: Json; seen_version?: number }
        Returns: string
      }
      ask_town_shop_to_buy: {
        Args: {
          actor: string
          campaign: string
          entry_key: string
          how_many: number
          line: string
        }
        Returns: string
      }
      drop_shop_sale: {
        Args: { ask: string; seen_version: number }
        Returns: string
      }
      sell_in_town_shop: {
        Args: {
          actor: string
          campaign: string
          entry_key: string
          how_many: number
          line: string
          seen_price: Json
        }
        Returns: string
      }
      sell_shop_offer: {
        Args: { ask: string; seen_price: Json }
        Returns: string
      }
      shop_sale_for_players: {
        Args: {
          as_player?: string
          campaign: string
          entry_key: string
          who: string
        }
        Returns: Json
      }
      shop_sales_for_gm: { Args: { campaign: string }; Returns: Json }
      answer_shop_ask: {
        Args: { ask: string; days?: number; made?: Json; price: Json; seen_version?: number }
        Returns: string
      }
      ask_town_shop_in_words: {
        Args: { actor: string; campaign: string; entry_key: string; words: string }
        Returns: string
      }
      ask_in_town_shop: {
        Args: {
          actor: string
          campaign: string
          entry_key: string
          how_many: number
          make: string
          ref: string
          trade: string
        }
        Returns: string
      }
      buy_shop_ask: {
        Args: {
          ask: string
          container?: string
          equipped?: boolean
          seen_price: Json
        }
        Returns: string
      }
      drop_shop_ask: {
        Args: { ask: string; seen_version: number }
        Returns: string
      }
      order_shop_ask: {
        Args: { ask: string; seen_version: number }
        Returns: string
      }
      shop_asks_for_gm: { Args: { campaign: string }; Returns: Json }
      leave_at_town_service: {
        Args: {
          actor: string
          campaign: string
          entry_key: string
          line: string
          ref: string
          seen_price: Json
          seen_version?: number
        }
        Returns: string
      }
      leave_town_room: {
        Args: { actor: string; campaign: string; room: string }
        Returns: string
      }
      lifestyle_days_due: {
        Args: { as_player?: string; campaign: string }
        Returns: Json
      }
      lifestyles_for_gm: {
        Args: { campaign: string }
        Returns: Json
      }
      lifestyles_for_players: {
        Args: { as_player?: string; campaign: string; who: string }
        Returns: Json
      }
      answer_town_leaving: {
        Args: {
          campaign: string
          keep: number
          question: string
          seen_price: Json
        }
        Returns: string
      }
      town_rooms_left: {
        Args: { as_player?: string; campaign: string }
        Returns: Json
      }
      end_town_rest: {
        Args: { campaign: string; rest: string }
        Returns: string
      }
      heal_in_town: {
        Args: { actor: string; campaign: string; rolls: Json }
        Returns: string
      }
      prepare_in_town: {
        Args: { actor: string; campaign: string; kept?: Json; ready: Json }
        Returns: string
      }
      rest_in_town: {
        Args: { actor: string; campaign: string; how: string }
        Returns: string
      }
      set_town_rest_end: {
        Args: { campaign: string; ends: number; rest: string }
        Returns: string
      }
      town_rest_for_players: {
        Args: { as_player?: string; campaign: string; who: string }
        Returns: Json
      }
      town_waking: { Args: { campaign: string; who: string }; Returns: Json }
      town_rests_for_gm: { Args: { campaign: string }; Returns: Json }
      pay_lifestyle_day: {
        Args: { actor: string; campaign: string; seen_price: Json }
        Returns: string
      }
      left_item_answers: {
        Args: { as_player?: string; campaign: string }
        Returns: Json
      }
      ask_stored_coins: {
        Args: {
          actor: string
          campaign: string
          coin: string
          entry_key: string
          how_many: number
          seen_fee: Json
        }
        Returns: string
      }
      cancel_stored_coins: { Args: { ask: string }; Returns: string }
      give_stored_coins: {
        Args: { ask: string; fee: Json; seen_fee: Json }
        Returns: string
      }
      store_coins_in_town: {
        Args: {
          actor: string
          campaign: string
          coin: string
          entry_key: string
          how_many: number
        }
        Returns: string
      }
      stored_coins_for_gm: { Args: { campaign: string }; Returns: Json }
      stored_coins_for_players: {
        Args: {
          as_player?: string
          campaign: string
          entry_key: string
          who: string
        }
        Returns: Json
      }
      take_stored_coins: {
        Args: {
          actor: string
          campaign: string
          coin: string
          entry_key: string
          how_many: number
        }
        Returns: string
      }
      left_items_for_gm: { Args: { campaign: string }; Returns: Json }
      left_items_for_players: {
        Args: { as_player?: string; campaign: string; who: string }
        Returns: Json
      }
      give_up_town_room: {
        Args: { actor: string; campaign: string; room: string }
        Returns: string
      }
      pay_town_night: {
        Args: { actor: string; campaign: string; seen_price: Json }
        Returns: string
      }
      level_for_players: {
        Args: { grid: string; party_group?: number }
        Returns: Json
      }
      level_phase: { Args: { actor: string; campaign: string }; Returns: string }
      level_take_backs: {
        Args: { campaign: string }
        Returns: {
          grid_id: string
          take_backs: number
        }[]
      }
      levels_for_players: {
        Args: { campaign: string; party_group?: number }
        Returns: {
          grid_id: string
          place_id: string
          revealed: boolean
          visited: boolean
        }[]
      }
      mark_condition: {
        Args: {
          condition_id?: string
          custom_name?: string
          custom_words?: string
          how_many: number
          line: string
          seen_version?: number
        }
        Returns: string
      }
      pick_lifestyle: {
        Args: { actor: string; campaign: string; way: string }
        Returns: string
      }
      place_party: {
        Args: {
          campaign: string
          explored?: Json
          grid: string
          party_group: number
          sight?: Json
          x: number
          y: number
        }
        Returns: {
          at_col: number
          at_row: number
          campaign_id: string
          clock_seconds: number
          created_at: string
          created_by: string | null
          explored: Json
          feet: number
          grid_id: string
          group_number: number
          id: string
          kind: string
          path: Json
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "grid_moves"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      refuse_left_item: { Args: { item: string }; Returns: string }
      reveal_grid: {
        Args: { grid: string; label?: string; squares?: Json; whole?: boolean }
        Returns: {
          campaign_id: string
          created_at: string
          created_by: string | null
          grid_id: string
          hidden: boolean
          id: string
          label: string | null
          squares: Json | null
          undone: boolean
          updated_at: string
          version: number
          whole: boolean
        }
        SetofOptions: {
          from: "*"
          to: "grid_reveals"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      call_scene_vote: {
        Args: { actor?: string; campaign: string }
        Returns: {
          called_by: string | null
          campaign_id: string
          created_at: string
          ends_at: string | null
          group_number: number
          id: string
          length_seconds: number
          paused_seconds: number | null
          result: string | null
          state: string
          undone: boolean
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "scene_votes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      cast_scene_ballot: {
        Args: { choice: string; vote: string }
        Returns: {
          called_by: string | null
          campaign_id: string
          created_at: string
          ends_at: string | null
          group_number: number
          id: string
          length_seconds: number
          paused_seconds: number | null
          result: string | null
          state: string
          undone: boolean
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "scene_votes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      end_group_night: {
        Args: {
          campaign: string
          days?: Json
          next_due?: Json
          night: string
          results: Json
          seen_version: number
        }
        Returns: {
          campaign_id: string
          created_at: string
          id: string
          seconds: number
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "campaign_clocks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      end_night: {
        Args: {
          campaign: string
          days?: Json
          next_due?: Json
          night: string
          results: Json
          seen_version: number
        }
        Returns: {
          campaign_id: string
          created_at: string
          id: string
          seconds: number
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "campaign_clocks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      end_scene_vote: {
        Args: { vote: string }
        Returns: {
          called_by: string | null
          campaign_id: string
          created_at: string
          ends_at: string | null
          group_number: number
          id: string
          length_seconds: number
          paused_seconds: number | null
          result: string | null
          state: string
          undone: boolean
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "scene_votes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      roll_earlier_level: {
        Args: {
          actor: string
          at_level: number
          campaign: string
          class_at: number
          kind: string
          picks: Json
        }
        Returns: {
          actor_event_id: string | null
          actor_id: string
          campaign_id: string
          class_index: number
          created_at: string
          created_by: string | null
          id: string
          kind: string
          level: number
          picks: Json
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "earlier_rolls"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      scene_suggestions_now: {
        Args: { campaign: string }
        Returns: {
          actor_id: string
          doors: Json
          feet: number
          grid_id: string
          group_number: number
          kind: string
          mine: boolean
          passed: boolean
          path: Json
          place_id: string
          place_name: string
          rest_length: string
          route_id: string
          said_at: string
          suggestion_id: string
          to_gm: boolean
          wait_for: string
          way_by: string
        }[]
      }
      pass_on_scene_suggestion: {
        Args: { suggestion: string }
        Returns: {
          actor_id: string
          campaign_id: string
          created_at: string
          doors: Json | null
          ended_at: string | null
          ended_by: string | null
          feet: number | null
          grid_id: string | null
          id: string
          kind: string
          passed_at: string | null
          passed_by: string | null
          path: Json | null
          place_id: string | null
          player_user_id: string | null
          rest_length: string | null
          route_id: string | null
          to_gm: boolean
          undone: boolean
          updated_at: string
          wait_for: string | null
          way_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "scene_suggestions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      put_away_scene_suggestion: {
        Args: { suggestion: string }
        Returns: {
          actor_id: string
          campaign_id: string
          created_at: string
          doors: Json | null
          ended_at: string | null
          ended_by: string | null
          feet: number | null
          grid_id: string | null
          id: string
          kind: string
          passed_at: string | null
          passed_by: string | null
          path: Json | null
          place_id: string | null
          player_user_id: string | null
          rest_length: string | null
          route_id: string | null
          to_gm: boolean
          undone: boolean
          updated_at: string
          wait_for: string | null
          way_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "scene_suggestions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      send_scene_suggestion: {
        Args: { actor: string; what: Json }
        Returns: {
          actor_id: string
          campaign_id: string
          created_at: string
          doors: Json | null
          ended_at: string | null
          ended_by: string | null
          feet: number | null
          grid_id: string | null
          id: string
          kind: string
          passed_at: string | null
          passed_by: string | null
          path: Json | null
          place_id: string | null
          player_user_id: string | null
          rest_length: string | null
          route_id: string | null
          to_gm: boolean
          undone: boolean
          updated_at: string
          wait_for: string | null
          way_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "scene_suggestions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      scene_votes_now: {
        Args: { campaign: string }
        Returns: {
          called_by: string
          ends_at: string
          group_number: number
          length_seconds: number
          my_choice: string
          result: string
          seconds_left: number
          state: string
          vote_id: string
        }[]
      }
      campaign_timer_now: {
        Args: { campaign: string }
        Returns: {
          ends_at: string
          minutes: number
          paused: boolean
          seconds_left: number
          vote_minutes: number
        }[]
      }
      go_on_scene_vote: { Args: { vote: string }; Returns: undefined }
      go_on_timer: { Args: { campaign: string }; Returns: undefined }
      pause_scene_vote: { Args: { vote: string }; Returns: undefined }
      pause_timer: { Args: { campaign: string }; Returns: undefined }
      set_in_town_shop: {
        Args: {
          campaign: string
          item?: string
          make?: string
          shop: string
          town: string
          trade?: string
          value: Json
          what: string
        }
        Returns: {
          campaign_id: string
          created_at: string
          created_by: string | null
          id: string
          item: string
          make: string
          shop: string
          town_id: string
          trade: string
          undone: boolean
          updated_at: string
          value: Json | null
          what: string
        }
        SetofOptions: {
          from: "*"
          to: "town_shop_marks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_left_item: {
        Args: { answer: string; days: number; item: string }
        Returns: string
      }
      set_vote_minutes: {
        Args: { campaign: string; minutes: number }
        Returns: undefined
      }
      set_dawn_and_dusk: {
        Args: { campaign: string; dawn: number | null; dusk: number | null }
        Returns: string
      }
      share_town_room: {
        Args: { campaign: string; room: string; sharers: string[] }
        Returns: string | null
      }
      start_timer: {
        Args: { campaign: string; minutes: number }
        Returns: undefined
      }
      stop_timer: { Args: { campaign: string }; Returns: undefined }
      character_dies: { Args: { actor: string }; Returns: undefined }
      choose_exploration: {
        Args: { place: string; way: string }
        Returns: {
          campaign_id: string
          created_at: string
          created_by: string | null
          id: string
          outdoors: boolean | null
          over_mark: boolean
          place_id: string
          undone: boolean
          updated_at: string
          way: string | null
        }
        SetofOptions: {
          from: "*"
          to: "exploration_choices"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      mark_outdoors: {
        Args: { outdoors: boolean; place: string }
        Returns: {
          campaign_id: string
          created_at: string
          created_by: string | null
          id: string
          outdoors: boolean | null
          over_mark: boolean
          place_id: string
          undone: boolean
          updated_at: string
          way: string | null
        }
        SetofOptions: {
          from: "*"
          to: "exploration_choices"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      group_exploration: {
        Args: { as_player?: string; campaign: string }
        Returns: {
          group_number: number
          outdoors: boolean
          way: string
        }[]
      }
      money_changer_for_gm: {
        Args: { campaign: string; entry_key: string; town: string }
        Returns: Json
      }
      money_changer_for_players: {
        Args: {
          as_player?: string
          campaign: string
          entry_key: string
          who: string
        }
        Returns: Json
      }
      town_shop_for_gm: {
        Args: { campaign: string; shop: string; town: string }
        Returns: Json
      }
      town_shop_for_players: {
        Args: {
          as_player?: string
          campaign: string
          entry_key: string
          who: string
        }
        Returns: Json
      }
      visited_place_names: {
        Args: { as_player?: string; campaign: string }
        Returns: {
          above: Json
          at: number
          group_number: number
          kind: string
          place_id: string
          place_name: string
          place_number: string
        }[]
      }
      watched_group: {
        Args: { as_player?: string; campaign: string }
        Returns: number
      }
      places_to_suggest: {
        Args: { as_player?: string; campaign: string }
        Returns: {
          above: Json
          at: number
          group_number: number
          kind: string
          place_id: string
          place_name: string
          place_number: string
        }[]
      }
      scene_place_rows: {
        Args: { as_player?: string; campaign: string }
        Returns: {
          group_number: number
          place_id: string
          place_name: string
          show_id: string
          words: Json
        }[]
      }
      archive_hook: {
        Args: {
          send: string
        }
        Returns: {
          about: string
          campaign_id: string
          created_at: string
          id: string
          kind: string
          mark: string
          player_user_id: string | null
          undone: boolean
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "player_marks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      put_night_away: {
        Args: { campaign: string; night: string }
        Returns: {
          began_at: number
          broken: boolean
          campaign_id: string
          closed: string | null
          created_at: string
          created_by: string | null
          ends_at: number
          expedition_id: string
          group_number: number
          id: string
          undone: boolean
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "group_nights"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      put_notice_away: {
        Args: {
          campaign: string
          notice_about: string
          notice_kind: string
        }
        Returns: {
          about: string
          campaign_id: string
          created_at: string
          id: string
          kind: string
          mark: string
          player_user_id: string | null
          undone: boolean
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "player_marks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      send_places: {
        Args: { as_player?: string; campaign: string }
        Returns: {
          area_name: string
          clock_seconds: number
          place_name: string
          send_id: string
        }[]
      }
      write_player_notes: {
        Args: {
          body: string
          campaign: string
          was_version?: number
        }
        Returns: {
          body: string
          campaign_id: string
          created_at: string
          id: string
          player_user_id: string | null
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "player_notes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      send_door_ties: {
        Args: { grid: string; shape?: string; sights?: Json; ties: Json; ways: Json }
        Returns: undefined
      }
      send_doors_of_levels: { Args: { levels: Json }; Returns: string[] }
      send_level_drawing: {
        Args: {
          as_of: number
          drawing: Json
          grid: string
          party_group: number
        }
        Returns: undefined
      }
      send_level_view: {
        Args: { as_of: number; asset: string; grid: string; replaces: string }
        Returns: string[]
      }
      set_level_group_view: {
        Args: {
          as_of?: number
          asset: string
          grid: string
          party_group: number
        }
        Returns: {
          asset_id: string | null
          campaign_id: string
          created_at: string
          created_by: string | null
          grid_id: string
          group_number: number
          id: string
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "level_grid_views"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      magic_item_rows: {
        Args: { campaign: string; item_key?: string; the_line?: string; the_place?: string }
        Returns: Json
      }
      magic_rows_shown: {
        Args: { campaign: string }
        Returns: {
          line_id: string
          name: string
          properties: Json
        }[]
      }
      show_magic_row: {
        Args: {
          campaign: string
          item_key?: string
          magic_row: string
          show_it: boolean
          the_line?: string
          the_place?: string
        }
        Returns: {
          book_order: number
          campaign_id: string
          created_at: string
          face: string
          id: string
          lead: string
          magic_item_id: string
          row_id: string
          shown: boolean
          shown_at: string
          undone: boolean
          updated_at: string
          words: string
        }
        SetofOptions: {
          from: "*"
          to: "magic_row_shows"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      hide_picture: {
        Args: {
          campaign: string
          pack: string
          party_group: number
          the_entry: string
          the_kind: string
        }
        Returns: {
          alt: string
          asset_id: string
          campaign_id: string
          carried: boolean
          created_at: string
          created_by: string | null
          entry_id: string
          entry_kind: string
          entry_name: string
          group_number: number
          id: string
          pack_id: string
          replaced: boolean
          replaced_at: string | null
          shown: boolean
          shown_at: string
          undone: boolean
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "picture_shows"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      pick_owed: {
        Args: {
          actor: string
          campaign: string
          list?: string
          spells?: string[]
        }
        Returns: undefined
      }
      pick_patron: {
        Args: {
          actor: string
          campaign: string
          garb?: string[]
          patron: string
        }
        Returns: undefined
      }
      picture_eye: {
        Args: {
          campaign: string
          pack: string
          party_group: number
          the_entry: string
          the_kind: string
        }
        Returns: {
          alt: string
          picture_path: string
          shown: boolean
        }[]
      }
      added_notes: {
        Args: { campaign: string }
        Returns: {
          player_user_id: string
          kind: string
          what: string
          qty: number
          actor_id: string
          location_id: string
          first_seq: number
          through: number
        }[]
      }
      take_back_added: {
        Args: { campaign: string; player: string; through: number }
        Returns: Json
      }
      put_added_away: {
        Args: { campaign: string; player: string; through: number }
        Returns: {
          campaign_id: string
          created_at: string
          id: string
          player_user_id: string | null
          through_seq: number
          undone: boolean
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "added_note_marks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      put_picture_away: {
        Args: {
          campaign: string
          players_copy: string
        }
        Returns: {
          asset_id: string
          campaign_id: string
          created_at: string
          id: string
          player_user_id: string | null
          undone: boolean
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "picture_put_aways"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      show_picture: {
        Args: {
          campaign: string
          pack: string
          party_group: number
          players_copy: string
          the_entry: string
          the_kind: string
        }
        Returns: {
          alt: string
          asset_id: string
          campaign_id: string
          carried: boolean
          created_at: string
          created_by: string | null
          entry_id: string
          entry_kind: string
          entry_name: string
          group_number: number
          id: string
          pack_id: string
          replaced: boolean
          replaced_at: string | null
          shown: boolean
          shown_at: string
          undone: boolean
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "picture_shows"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      shown_pictures: {
        Args: { as_player?: string; campaign: string }
        Returns: {
          alt: string
          asset_id: string
          group_number: number
        }[]
      }
      show_place_row: {
        Args: {
          book_row: string
          party_group: number
          show_it: boolean
          tapped_row?: number
          the_place: string
        }
        Returns: {
          book_order: number
          campaign_id: string
          carried: boolean
          created_at: string
          created_by: string | null
          group_number: number
          id: string
          place_id: string
          replaced: boolean
          row_id: string
          shown: boolean
          shown_at: string
          table_row: number | null
          undone: boolean
          updated_at: string
          words: Json
        }
        SetofOptions: {
          from: "*"
          to: "place_row_shows"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      step_party: {
        Args: {
          campaign: string
          explored?: Json
          grid: string
          party_group: number
          path: Json
          sight?: Json
        }
        Returns: {
          at_col: number
          at_row: number
          campaign_id: string
          clock_seconds: number
          created_at: string
          created_by: string | null
          explored: Json
          feet: number
          grid_id: string
          group_number: number
          id: string
          kind: string
          path: Json
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "grid_moves"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      add_arrival_picture: { Args: { arrival: string; campaign: string; players_copy: string }; Returns: string }
      add_camp_fuel: {
        Args: {
          actor: string
          camp: string
          line: string
          qty: number
          seconds_each: number
        }
        Returns: {
          actor_id: string
          at: number
          camp_id: string
          campaign_id: string
          created_at: string
          created_by: string | null
          detail: Json
          food_kind: string | null
          food_name: string | null
          from_pot: boolean
          group_number: number
          id: string
          kind: string
          line_id: string | null
          outcome: string | null
          qty: number
          seconds: number
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "camp_entries"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      add_party_xp: {
        Args: {
          amount: number
          campaign: string
          from_kind?: string
          from_ref?: string
          source: string
          what: string
        }
        Returns: {
          amount: number
          campaign_id: string
          created_at: string
          created_by: string | null
          from_kind: string | null
          from_ref: string | null
          id: string
          removed: boolean
          shared_in: string | null
          source: string
          undone: boolean
          updated_at: string
          version: number
          what: string
        }
        SetofOptions: {
          from: "*"
          to: "party_xp_lines"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      add_place_piece: {
        Args: { body: string; kind: string; place: string }
        Returns: {
          asset_id: string | null
          body: string
          campaign_id: string
          created_at: string
          created_by: string | null
          gm_stat_line: string
          gm_trigger: string
          gm_value: string
          id: string
          kind: string
          lead: string | null
          place_id: string
          position: number
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "place_pieces"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      add_reminder: {
        Args: {
          campaign: string
          chance?: Json
          encounter_check: boolean
          every_unit: string
          every_value: number
          is_public: boolean
          kind: string
          label: string
          note?: string
          table_id?: string
        }
        Returns: {
          active: boolean
          anchor: number
          campaign_id: string
          chance: Json | null
          created_at: string
          created_by: string | null
          encounter_check: boolean
          every_unit: string
          every_value: number
          id: string
          is_public: boolean
          kind: string
          label: string
          note: string | null
          table_id: string | null
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "reminders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      add_spell_book: {
        Args: { actor: string; name: string }
        Returns: {
          actor_id: string
          campaign_id: string
          created_at: string
          id: string
          name: string
          place: number
          spells: Json
          state: string | null
          undone: boolean
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "spell_books"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      add_status: {
        Args: {
          actors: string[]
          campaign: string
          caster?: string
          condition_id?: string
          end_status?: string
          icon?: string
          length_figures?: Json
          levels?: Json
          note?: string
          secret?: boolean
          source?: string
          stacking?: boolean
          status_name: string
          timer_seconds?: number
          timer_unit?: string
          until_rest?: boolean
        }
        Returns: {
          actor_id: string
          campaign_id: string
          caster_id: string | null
          condition_id: string | null
          created_at: string
          end_reason: string | null
          ended_at: number | null
          ended_for: string | null
          ends_at: number | null
          icon: string | null
          id: string
          length_figures: Json | null
          level: number | null
          levels: Json | null
          name: string
          note: string | null
          secret: boolean
          source: string
          stacking: boolean
          stacks: number
          started_at: number
          total_seconds: number | null
          undone: boolean
          unit: string | null
          until_rest: boolean
          updated_at: string
          version: number
        }[]
        SetofOptions: {
          from: "*"
          to: "character_statuses"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      advance_clock: {
        Args: {
          by_seconds: number
          campaign: string
          days?: Json
          rest?: Json
          seen_version?: number
        }
        Returns: {
          campaign_id: string
          created_at: string
          id: string
          seconds: number
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "campaign_clocks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      allow_training: {
        Args: {
          seen_version?: number
          training: string
        }
        Returns: {
          actor_id: string
          campaign_id: string
          cost: Json
          created_at: string
          created_by: string | null
          id: string
          level: number
          mentor_id: string | null
          mentor_name: string | null
          request_id: string | null
          started_clock: number | null
          state: string
          undone: boolean
          updated_at: string
          version: number
          weeks: number
        }
        SetofOptions: {
          from: "*"
          to: "trainings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      answer_character_switch: {
        Args: { approve: boolean; seen_version?: number; switch: string }
        Returns: {
          actor_id: string
          answered_at: string | null
          answered_by: string | null
          campaign_id: string
          created_at: string
          end_reason: string | null
          expedition_id: string
          id: string
          player_user_id: string | null
          status: string
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "character_switches"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      answer_encounter: {
        Args: {
          answer: string
          distance?: number
          encounter: string
          kind: string
          other_name: string
          run: number
          unit?: string
        }
        Returns: {
          answer: string | null
          campaign_id: string
          created_at: string
          created_by: string | null
          distance: number | null
          encounter_id: string
          group_number: number | null
          id: string
          kind: string
          other_name: string
          run: number
          undone: boolean
          unit: string | null
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "encounter_answers"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      answer_group_rest: {
        Args: { answer: string; campaign: string; group_no: number }
        Returns: {
          actor_id: string
          called_at: number | null
          called_by: string | null
          campaign_id: string
          chosen_at: number | null
          created_at: string
          id: string
          next_due: Json | null
          period_from: number | null
          pushed_on_at: number | null
          pushing_at: number | null
          rested_at: number | null
          updated_at: string
          version: number
        }[]
        SetofOptions: {
          from: "*"
          to: "character_rests"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      answer_invitation: {
        Args: { accept: boolean; invitation: string }
        Returns: undefined
      }
      answer_request: {
        Args: {
          answer: Json
          cost_seconds?: number
          cost_text?: string
          request: string
          seen_version?: number
        }
        Returns: {
          actor_id: string | null
          answer: Json | null
          answer_kind: string
          answered_at: string | null
          answered_by: string | null
          campaign_id: string
          cost_text: string
          created_at: string
          created_by: string | null
          direction: string
          entry: Json | null
          expedition_id: string | null
          group_number: number | null
          id: string
          kind: string
          prompt: Json
          replied_at: string | null
          reply: string | null
          requester_id: string | null
          status: string
          text: string
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      answer_rest: {
        Args: { actors: string[]; answer: string }
        Returns: {
          actor_id: string
          called_at: number | null
          called_by: string | null
          campaign_id: string
          chosen_at: number | null
          created_at: string
          id: string
          next_due: Json | null
          period_from: number | null
          pushed_on_at: number | null
          pushing_at: number | null
          rested_at: number | null
          updated_at: string
          version: number
        }[]
        SetofOptions: {
          from: "*"
          to: "character_rests"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      answer_safe_place: {
        Args: { expedition: string; safe: boolean }
        Returns: {
          campaign_id: string
          created_at: string
          ended_at: number | null
          ended_safe: boolean | null
          id: string
          mode: string
          safe_paths: boolean
          session_id: string | null
          started_at: number
          started_by: string | null
          steps_from: number | null
          summary: Json | null
          undone: boolean
          updated_at: string
          version: number
          who_went: string[]
        }
        SetofOptions: {
          from: "*"
          to: "expeditions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      answer_secret_activity: {
        Args: {
          all_left?: boolean
          answer: Json
          request: string
          seen_version?: number
          spend?: number
        }
        Returns: {
          actor_id: string | null
          answer: Json | null
          answer_kind: string
          answered_at: string | null
          answered_by: string | null
          campaign_id: string
          cost_text: string
          created_at: string
          created_by: string | null
          direction: string
          entry: Json | null
          expedition_id: string | null
          group_number: number | null
          id: string
          kind: string
          prompt: Json
          replied_at: string | null
          reply: string | null
          requester_id: string | null
          status: string
          text: string
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      answer_sheet_change: {
        Args: {
          approve: boolean
          change: string
          reason?: string
          seen_version?: number
        }
        Returns: {
          actor_id: string
          answered_at: string | null
          answered_by: string | null
          campaign_id: string
          created_at: string
          created_by: string | null
          field: string
          from_value: number | null
          id: string
          label: string
          reason: string
          requester_id: string | null
          status: string
          to_value: number
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "sheet_changes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      apply_activity: {
        Args: {
          activity_id: string
          activity_name: string
          actors: string[]
          campaign: string
          finder: string
          group_no: number
          outcome: string
          rolls: Json
          spend: number
          yield_category?: string
          yield_entry?: string
          yield_name?: string
          yield_qty?: number
          yield_slots?: number
          yield_stack?: number
          yield_weight?: number
        }
        Returns: {
          activity_id: string
          activity_name: string
          actor_ids: string[]
          campaign_id: string
          created_at: string
          created_by: string | null
          day: number | null
          expedition_id: string
          finder_id: string | null
          group_number: number
          id: string
          outcome: string
          rolls: Json
          spent: number
          travel_group_id: string | null
          undone: boolean
          updated_at: string
          version: number
          yield_line_id: string | null
          yield_name: string | null
          yield_qty: number
        }
        SetofOptions: {
          from: "*"
          to: "activity_runs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      apply_camps: {
        Args: { campaign: string; camps: string[]; results?: Json }
        Returns: {
          applied_at: number | null
          campaign_id: string
          created_at: string
          created_by: string | null
          day: number
          expedition_id: string
          fire_name: string | null
          fire_type_id: string | null
          fuel_item: string | null
          group_number: number
          id: string
          quick: boolean
          undone: boolean
          updated_at: string
          version: number
        }[]
        SetofOptions: {
          from: "*"
          to: "camps"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      arrival_not_now: { Args: { arrival: string; campaign: string }; Returns: undefined }
      ask_for_thing: {
        Args: {
          actor: string
          body: string
          campaign: string
          on_day: number
          prompt?: Json
        }
        Returns: {
          actor_id: string | null
          answer: Json | null
          answer_kind: string
          answered_at: string | null
          answered_by: string | null
          campaign_id: string
          cost_text: string
          created_at: string
          created_by: string | null
          direction: string
          entry: Json | null
          expedition_id: string | null
          group_number: number | null
          id: string
          kind: string
          prompt: Json
          replied_at: string | null
          reply: string | null
          requester_id: string | null
          status: string
          text: string
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      ask_or_invite: {
        Args: { actor: string; ask: boolean; company: string }
        Returns: string
      }
      ask_requests: {
        Args: {
          body?: string
          campaign: string
          kind: string
          prompt?: Json
          who: string
        }
        Returns: {
          actor_id: string | null
          answer: Json | null
          answer_kind: string
          answered_at: string | null
          answered_by: string | null
          campaign_id: string
          cost_text: string
          created_at: string
          created_by: string | null
          direction: string
          entry: Json | null
          expedition_id: string | null
          group_number: number | null
          id: string
          kind: string
          prompt: Json
          replied_at: string | null
          reply: string | null
          requester_id: string | null
          status: string
          text: string
          undone: boolean
          updated_at: string
          version: number
        }[]
        SetofOptions: {
          from: "*"
          to: "requests"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      ask_training: {
        Args: {
          actor: string
          body?: string
          campaign: string
          coins: Json
          mentor?: string
          to_level: number
          weeks_count: number
        }
        Returns: {
          actor_id: string
          campaign_id: string
          cost: Json
          created_at: string
          created_by: string | null
          id: string
          level: number
          mentor_id: string | null
          mentor_name: string | null
          request_id: string | null
          started_clock: number | null
          state: string
          undone: boolean
          updated_at: string
          version: number
          weeks: number
        }
        SetofOptions: {
          from: "*"
          to: "trainings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      back_at_place: { Args: { visit: string }; Returns: number }
      break_night: {
        Args: { campaign: string; night: string }
        Returns: {
          began_at: number
          broken: boolean
          campaign_id: string
          closed: string | null
          created_at: string
          created_by: string | null
          ends_at: number
          expedition_id: string
          group_number: number
          id: string
          undone: boolean
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "group_nights"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      buy_at_town_inn: {
        Args: {
          actor: string
          campaign: string
          entry_key: string
          how_many: number
          ref: string
          seen_price: Json
        }
        Returns: string
      }
      buy_in_town_shop: {
        Args: {
          actor: string
          campaign: string
          container?: string
          entry_key: string
          equipped?: boolean
          how_many: number
          make: string
          ref: string
          seen_price: Json
          trade: string
        }
        Returns: string
      }
      buy_service_thing: {
        Args: {
          actor: string
          campaign: string
          container?: string
          entry_key: string
          equipped?: boolean
          how_many: number
          ref: string
          seen_price: Json
        }
        Returns: string
      }
      change_coins_in_town: {
        Args: {
          actor: string
          campaign: string
          coin: string
          entry_key: string
          how_many: number
          into_coin: string
          seen: Json
        }
        Returns: string
      }
      call_rest: {
        Args: { actor: string }
        Returns: {
          actor_id: string
          called_at: number | null
          called_by: string | null
          campaign_id: string
          chosen_at: number | null
          created_at: string
          id: string
          next_due: Json | null
          period_from: number | null
          pushed_on_at: number | null
          pushing_at: number | null
          rested_at: number | null
          updated_at: string
          version: number
        }[]
        SetofOptions: {
          from: "*"
          to: "character_rests"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      camp_sleep: {
        Args: {
          actor: string
          camp: string
          difficulty?: string
          outcome?: string
          roll?: string
        }
        Returns: {
          actor_id: string
          at: number
          camp_id: string
          campaign_id: string
          created_at: string
          created_by: string | null
          detail: Json
          food_kind: string | null
          food_name: string | null
          from_pot: boolean
          group_number: number
          id: string
          kind: string
          line_id: string | null
          outcome: string | null
          qty: number
          seconds: number
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "camp_entries"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      camp_talk: {
        Args: { actor: string; camp: string; outcome: string }
        Returns: {
          actor_id: string
          at: number
          camp_id: string
          campaign_id: string
          created_at: string
          created_by: string | null
          detail: Json
          food_kind: string | null
          food_name: string | null
          from_pot: boolean
          group_number: number
          id: string
          kind: string
          line_id: string | null
          outcome: string | null
          qty: number
          seconds: number
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "camp_entries"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      campaign_calendars: {
        Args: { campaign: string }
        Returns: {
          data: Json
          id: string
          name: string
          pack_entry_id: string
          pack_id: string
          preferred: boolean
        }[]
      }
      campaign_exceptions: {
        Args: { campaign: string }
        Returns: {
          id: string
          overrides: Json
        }[]
      }
      campaign_library: {
        Args: {
          after_id?: string
          campaign: string
          packs?: string[]
          page_size?: number
        }
        Returns: {
          data: Json
          id: string
          kind: string
          name: string
          pack_entry_id: string
          pack_id: string
          removed: boolean
        }[]
      }
      campaign_rules: {
        Args: { campaign: string; held?: Json; known?: number }
        Returns: Json
      }
      campaign_ways_on:
        | {
            Args: { campaign: string }
            Returns: {
              elsewhere: boolean
              group_number: number
              route_id: string
              to_area_name: string
              to_name: string
              to_number: string
              to_place_id: string
              ways: Json
            }[]
          }
        | {
            Args: { as_player: string; campaign: string }
            Returns: {
              elsewhere: boolean
              group_number: number
              route_id: string
              to_area_name: string
              to_name: string
              to_number: string
              to_place_id: string
              ways: Json
            }[]
          }
      cancel_invitation: { Args: { invitation: string }; Returns: undefined }
      cast_spell: {
        Args: {
          actor: string
          burn_seconds?: number
          change: number
          concentration?: boolean
          condition_id?: string
          cumulative?: boolean
          length_figures?: Json
          light_name?: string
          light_type?: string
          reversed?: boolean
          reversed_at_cast?: boolean
          spell: string
          spell_level: number
          spell_name?: string
          targets?: string[]
          timer_seconds?: number
          timer_unit?: string
          until_rest?: boolean
          uses_per_day?: number
          warn_seconds?: number
        }
        Returns: Json
      }
      change_expedition_method: {
        Args: { expedition: string; mode_id: string }
        Returns: {
          campaign_id: string
          created_at: string
          ended_at: number | null
          ended_safe: boolean | null
          id: string
          mode: string
          safe_paths: boolean
          session_id: string | null
          started_at: number
          started_by: string | null
          steps_from: number | null
          summary: Json | null
          undone: boolean
          updated_at: string
          version: number
          who_went: string[]
        }
        SetofOptions: {
          from: "*"
          to: "expeditions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      change_trap: {
        Args: {
          book_row: string
          campaign: string
          place: string
          to_state: string
        }
        Returns: {
          campaign_id: string
          caught: Json | null
          created_at: string
          created_by: string | null
          id: string
          place_id: string
          row_id: string
          state: string
          trap_name: string
          undone: boolean
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "trap_changes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      choose_party_group: {
        Args: { actor: string; to_group?: number }
        Returns: {
          actor_id: string
          campaign_id: string
          created_at: string
          group_number: number
          id: string
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "party_group_members"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      choose_rest: {
        Args: { actors: string[]; resting: boolean }
        Returns: {
          actor_id: string
          called_at: number | null
          called_by: string | null
          campaign_id: string
          chosen_at: number | null
          created_at: string
          id: string
          next_due: Json | null
          period_from: number | null
          pushed_on_at: number | null
          pushing_at: number | null
          rested_at: number | null
          updated_at: string
          version: number
        }[]
        SetofOptions: {
          from: "*"
          to: "character_rests"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      clear_group_plan: {
        Args: { campaign: string; party_group: number }
        Returns: {
          campaign_id: string
          created_at: string
          created_by: string | null
          from_move_id: string
          grid_id: string
          group_number: number
          id: string
          path: Json
          undone: boolean
          updated_at: string
          visit_id: string
          way: string | null
        }
        SetofOptions: {
          from: "*"
          to: "group_plans"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      clear_turn_action: {
        Args: { actor: string }
        Returns: {
          action_id: string
          action_name: string
          actor_id: string
          campaign_id: string
          clock_seconds: number
          closed: string | null
          created_at: string
          created_by: string | null
          group_number: number
          id: string
          place_id: string | null
          undone: boolean
          updated_at: string
          version: number
          words: string | null
        }
        SetofOptions: {
          from: "*"
          to: "turn_actions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      confirm_level: {
        Args: {
          actor: string
          campaign: string
          class_at: number
          figures?: Json
          hp_gain: number
          hp_roll?: number
          picks?: Json
          to_level: number
          training?: string
        }
        Returns: {
          actor_event_id: string | null
          actor_id: string
          campaign_id: string
          class_index: number
          created_at: string
          created_by: string | null
          hp_gain: number
          hp_roll: number | null
          id: string
          level: number
          mentor_id: string | null
          mentor_name: string | null
          picks: Json
          training_id: string | null
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "level_ups"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      cook_at_camp: {
        Args: {
          camp: string
          cook: string
          ingredients: Json
          portions: number
        }
        Returns: {
          actor_id: string
          at: number
          camp_id: string
          campaign_id: string
          created_at: string
          created_by: string | null
          detail: Json
          food_kind: string | null
          food_name: string | null
          from_pot: boolean
          group_number: number
          id: string
          kind: string
          line_id: string | null
          outcome: string | null
          qty: number
          seconds: number
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "camp_entries"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      copy_spell: {
        Args: {
          actor: string
          book: string
          copied: boolean
          line: string
          spell: string
        }
        Returns: boolean
      }
      correct_weather: {
        Args: {
          roll: string
          seen_version?: number
          table_id: string
          weather: string
        }
        Returns: {
          campaign_id: string
          corrected_by: string | null
          created_at: string
          entered_at: string
          entered_by: string | null
          expedition_id: string | null
          icon: string | null
          id: string
          period: number
          result: string
          roll: string
          starts_at: number
          table_id: string
          tags: Json
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "weather_rolls"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_campaign: { Args: { campaign_name: string }; Returns: string }
      delete_marching_preset: {
        Args: { campaign: string; preset_name: string; seen_version?: number }
        Returns: {
          campaign_id: string
          created_at: string
          group_number: number
          id: string
          last_preset: string | null
          locked: boolean
          presets: Json
          rows: Json
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "marching_orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      delete_spare_copies: {
        Args: { campaign: string; copies: string[] }
        Returns: number
      }
      dismiss_check: {
        Args: { campaign: string; check_key: string; name: string }
        Returns: {
          campaign_id: string
          check_key: string
          clock_seconds: number
          created_at: string
          created_by: string | null
          expedition_id: string | null
          id: string
          name: string
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "check_dismissals"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      dismiss_encounter: {
        Args: { encounter: string; seen_version?: number }
        Returns: {
          campaign_id: string
          check_result_id: string | null
          created_at: string
          created_by: string | null
          dismissed_at: string | null
          expedition_id: string | null
          group_number: number | null
          id: string
          pieces: Json | null
          place_id: string | null
          started_at: string | null
          state: string
          undone: boolean
          updated_at: string
          version: number
          watch: string | null
          who: string[] | null
        }
        SetofOptions: {
          from: "*"
          to: "waiting_encounters"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      divide_stash: {
        Args: {
          campaign: string
          seen_coins?: Json
          sharers: string[]
          stash: string
          things?: Json
        }
        Returns: string
      }
      douse_light: {
        Args: { actor: string; seen_version?: number }
        Returns: {
          actor_id: string
          before_cast: Json | null
          burn_seconds: number | null
          campaign_id: string
          consumed: boolean
          created_at: string
          fuel_item: string | null
          full_seconds: number | null
          id: string
          keep_lit: boolean
          left_seconds: number | null
          line_id: string | null
          lit_at: number | null
          name: string
          out_at: number | null
          spell_id: string | null
          type_id: string | null
          updated_at: string
          version: number
          warn_seconds: number | null
        }
        SetofOptions: {
          from: "*"
          to: "character_lights"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      eat_at_camp: {
        Args: { actor: string; camp: string; from_pot: boolean; line?: string }
        Returns: {
          actor_id: string
          at: number
          camp_id: string
          campaign_id: string
          created_at: string
          created_by: string | null
          detail: Json
          food_kind: string | null
          food_name: string | null
          from_pot: boolean
          group_number: number
          id: string
          kind: string
          line_id: string | null
          outcome: string | null
          qty: number
          seconds: number
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "camp_entries"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      decline_item: {
        Args: { line: string; seen_version?: number; word?: string }
        Returns: undefined
      }
      line_true_categories: {
        Args: { campaign: string }
        Returns: {
          category: string
          line_id: string
        }[]
      }
      sent_back_words: {
        Args: { campaign: string }
        Returns: {
          event_id: string
          word: string
        }[]
      }
      door_levels: {
        Args: { campaign: string }
        Returns: {
          grid_id: string
          pack_entry_id: string
          pack_id: string
          sent: boolean
        }[]
      }
      door_shape: { Args: { campaign: string; pack: string }; Returns: string }
      edit_item_look: {
        Args: {
          appears_as: string
          line: string
          noticed: string
          seen_version?: number
        }
        Returns: undefined
      }
      edit_party_xp_line: {
        Args: {
          amount: number
          line: string
          seen_version?: number
          what: string
        }
        Returns: {
          amount: number
          campaign_id: string
          created_at: string
          created_by: string | null
          from_kind: string | null
          from_ref: string | null
          id: string
          removed: boolean
          shared_in: string | null
          source: string
          undone: boolean
          updated_at: string
          version: number
          what: string
        }
        SetofOptions: {
          from: "*"
          to: "party_xp_lines"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      edit_place_piece: {
        Args: { body: string; kind: string; piece: string; seen?: number }
        Returns: {
          asset_id: string | null
          body: string
          campaign_id: string
          created_at: string
          created_by: string | null
          gm_stat_line: string
          gm_trigger: string
          gm_value: string
          id: string
          kind: string
          lead: string | null
          place_id: string
          position: number
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "place_pieces"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      edit_reminder: {
        Args: { changes: Json; reminder: string; seen_version?: number }
        Returns: {
          active: boolean
          anchor: number
          campaign_id: string
          chance: Json | null
          created_at: string
          created_by: string | null
          encounter_check: boolean
          every_unit: string
          every_value: number
          id: string
          is_public: boolean
          kind: string
          label: string
          note: string | null
          table_id: string | null
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "reminders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      encounter_check_for_players:
        | {
            Args: { campaign: string }
            Returns: {
              checked: Json
              group_number: number
              place_name: string
            }[]
          }
        | {
            Args: { as_player: string; campaign: string }
            Returns: {
              checked: Json
              group_number: number
              place_name: string
            }[]
          }
      end_downtime: { Args: { campaign: string }; Returns: string }
      end_expedition: {
        Args: { expedition: string; seen_version?: number }
        Returns: {
          campaign_id: string
          created_at: string
          ended_at: number | null
          ended_safe: boolean | null
          id: string
          mode: string
          safe_paths: boolean
          session_id: string | null
          started_at: number
          started_by: string | null
          steps_from: number | null
          summary: Json | null
          undone: boolean
          updated_at: string
          version: number
          who_went: string[]
        }
        SetofOptions: {
          from: "*"
          to: "expeditions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      end_expedition_at: {
        Args: {
          expedition: string
          place?: string
          place_name?: string
          seen_version?: number
          transit_seconds?: number
        }
        Returns: {
          campaign_id: string
          created_at: string
          ended_at: number | null
          ended_safe: boolean | null
          id: string
          mode: string
          safe_paths: boolean
          session_id: string | null
          started_at: number
          started_by: string | null
          steps_from: number | null
          summary: Json | null
          undone: boolean
          updated_at: string
          version: number
          who_went: string[]
        }
        SetofOptions: {
          from: "*"
          to: "expeditions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      fast_travel: {
        Args: {
          campaign: string
          mode_id: string
          place: string
          travel_seconds: number
          who?: string[]
        }
        Returns: {
          campaign_id: string
          created_at: string
          ended_at: number | null
          ended_safe: boolean | null
          id: string
          mode: string
          safe_paths: boolean
          session_id: string | null
          started_at: number
          started_by: string | null
          steps_from: number | null
          summary: Json | null
          undone: boolean
          updated_at: string
          version: number
          who_went: string[]
        }
        SetofOptions: {
          from: "*"
          to: "expeditions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      end_hook: {
        Args: { send: string }
        Returns: {
          campaign_id: string
          created_at: string
          id: string
          send_id: string
          undone: boolean
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "hook_send_ends"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      end_session: {
        Args: { seen_version?: number; session: string }
        Returns: {
          campaign_id: string
          created_at: string
          ended_at: string | null
          ended_by: string | null
          id: string
          number: number
          started_at: string
          started_by: string | null
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "sessions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      enter_lost_roll: {
        Args: { lost: string; roll: string; seen_version?: number }
        Returns: {
          attempts: number
          campaign_id: string
          created_at: string
          created_by: string | null
          expedition_id: string
          found_day: number | null
          group_number: number
          id: string
          note: string
          roll: string | null
          roll_by: string | null
          since_day: number
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "group_lost"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      enter_request: {
        Args: { entry: Json; request: string; seen_version?: number }
        Returns: {
          actor_id: string | null
          answer: Json | null
          answer_kind: string
          answered_at: string | null
          answered_by: string | null
          campaign_id: string
          cost_text: string
          created_at: string
          created_by: string | null
          direction: string
          entry: Json | null
          expedition_id: string | null
          group_number: number | null
          id: string
          kind: string
          prompt: Json
          replied_at: string | null
          reply: string | null
          requester_id: string | null
          status: string
          text: string
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      enter_weather: {
        Args: {
          campaign: string
          expedition: string
          period: number
          roll: string
          starts_at: number
          table_id: string
        }
        Returns: {
          campaign_id: string
          corrected_by: string | null
          created_at: string
          entered_at: string
          entered_by: string | null
          expedition_id: string | null
          icon: string | null
          id: string
          period: number
          result: string
          roll: string
          starts_at: number
          table_id: string
          tags: Json
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "weather_rolls"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      force_march: {
        Args: {
          added: number
          campaign: string
          group_no: number
          seen_version?: number
        }
        Returns: {
          campaign_id: string
          created_at: string
          created_by: string | null
          day: number
          expedition_id: string
          forced: number
          gm_per_day: number | null
          group_number: number
          id: string
          pace: string
          pending_owed: number | null
          pending_place_id: string | null
          pending_place_name: string | null
          pending_route_id: string | null
          pending_terrain_id: string | null
          route_id: string | null
          spent: number
          terrain_id: string | null
          total: number
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "travel_groups"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      found_company: {
        Args: { actor: string; cofounders?: string[]; company_name: string }
        Returns: string
      }
      full_rest: {
        Args: { expedition: string; refills: Json }
        Returns: {
          campaign_id: string
          created_at: string
          ended_at: number | null
          ended_safe: boolean | null
          id: string
          mode: string
          safe_paths: boolean
          session_id: string | null
          started_at: number
          started_by: string | null
          steps_from: number | null
          summary: Json | null
          undone: boolean
          updated_at: string
          version: number
          who_went: string[]
        }
        SetofOptions: {
          from: "*"
          to: "expeditions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      give_find: {
        Args: {
          campaign: string
          coins: Json
          place: string
          rows?: Json
          things: Json
          to_actor: string
        }
        Returns: string
      }
      give_find_in_encounter: {
        Args: {
          campaign: string
          coins: Json
          encounter: string
          place: string
          rows?: Json
          things: Json
          to_actor: string
        }
        Returns: string
      }
      give_treasure_outside: {
        Args: {
          campaign: string
          the_place: string
          thing_name: string
          to_whom: string
          units: Json
        }
        Returns: {
          campaign_id: string
          coin: string | null
          created_at: string
          given_to: string | null
          id: string
          name: string
          place_id: string
          qty: number
          row_key: string
          undone: boolean
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "place_units_gone"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      give_level: {
        Args: {
          actor: string
          campaign: string
          class_at: number
          gains?: Json
          to_level: number
          why: string
        }
        Returns: {
          actor_id: string
          campaign_id: string
          class_index: number
          created_at: string
          created_by: string | null
          id: string
          level: number
          reason: string
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "given_levels"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      give_rumour: {
        Args: {
          campaign: string
          pack: string
          row_max: number
          row_min: number
          table_key: string
          to_actor?: string
        }
        Returns: {
          actor_id: string | null
          body: string
          campaign_id: string
          clock_seconds: number
          created_at: string
          created_by: string | null
          hook_key: string
          id: string
          kind: string
          name: string
          pack_id: string
          pays: string
          player_user_id: string | null
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "hook_sends"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      give_xp: {
        Args: { campaign: string; gives: Json }
        Returns: string[]
      }
      group_nights_now: {
        Args: { campaign: string }
        Returns: {
          began_at: number
          broken: boolean
          ends_at: number
          group_number: number
          id: string
        }[]
      }
      group_plans_now: {
        Args: { campaign: string }
        Returns: {
          grid_id: string
          group_number: number
          path: Json
          way: string
        }[]
      }
      groups_meeting: {
        Args: { campaign: string }
        Returns: {
          group_number: number
          meets: number
        }[]
      }
      hide_all_pieces: { Args: { visit: string }; Returns: number }
      hide_mentor: {
        Args: {
          mentor: string
          seen_version?: number
        }
        Returns: {
          actor_id: string | null
          campaign_id: string
          classes: Json
          created_at: string
          created_by: string | null
          entry_id: string | null
          from_pack: boolean
          id: string
          level: number
          marked: boolean
          name: string
          pack_id: string | null
          place: string
          shown: boolean
          trains_to: number | null
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "mentors"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      hide_status_part: {
        Args: { part: string; status: string }
        Returns: {
          actor_id: string
          campaign_id: string
          caster_id: string | null
          condition_id: string | null
          created_at: string
          end_reason: string | null
          ended_at: number | null
          ended_for: string | null
          ends_at: number | null
          icon: string | null
          id: string
          length_figures: Json | null
          level: number | null
          levels: Json | null
          name: string
          note: string | null
          secret: boolean
          source: string
          stacking: boolean
          stacks: number
          started_at: number
          tone: string | null
          total_seconds: number | null
          undone: boolean
          unit: string | null
          until_rest: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "character_statuses"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      import_pack: {
        Args: { entries: Json; meta: Json; replace_pack_id?: string }
        Returns: string
      }
      inventory_line_triggers: {
        Args: never
        Returns: {
          name: string
          timing: string
        }[]
      }
      item_table: {
        Args: { row_at?: number; the_line: string }
        Returns: Json
      }
      item_truths: {
        Args: { campaign: string }
        Returns: {
          body: string
          line_id: string
          name: string
        }[]
      }
      join_added_line: {
        Args: {
          actor: string
          campaign: string
          container: string
          cost?: string
          entry: string
          how_got?: string
          how_many: number
          location: string
          made_id: string
          note?: string
        }
        Returns: string
      }
      join_party_groups: {
        Args: { campaign: string; from_group: number; into_group: number }
        Returns: {
          campaign_id: string
          created_at: string
          id: string
          number: number
        }
        SetofOptions: {
          from: "*"
          to: "party_groups"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      keep_light_lit: {
        Args: { actor: string; keep: boolean; seen_version?: number }
        Returns: {
          actor_id: string
          before_cast: Json | null
          burn_seconds: number | null
          campaign_id: string
          consumed: boolean
          created_at: string
          fuel_item: string | null
          full_seconds: number | null
          id: string
          keep_lit: boolean
          left_seconds: number | null
          line_id: string | null
          lit_at: number | null
          name: string
          out_at: number | null
          spell_id: string | null
          type_id: string | null
          updated_at: string
          version: number
          warn_seconds: number | null
        }
        SetofOptions: {
          from: "*"
          to: "character_lights"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      knowledge_for_players:
        | {
            Args: { campaign: string }
            Returns: {
              body: Json
              group_number: number
              heading: string
              place_name: string
              share_id: string
              shared_clock: number
            }[]
          }
        | {
            Args: { as_player: string; campaign: string }
            Returns: {
              body: Json
              group_number: number
              heading: string
              place_name: string
              share_id: string
              shared_clock: number
            }[]
          }
      known_places: {
        Args: { campaign: string }
        Returns: {
          body: string
          group_number: number
          kind: string
          piece_id: string
          place_id: string
          place_name: string
          visit_id: string
          visited_at: string
        }[]
      }
      known_places_campaign:
        | {
            Args: { campaign: string }
            Returns: {
              body: string
              current: boolean
              expedition_id: string
              expedition_started: number
              group_number: number
              kind: string
              lead: string
              piece_id: string
              place_id: string
              place_name: string
              visit_id: string
              visited_at: string
            }[]
          }
        | {
            Args: { as_player: string; campaign: string }
            Returns: {
              body: string
              current: boolean
              expedition_id: string
              expedition_started: number
              group_number: number
              kind: string
              lead: string
              piece_id: string
              place_id: string
              place_name: string
              visit_id: string
              visited_at: string
            }[]
          }
      light_light: {
        Args: {
          actor: string
          burn_seconds: number
          consumed: boolean
          fuel_item: string
          light_name: string
          light_type: string
          line: string
          seen_version?: number
          warn_seconds: number
        }
        Returns: {
          actor_id: string
          before_cast: Json | null
          burn_seconds: number | null
          campaign_id: string
          consumed: boolean
          created_at: string
          fuel_item: string | null
          full_seconds: number | null
          id: string
          keep_lit: boolean
          left_seconds: number | null
          line_id: string | null
          lit_at: number | null
          name: string
          out_at: number | null
          spell_id: string | null
          type_id: string | null
          updated_at: string
          version: number
          warn_seconds: number | null
        }
        SetofOptions: {
          from: "*"
          to: "character_lights"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      lock_marching_order: {
        Args: { campaign: string; lock_it: boolean; seen_version?: number }
        Returns: {
          campaign_id: string
          created_at: string
          group_number: number
          id: string
          last_preset: string | null
          locked: boolean
          presets: Json
          rows: Json
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "marching_orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      log_names: {
        Args: { campaign: string }
        Returns: Json
      }
      make_place_from_pack: {
        Args: {
          campaign: string
          details?: Json
          entry_id: string
          notes?: Json
          pack: string
          pieces?: Json
        }
        Returns: {
          campaign_id: string
          created_at: string
          created_by: string | null
          description: string
          id: string
          image_asset_id: string | null
          map_asset_id: string | null
          name: string
          pack_entry_id: string | null
          pack_id: string | null
          pack_key: string | null
          pack_parent_id: string | null
          pack_type: string | null
          players_name: string
          region_id: string | null
          safety: string | null
          settlement: Json | null
          terrain_id: string | null
          town: Json
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "places"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      map_for_players:
        | {
            Args: { campaign: string }
            Returns: {
              asset_id: string
              group_number: number
              title: string
              town: string
            }[]
          }
        | {
            Args: { as_player: string; campaign: string }
            Returns: {
              asset_id: string
              group_number: number
              title: string
              town: string
            }[]
          }
      map_ways_for_players: {
        Args: { as_player?: string; campaign: string }
        Returns: {
          group_number: number
          route_id: string
          x: number
          y: number
        }[]
      }
      mark_call_seen: { Args: { send: string }; Returns: string }
      mark_finds_seen: { Args: { character: string }; Returns: string }
      mark_mentor: {
        Args: {
          campaign: string
          mentor: Json
        }
        Returns: {
          actor_id: string | null
          campaign_id: string
          classes: Json
          created_at: string
          created_by: string | null
          entry_id: string | null
          from_pack: boolean
          id: string
          level: number
          marked: boolean
          name: string
          pack_id: string | null
          place: string
          shown: boolean
          trains_to: number | null
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "mentors"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      mark_spell_book: {
        Args: { book: string; state?: string }
        Returns: {
          actor_id: string
          campaign_id: string
          created_at: string
          id: string
          name: string
          place: number
          spells: Json
          state: string | null
          undone: boolean
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "spell_books"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      meet_encounter: {
        Args: {
          party_group?: number
          pieces: Json
          place: string
          who?: string[]
        }
        Returns: {
          campaign_id: string
          check_result_id: string | null
          created_at: string
          created_by: string | null
          dismissed_at: string | null
          expedition_id: string | null
          group_number: number | null
          id: string
          pieces: Json | null
          place_id: string | null
          started_at: string | null
          state: string
          undone: boolean
          updated_at: string
          version: number
          watch: string | null
          who: string[] | null
        }
        SetofOptions: {
          from: "*"
          to: "waiting_encounters"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      move_between_places: {
        Args: {
          by_seconds: number
          campaign: string
          group_no?: number
          mode_id?: string
          open_label?: string
          open_route?: string
          place: string
          rest?: Json
          seen_version?: number
          turns: number
          way_by?: string
          way_name?: string
        }
        Returns: Json
      }
      move_in_town: {
        Args: { campaign: string; spot?: string; who: string[] }
        Returns: {
          actor_id: string
          arrived_seconds: number
          campaign_id: string
          created_at: string
          created_by: string | null
          expedition_id: string | null
          id: string
          left_by: string | null
          named_by_move: boolean
          place_id: string
          spot: string | null
          undone: boolean
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "character_settlements"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      move_into_stack: {
        Args: {
          how_many: number
          line: string
          seen_version?: number
          to_actor: string
          to_container: string
          to_location: string
        }
        Returns: string
      }
      move_skill_points: {
        Args: { actor: string; points: Json; seen: Json }
        Returns: undefined
      }
      move_line: {
        Args: {
          how_many: number
          line: string
          seen_version?: number
          to_actor: string
          to_container: string
          to_location: string
          whole: boolean
        }
        Returns: {
            actor_id: string | null
            appears_as: string
            approval: string
            at_hand_hidden: boolean
            base_armour_id: string | null
            campaign_id: string
            category: string
            charges_hidden: boolean
            charges_left: number | null
            charges_used: number
            conditions: Json
            container_line_id: string | null
            cost: string
            created_at: string
            created_by: string | null
            equipped: boolean
            fuel_left_seconds: number | null
            given_to: string | null
            how_got: string
            id: string
            identified: boolean
            item_data: Json
            last_roll: string | null
            library_entry_id: string | null
            location_id: string | null
            mode_id: string | null
            name: string
            needs_fuel: boolean
            notes: string
            noticed: string
            per_units: number
            pinned: boolean
            qty: number
            revealed_fields: string[]
            slots: number | null
            source_entry_id: string | null
            source_pack_id: string | null
            spent_shown: boolean
            stack: number
            updated_at: string
            version: number
            weight_coin: number | null
        }[]
        SetofOptions: {
          from: "*"
          to: "inventory_lines"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      name_item_truth: {
        Args: { lines: string[]; piece: string }
        Returns: number
      }
      name_spell_book: {
        Args: { book: string; name: string }
        Returns: {
          actor_id: string
          campaign_id: string
          created_at: string
          id: string
          name: string
          place: number
          spells: Json
          state: string | null
          undone: boolean
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "spell_books"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      not_yet_training: {
        Args: {
          note?: string
          seen_version?: number
          training: string
        }
        Returns: {
          actor_id: string | null
          answer: Json | null
          answer_kind: string
          answered_at: string | null
          answered_by: string | null
          campaign_id: string
          cost_text: string
          created_at: string
          created_by: string | null
          direction: string
          entry: Json | null
          expedition_id: string | null
          group_number: number | null
          id: string
          kind: string
          prompt: Json
          replied_at: string | null
          reply: string | null
          requester_id: string | null
          status: string
          text: string
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      note_rule_skipped: {
        Args: { campaign: string; hook: string }
        Returns: undefined
      }
      open_camp: {
        Args: {
          campaign: string
          day: number
          fire_name?: string
          fire_type_id?: string
          fuel_item?: string
          group_no: number
          quick?: boolean
        }
        Returns: {
          applied_at: number | null
          campaign_id: string
          created_at: string
          created_by: string | null
          day: number
          expedition_id: string
          fire_name: string | null
          fire_type_id: string | null
          fuel_item: string | null
          group_number: number
          id: string
          quick: boolean
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "camps"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      open_way: {
        Args: { campaign: string; label?: string; pack: string; route: string }
        Returns: {
          campaign_id: string
          created_at: string
          created_by: string | null
          id: string
          label: string | null
          pack_id: string
          route_entry_id: string
          state: string
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "way_states"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      pack_for_players: {
        Args: { as_player?: string; campaign: string }
        Returns: Json
      }
      party_moves: {
        Args: { campaign: string }
        Returns: {
          clock_event_id: string
          from_name: string
          to_name: string
          turns: number
        }[]
      }
      pay_town_service: {
        Args: {
          actor: string
          campaign: string
          entry_key: string
          how_many: number
          ref: string
          seen_price: Json
        }
        Returns: string
      }
      peek_invite: {
        Args: { invite_code: string }
        Returns: {
          already_member: boolean
          campaign_id: string
          campaign_name: string
          gm_name: string
        }[]
      }
      pin_table: {
        Args: { campaign: string; table_id: string }
        Returns: {
          campaign_id: string
          created_at: string
          created_by: string | null
          id: string
          pinned_at: string
          table_id: string
          undone: boolean
          unpinned_at: string | null
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "table_pins"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      place_card_for_players:
        | {
            Args: { campaign: string }
            Returns: {
              at: number
              group_number: number
              key: string
              kind: string
              line: string
              name: string
              place_id: string
            }[]
          }
        | {
            Args: { as_player: string; campaign: string }
            Returns: {
              at: number
              group_number: number
              key: string
              kind: string
              line: string
              name: string
              place_id: string
            }[]
          }
      place_rules_for_players:
        | {
            Args: { campaign: string }
            Returns: {
              body: Json
              button: string
              group_number: number
              name: string
              place_name: string
            }[]
          }
        | {
            Args: { as_player: string; campaign: string }
            Returns: {
              body: Json
              button: string
              group_number: number
              name: string
              place_name: string
            }[]
          }
      place_rows_ready: {
        Args: {
          campaign: string
          pack: string
          party_group: number
          place_entry: string
        }
        Returns: {
          row_id: string
          table_row: number
          waits: boolean
        }[]
      }
      player_tab_for_players: {
        Args: { as_player?: string; campaign: string }
        Returns: Json
      }
      purse_add: {
        Args: { actor: string; campaign: string; coins: Json; location: string }
        Returns: undefined
      }
      purse_give: {
        Args: {
          campaign: string
          coins: Json
          from_actor: string
          to_actor: string
          to_location: string
        }
        Returns: undefined
      }
      purse_remove: {
        Args: { actor: string; campaign: string; coins: Json; location: string }
        Returns: undefined
      }
      purse_spend: {
        Args: {
          actor: string
          campaign: string
          coins: Json
          what_for?: string
        }
        Returns: undefined
      }
      purse_take: {
        Args: {
          campaign: string
          coins: Json
          from_actor: string
          from_location: string
          to_actor: string
        }
        Returns: undefined
      }
      put_spell_in_book: {
        Args: { book: string; spell: string }
        Returns: {
          actor_id: string
          campaign_id: string
          created_at: string
          id: string
          name: string
          place: number
          spells: Json
          state: string | null
          undone: boolean
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "spell_books"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      queue_encounter: {
        Args: { result: string; who?: string[] }
        Returns: {
          campaign_id: string
          check_result_id: string | null
          created_at: string
          created_by: string | null
          dismissed_at: string | null
          expedition_id: string | null
          group_number: number | null
          id: string
          pieces: Json | null
          place_id: string | null
          started_at: string | null
          state: string
          undone: boolean
          updated_at: string
          version: number
          watch: string | null
          who: string[] | null
        }
        SetofOptions: {
          from: "*"
          to: "waiting_encounters"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      read_messages: { Args: { message_ids: string[] }; Returns: number }
      read_table_by_hand: {
        Args: {
          campaign: string
          roll: string
          row_text: string
          table_id: string
        }
        Returns: {
          at_seconds: number
          campaign_id: string
          created_at: string
          created_by: string | null
          expedition_id: string | null
          id: string
          roll: string
          row_text: string
          table_id: string
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "table_reads"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      ready_place_row: {
        Args: {
          book_row: string
          campaign: string
          pack: string
          party_group: number
          place_entry: string
          ready_it: boolean
          tapped_row?: number
        }
        Returns: {
          arrival_id: string | null
          campaign_id: string
          created_at: string
          group_number: number
          id: string
          pack_entry_id: string
          pack_id: string
          replaced: boolean
          row_id: string
          show_id: string | null
          table_row: number | null
          undone: boolean
          updated_at: string
          waiting: boolean
        }
        SetofOptions: {
          from: "*"
          to: "place_rows_ahead"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      recharging_lines: { Args: { campaign: string }; Returns: Json }
      record_check: {
        Args: {
          campaign: string
          check_key: string
          modifiers?: Json
          name: string
          note?: string
          outcome: string
          secret?: boolean
          source: string
        }
        Returns: {
          at_seconds: number
          campaign_id: string
          check_key: string
          created_at: string
          created_by: string | null
          expedition_id: string | null
          id: string
          modifiers: Json
          name: string
          note: string | null
          outcome: string
          revealed: boolean
          revealed_by_hand: boolean
          roll: string | null
          row_text: string | null
          secret: boolean
          source: string
          table_id: string | null
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "check_results"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      redeem_invite: { Args: { invite_code: string }; Returns: string }
      refill_and_light: {
        Args: {
          actor: string
          burn_seconds: number
          fuel_item: string
          light_name: string
          light_type: string
          line: string
          seen_version?: number
          warn_seconds: number
        }
        Returns: {
          actor_id: string
          before_cast: Json | null
          burn_seconds: number | null
          campaign_id: string
          consumed: boolean
          created_at: string
          fuel_item: string | null
          full_seconds: number | null
          id: string
          keep_lit: boolean
          left_seconds: number | null
          line_id: string | null
          lit_at: number | null
          name: string
          out_at: number | null
          spell_id: string | null
          type_id: string | null
          updated_at: string
          version: number
          warn_seconds: number | null
        }
        SetofOptions: {
          from: "*"
          to: "character_lights"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      refill_light: {
        Args: { actor: string; seen_version?: number }
        Returns: {
          actor_id: string
          before_cast: Json | null
          burn_seconds: number | null
          campaign_id: string
          consumed: boolean
          created_at: string
          fuel_item: string | null
          full_seconds: number | null
          id: string
          keep_lit: boolean
          left_seconds: number | null
          line_id: string | null
          lit_at: number | null
          name: string
          out_at: number | null
          spell_id: string | null
          type_id: string | null
          updated_at: string
          version: number
          warn_seconds: number | null
        }
        SetofOptions: {
          from: "*"
          to: "character_lights"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      remove_party_xp_line: {
        Args: { line: string; seen_version?: number }
        Returns: {
          amount: number
          campaign_id: string
          created_at: string
          created_by: string | null
          from_kind: string | null
          from_ref: string | null
          id: string
          removed: boolean
          shared_in: string | null
          source: string
          undone: boolean
          updated_at: string
          version: number
          what: string
        }
        SetofOptions: {
          from: "*"
          to: "party_xp_lines"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      remove_place_piece: {
        Args: { piece: string }
        Returns: {
          asset_id: string | null
          body: string
          campaign_id: string
          created_at: string
          created_by: string | null
          gm_stat_line: string
          gm_trigger: string
          gm_value: string
          id: string
          kind: string
          lead: string | null
          place_id: string
          position: number
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "place_pieces"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      remove_player: {
        Args: { campaign: string; close_links?: boolean; player: string }
        Returns: string
      }
      remove_status: {
        Args: { seen_version?: number; status: string }
        Returns: {
          actor_id: string
          campaign_id: string
          caster_id: string | null
          condition_id: string | null
          created_at: string
          end_reason: string | null
          ended_at: number | null
          ended_for: string | null
          ends_at: number | null
          icon: string | null
          id: string
          length_figures: Json | null
          level: number | null
          levels: Json | null
          name: string
          note: string | null
          secret: boolean
          source: string
          stacking: boolean
          stacks: number
          started_at: number
          total_seconds: number | null
          undone: boolean
          unit: string | null
          until_rest: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "character_statuses"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      reply_request: {
        Args: { accept: boolean; request: string; seen_version?: number }
        Returns: {
          actor_id: string | null
          answer: Json | null
          answer_kind: string
          answered_at: string | null
          answered_by: string | null
          campaign_id: string
          cost_text: string
          created_at: string
          created_by: string | null
          direction: string
          entry: Json | null
          expedition_id: string | null
          group_number: number | null
          id: string
          kind: string
          prompt: Json
          replied_at: string | null
          reply: string | null
          requester_id: string | null
          status: string
          text: string
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      request_sheet_change: {
        Args: { actor: string; field: string; label: string; to_value: number }
        Returns: {
          actor_id: string
          answered_at: string | null
          answered_by: string | null
          campaign_id: string
          created_at: string
          created_by: string | null
          field: string
          from_value: number | null
          id: string
          label: string
          reason: string
          requester_id: string | null
          status: string
          to_value: number
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "sheet_changes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      reset_shop_stock: {
        Args: {
          campaign: string
          items: string[]
          on_day: number
          service: string
        }
        Returns: number
      }
      resolve_lost: {
        Args: {
          day: number
          lost: string
          outcome: string
          seen_version?: number
        }
        Returns: {
          attempts: number
          campaign_id: string
          created_at: string
          created_by: string | null
          expedition_id: string
          found_day: number | null
          group_number: number
          id: string
          note: string
          roll: string | null
          roll_by: string | null
          since_day: number
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "group_lost"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      reveal_check: {
        Args: { result: string; seen_version?: number }
        Returns: {
          at_seconds: number
          campaign_id: string
          check_key: string
          created_at: string
          created_by: string | null
          expedition_id: string | null
          id: string
          modifiers: Json
          name: string
          note: string | null
          outcome: string
          revealed: boolean
          revealed_by_hand: boolean
          roll: string | null
          row_text: string | null
          secret: boolean
          source: string
          table_id: string | null
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "check_results"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      reveal_way: {
        Args: {
          campaign: string
          label?: string
          pack: string
          route: string
          shown?: boolean
          sights?: Json
        }
        Returns: {
          campaign_id: string
          created_at: string
          created_by: string | null
          id: string
          label: string | null
          pack_id: string
          route_entry_id: string
          shown: boolean
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "way_reveals"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      revealed_words: {
        Args: { campaign: string }
        Returns: {
          id: string
          shown_at: string
          words: string
        }[]
      }
      save_marching_preset: {
        Args: {
          campaign: string
          party_group?: number
          preset_name: string
          seen_version?: number
        }
        Returns: {
          campaign_id: string
          created_at: string
          group_number: number
          id: string
          last_preset: string | null
          locked: boolean
          presets: Json
          rows: Json
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "marching_orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      scene_for_players: {
        Args: { as_player?: string; campaign: string }
        Returns: Json
      }
      scene_now_for_players: { Args: { campaign: string }; Returns: Json }
      scene_pictures:
        | {
            Args: { campaign: string }
            Returns: {
              asset_id: string
              group_number: number
            }[]
          }
        | {
            Args: { as_player: string; campaign: string }
            Returns: {
              asset_id: string
              group_number: number
            }[]
          }
      scene_pieces:
        | {
            Args: { campaign: string }
            Returns: {
              body: string
              group_number: number
              kind: string
              lead: string
              piece_id: string
              place_name: string
            }[]
          }
        | {
            Args: { as_player: string; campaign: string }
            Returns: {
              body: string
              group_number: number
              kind: string
              lead: string
              piece_id: string
              place_name: string
            }[]
          }
      scene_town:
        | {
            Args: { campaign: string }
            Returns: {
              entry_key: string
              group_number: number
              kind: string
              map_number: string
              name: string
              open: boolean
              place_name: string
            }[]
          }
        | {
            Args: { as_player: string; campaign: string }
            Returns: {
              entry_key: string
              group_number: number
              kind: string
              map_number: string
              name: string
              open: boolean
              place_name: string
            }[]
          }
      scene_town_here:
        | {
            Args: { campaign: string }
            Returns: {
              group_number: number
            }[]
          }
        | {
            Args: { as_player: string; campaign: string }
            Returns: {
              group_number: number
            }[]
          }
      scene_town_pictures:
        | {
            Args: { campaign: string }
            Returns: {
              asset_id: string
              entry_key: string
              group_number: number
            }[]
          }
        | {
            Args: { as_player: string; campaign: string }
            Returns: {
              asset_id: string
              entry_key: string
              group_number: number
            }[]
          }
      scene_town_pieces:
        | {
            Args: { campaign: string }
            Returns: {
              body: string
              entry_key: string
              group_number: number
              kind: string
              lead: string
              piece_id: string
              place_name: string
            }[]
          }
        | {
            Args: { as_player: string; campaign: string }
            Returns: {
              body: string
              entry_key: string
              group_number: number
              kind: string
              lead: string
              piece_id: string
              place_name: string
            }[]
          }
      scene_ways_for_players: { Args: { campaign: string }; Returns: Json }
      season_not_now: { Args: { campaign: string }; Returns: string }
      send_hook: {
        Args: {
          body: string
          campaign: string
          hook_key: string
          pack: string
          pays: string
          to_actor?: string
        }
        Returns: {
          actor_id: string | null
          body: string
          campaign_id: string
          clock_seconds: number
          created_at: string
          created_by: string | null
          hook_key: string
          id: string
          kind: string
          name: string
          pack_id: string
          pays: string
          player_user_id: string | null
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "hook_sends"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      send_messages: {
        Args: {
          attachment?: Json
          body?: string
          campaign: string
          disappears?: boolean
          to_characters: string[]
        }
        Returns: {
          actor_id: string
          attachment_name: string | null
          attachment_size: number | null
          attachment_type: string | null
          body: string
          campaign_id: string
          created_at: string
          disappears: boolean
          from_gm: boolean
          id: string
          player_user_id: string | null
          read_at: string | null
          sender_user_id: string | null
          undone: boolean
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "messages"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      send_request: {
        Args: {
          actor: string
          body: string
          campaign: string
          cost_text?: string
          kind: string
          prompt?: Json
        }
        Returns: {
          actor_id: string | null
          answer: Json | null
          answer_kind: string
          answered_at: string | null
          answered_by: string | null
          campaign_id: string
          cost_text: string
          created_at: string
          created_by: string | null
          direction: string
          entry: Json | null
          expedition_id: string | null
          group_number: number | null
          id: string
          kind: string
          prompt: Json
          replied_at: string | null
          reply: string | null
          requester_id: string | null
          status: string
          text: string
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_camp_watches: {
        Args: { actor: string; camp: string; watches: Json }
        Returns: {
          actor_id: string
          at: number
          camp_id: string
          campaign_id: string
          created_at: string
          created_by: string | null
          detail: Json
          food_kind: string | null
          food_name: string | null
          from_pot: boolean
          group_number: number
          id: string
          kind: string
          line_id: string | null
          outcome: string | null
          qty: number
          seconds: number
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "camp_entries"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_check_roll: {
        Args: {
          result: string
          roll: string
          row_text: string
          seen_version?: number
          table_id: string
        }
        Returns: {
          at_seconds: number
          campaign_id: string
          check_key: string
          created_at: string
          created_by: string | null
          expedition_id: string | null
          id: string
          modifiers: Json
          name: string
          note: string | null
          outcome: string
          revealed: boolean
          revealed_by_hand: boolean
          roll: string | null
          row_text: string | null
          secret: boolean
          source: string
          table_id: string | null
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "check_results"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_clock: {
        Args: { campaign: string; seen_version?: number; to_seconds: number }
        Returns: {
          campaign_id: string
          created_at: string
          id: string
          seconds: number
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "campaign_clocks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_door_state: {
        Args: {
          campaign: string
          door?: number
          grid?: string
          label?: string
          pack: string
          route: string
          seen?: string
          sights?: Json
          state: string
        }
        Returns: {
          campaign_id: string
          created_at: string
          created_by: string | null
          door_number: number | null
          grid_id: string | null
          id: string
          label: string | null
          pack_id: string | null
          route_entry_id: string | null
          state: string
          under: string | null
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "door_states"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_encounter_watch: {
        Args: { encounter: string; seen_version?: number; watch: string }
        Returns: {
          campaign_id: string
          check_result_id: string | null
          created_at: string
          created_by: string | null
          dismissed_at: string | null
          expedition_id: string | null
          group_number: number | null
          id: string
          pieces: Json | null
          place_id: string | null
          started_at: string | null
          state: string
          undone: boolean
          updated_at: string
          version: number
          watch: string | null
          who: string[] | null
        }
        SetofOptions: {
          from: "*"
          to: "waiting_encounters"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_grid_feet: {
        Args: { feet: number; grid: string }
        Returns: {
          asset_id: string
          campaign_id: string
          created_at: string
          created_by: string | null
          doors: Json
          feet: number
          height: number
          id: string
          pixels: number
          place_id: string
          replaced: boolean
          undone: boolean
          updated_at: string
          version: number
          view_asset_id: string | null
          walls: Json
          width: number
        }
        SetofOptions: {
          from: "*"
          to: "level_grids"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_group_place: {
        Args: { campaign: string; group_no: number; place_name: string }
        Returns: {
          campaign_id: string
          created_at: string
          created_by: string | null
          expedition_id: string
          group_number: number
          id: string
          moved_on: boolean
          place_id: string | null
          shown: boolean
          undone: boolean
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "group_places"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_group_place_at: {
        Args: { campaign: string; group_no: number; place: string }
        Returns: {
          campaign_id: string
          created_at: string
          created_by: string | null
          expedition_id: string
          group_number: number
          id: string
          moved_on: boolean
          place_id: string | null
          shown: boolean
          undone: boolean
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "group_places"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_group_plan: {
        Args: {
          campaign: string
          grid: string
          party_group: number
          path: Json
          way?: string
        }
        Returns: {
          campaign_id: string
          created_at: string
          created_by: string | null
          from_move_id: string
          grid_id: string
          group_number: number
          id: string
          path: Json
          undone: boolean
          updated_at: string
          visit_id: string
          way: string | null
        }
        SetofOptions: {
          from: "*"
          to: "group_plans"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_knowledge_share: {
        Args: {
          campaign: string
          entry_id: string
          group_no: number
          pack: string
          section_at: number
          share: boolean
        }
        Returns: {
          body: Json | null
          campaign_id: string
          created_at: string
          created_by: string | null
          entry_id: string
          group_number: number
          heading: string
          id: string
          pack_id: string
          place_name: string
          section_at: number
          shared: boolean
          shared_clock: number
          undone: boolean
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "knowledge_shares"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_lost: {
        Args: { campaign: string; day: number; group_no: number; note?: string }
        Returns: {
          attempts: number
          campaign_id: string
          created_at: string
          created_by: string | null
          expedition_id: string
          found_day: number | null
          group_number: number
          id: string
          note: string
          roll: string | null
          roll_by: string | null
          since_day: number
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "group_lost"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_marching_order: {
        Args: {
          campaign: string
          new_rows: Json
          party_group?: number
          seen_version?: number
        }
        Returns: {
          campaign_id: string
          created_at: string
          group_number: number
          id: string
          last_preset: string | null
          locked: boolean
          presets: Json
          rows: Json
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "marching_orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_patron_standing: {
        Args: {
          actor: string
          atone?: string
          favoured: boolean
          other?: string
          rolls?: number
          spells_a_day?: Json
          why?: string
        }
        Returns: {
          actor_id: string
          atone: string | null
          campaign_id: string
          created_at: string
          favoured: boolean
          other: string | null
          rolls: number | null
          since: number | null
          spells_a_day: Json
          updated_at: string
          why: string | null
        }
        SetofOptions: {
          from: "*"
          to: "patron_standings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_place_picture: {
        Args: { asset: string; place: string }
        Returns: {
          asset_id: string | null
          body: string
          campaign_id: string
          created_at: string
          created_by: string | null
          gm_stat_line: string
          gm_trigger: string
          gm_value: string
          id: string
          kind: string
          lead: string | null
          place_id: string
          position: number
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "place_pieces"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_place_rule_switch: {
        Args: {
          campaign: string
          entry_id: string
          pack: string
          rule_id: string
          value: boolean
          which: string
        }
        Returns: {
          campaign_id: string
          created_at: string
          created_by: string | null
          entry_id: string
          id: string
          pack_id: string
          place_name: string
          rule_id: string
          rule_name: string
          undone: boolean
          updated_at: string
          value: boolean
          which: string
        }
        SetofOptions: {
          from: "*"
          to: "place_rule_switches"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_shop_stock: {
        Args: {
          answer: string
          campaign: string
          item: string
          on_day: number
          service: string
        }
        Returns: {
          answer: string
          campaign_id: string
          created_at: string
          created_by: string | null
          day: number
          id: string
          item_id: string
          service_id: string
          undone: boolean
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "shop_stock"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_spells: {
        Args: {
          actor: string
          new_cast: Json
          new_chosen: Json
          new_ready: Json
        }
        Returns: undefined
      }
      set_session_number: {
        Args: { campaign: string; new_number: number }
        Returns: {
          campaign_id: string
          created_at: string
          ended_at: string | null
          ended_by: string | null
          id: string
          number: number
          started_at: string
          started_by: string | null
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "sessions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_status_time: {
        Args: { seconds_left: number; seen_version?: number; status: string }
        Returns: {
          actor_id: string
          campaign_id: string
          caster_id: string | null
          condition_id: string | null
          created_at: string
          end_reason: string | null
          ended_at: number | null
          ended_for: string | null
          ends_at: number | null
          icon: string | null
          id: string
          length_figures: Json | null
          level: number | null
          levels: Json | null
          name: string
          note: string | null
          secret: boolean
          source: string
          stacking: boolean
          stacks: number
          started_at: number
          total_seconds: number | null
          undone: boolean
          unit: string | null
          until_rest: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "character_statuses"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_travel_budget: {
        Args: {
          campaign: string
          gm_per_day?: number
          group_no: number
          pace?: string
          seen_version?: number
          total: number
        }
        Returns: {
          campaign_id: string
          created_at: string
          created_by: string | null
          day: number
          expedition_id: string
          forced: number
          gm_per_day: number | null
          group_number: number
          id: string
          pace: string
          pending_owed: number | null
          pending_place_id: string | null
          pending_place_name: string | null
          pending_route_id: string | null
          pending_terrain_id: string | null
          route_id: string | null
          spent: number
          terrain_id: string | null
          total: number
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "travel_groups"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_turn_action: {
        Args: { action_id: string; action_name: string; actor: string; words?: string }
        Returns: {
          action_id: string
          action_name: string
          actor_id: string
          campaign_id: string
          clock_seconds: number
          closed: string | null
          created_at: string
          created_by: string | null
          group_number: number
          id: string
          place_id: string | null
          undone: boolean
          updated_at: string
          version: number
          words: string | null
        }
        SetofOptions: {
          from: "*"
          to: "turn_actions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_turn_familiar: {
        Args: { campaign: string; familiar: boolean; party_group: number }
        Returns: {
          campaign_id: string
          clock_seconds: number
          closed: boolean
          created_at: string
          created_by: string | null
          familiar: boolean
          group_number: number
          id: string
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "turn_states"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      share_out_party_xp: {
        Args: { campaign: string; lines: string[]; shares: Json }
        Returns: {
          actor_id: string
          campaign_id: string
          created_at: string
          created_by: string | null
          given: number
          id: string
          parts: Json
          share_out: string
          undone: boolean
          updated_at: string
          version: number
        }[]
        SetofOptions: {
          from: "*"
          to: "xp_shares"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      shop_stock_default_check: {
        Args: { availability: Json; town_size?: string }
        Returns: string
      }
      shop_stock_in: {
        Args: {
          campaign: string
          offered?: string[]
          on_day: number
          service: string
        }
        Returns: {
          item_id: string
        }[]
      }
      show_check_words: {
        Args: { result: string; words: string }
        Returns: {
          campaign_id: string
          check_result_id: string
          created_at: string
          id: string
          shown_at: string
          taken_back: boolean
          updated_at: string
          words: string
        }
        SetofOptions: {
          from: "*"
          to: "check_reveals"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      show_item_truth: {
        Args: { lines: string[]; piece: string; visit: string }
        Returns: number
      }
      show_mentor: {
        Args: {
          campaign: string
          mentor: Json
        }
        Returns: {
          actor_id: string | null
          campaign_id: string
          classes: Json
          created_at: string
          created_by: string | null
          entry_id: string | null
          from_pack: boolean
          id: string
          level: number
          marked: boolean
          name: string
          pack_id: string | null
          place: string
          shown: boolean
          trains_to: number | null
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "mentors"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      show_place_piece: {
        Args: { piece: string; show_it: boolean; visit: string }
        Returns: {
          campaign_id: string
          created_at: string
          created_by: string | null
          group_number: number
          group_place_id: string
          id: string
          piece_id: string
          shown: boolean
          shown_at: string
          undone: boolean
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "piece_shows"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      show_status_part: {
        Args: { part: string; status: string }
        Returns: {
          actor_id: string
          campaign_id: string
          caster_id: string | null
          condition_id: string | null
          created_at: string
          end_reason: string | null
          ended_at: number | null
          ended_for: string | null
          ends_at: number | null
          icon: string | null
          id: string
          length_figures: Json | null
          level: number | null
          levels: Json | null
          name: string
          note: string | null
          secret: boolean
          source: string
          stacking: boolean
          stacks: number
          started_at: number
          tone: string | null
          total_seconds: number | null
          undone: boolean
          unit: string | null
          until_rest: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "character_statuses"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      show_town_place: {
        Args: { list: Json; seen_version: number; visit: string }
        Returns: Json
      }
      show_town_place_piece: {
        Args: { piece: string; show_it: boolean; visit: string }
        Returns: {
          campaign_id: string
          created_at: string
          created_by: string | null
          group_number: number
          group_place_id: string
          id: string
          piece_id: string
          shown: boolean
          shown_at: string
          undone: boolean
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "town_piece_shows"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      spend_travel_day: {
        Args: { campaign: string; group_no: number; seen_version?: number }
        Returns: {
          campaign_id: string
          created_at: string
          created_by: string | null
          day: number
          expedition_id: string
          forced: number
          gm_per_day: number | null
          group_number: number
          id: string
          pace: string
          pending_owed: number | null
          pending_place_id: string | null
          pending_place_name: string | null
          pending_route_id: string | null
          pending_terrain_id: string | null
          route_id: string | null
          spent: number
          terrain_id: string | null
          total: number
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "travel_groups"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      shown_images: {
        Args: { as_player?: string; campaign: string }
        Returns: {
          id: string
          kind: string
          name: string
        }[]
      }
      shown_mentors: {
        Args: { campaign: string }
        Returns: {
          classes: Json
          id: string
          level: number
          name: string
          place: string
          shown: boolean
          trains_to: number
        }[]
      }
      split_inventory_line: {
        Args: { how_many: number; line: string; seen_version?: number }
        Returns: string
      }
      spring_trap: {
        Args: {
          book_row: string
          campaign: string
          people?: Json
          place: string
        }
        Returns: {
          campaign_id: string
          caught: Json | null
          created_at: string
          created_by: string | null
          id: string
          place_id: string
          row_id: string
          state: string
          trap_name: string
          undone: boolean
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "trap_changes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      start_downtime: {
        Args: { campaign: string; refills?: Json }
        Returns: string
      }
      start_encounter: {
        Args: { encounter: string; seen_version?: number }
        Returns: {
          campaign_id: string
          check_result_id: string | null
          created_at: string
          created_by: string | null
          dismissed_at: string | null
          expedition_id: string | null
          group_number: number | null
          id: string
          pieces: Json | null
          place_id: string | null
          started_at: string | null
          state: string
          undone: boolean
          updated_at: string
          version: number
          watch: string | null
          who: string[] | null
        }
        SetofOptions: {
          from: "*"
          to: "waiting_encounters"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      start_expedition: {
        Args: { campaign: string; mode_id: string; place_name?: string; who?: string[] }
        Returns: {
          campaign_id: string
          created_at: string
          ended_at: number | null
          ended_safe: boolean | null
          id: string
          mode: string
          safe_paths: boolean
          session_id: string | null
          started_at: number
          started_by: string | null
          steps_from: number | null
          summary: Json | null
          undone: boolean
          updated_at: string
          version: number
          who_went: string[]
        }
        SetofOptions: {
          from: "*"
          to: "expeditions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      start_expedition_at: {
        Args: { campaign: string; mode_id: string; place: string; who?: string[] }
        Returns: {
          campaign_id: string
          created_at: string
          ended_at: number | null
          ended_safe: boolean | null
          id: string
          mode: string
          safe_paths: boolean
          session_id: string | null
          started_at: number
          started_by: string | null
          steps_from: number | null
          summary: Json | null
          undone: boolean
          updated_at: string
          version: number
          who_went: string[]
        }
        SetofOptions: {
          from: "*"
          to: "expeditions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      start_level_copy: {
        Args: { copy_name: string; grid: string }
        Returns: string
      }
      start_night: {
        Args: { campaign: string; ends_at: number; party_group: number }
        Returns: {
          began_at: number
          broken: boolean
          campaign_id: string
          closed: string | null
          created_at: string
          created_by: string | null
          ends_at: number
          expedition_id: string
          group_number: number
          id: string
          undone: boolean
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "group_nights"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      start_session: {
        Args: { campaign: string }
        Returns: {
          campaign_id: string
          created_at: string
          ended_at: string | null
          ended_by: string | null
          id: string
          number: number
          started_at: string
          started_by: string | null
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "sessions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      start_travel_day: {
        Args: {
          campaign: string
          day: number
          gm_per_day?: number
          group_no: number
          pace?: string
          total: number
        }
        Returns: {
          campaign_id: string
          created_at: string
          created_by: string | null
          day: number
          expedition_id: string
          forced: number
          gm_per_day: number | null
          group_number: number
          id: string
          pace: string
          pending_owed: number | null
          pending_place_id: string | null
          pending_place_name: string | null
          pending_route_id: string | null
          pending_terrain_id: string | null
          route_id: string | null
          spent: number
          terrain_id: string | null
          total: number
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "travel_groups"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      step_status: {
        Args: { seen_version?: number; status: string; step: number }
        Returns: {
          actor_id: string
          campaign_id: string
          caster_id: string | null
          condition_id: string | null
          created_at: string
          end_reason: string | null
          ended_at: number | null
          ended_for: string | null
          ends_at: number | null
          icon: string | null
          id: string
          length_figures: Json | null
          level: number | null
          levels: Json | null
          name: string
          note: string | null
          secret: boolean
          source: string
          stacking: boolean
          stacks: number
          started_at: number
          total_seconds: number | null
          undone: boolean
          unit: string | null
          until_rest: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "character_statuses"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      table_pins_now: {
        Args: { campaign: string }
        Returns: {
          campaign_id: string
          created_at: string
          created_by: string | null
          id: string
          pinned_at: string
          table_id: string
          undone: boolean
          unpinned_at: string | null
          updated_at: string
          version: number
        }[]
        SetofOptions: {
          from: "*"
          to: "table_pins"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      switch_character: {
        Args: { actor: string; campaign: string }
        Returns: {
          actor_id: string
          answered_at: string | null
          answered_by: string | null
          campaign_id: string
          created_at: string
          end_reason: string | null
          expedition_id: string
          id: string
          player_user_id: string | null
          status: string
          undone: boolean
          updated_at: string
          version: number
        }[]
        SetofOptions: {
          from: "*"
          to: "character_switches"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      take_back_character_switch: {
        Args: { seen_version?: number; switch: string }
        Returns: {
          actor_id: string
          answered_at: string | null
          answered_by: string | null
          campaign_id: string
          created_at: string
          end_reason: string | null
          expedition_id: string
          id: string
          player_user_id: string | null
          status: string
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "character_switches"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      take_back_check_words: {
        Args: { reveal: string }
        Returns: {
          campaign_id: string
          check_result_id: string
          created_at: string
          id: string
          shown_at: string
          taken_back: boolean
          updated_at: string
          words: string
        }
        SetofOptions: {
          from: "*"
          to: "check_reveals"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      take_back_sheet_change: {
        Args: { change: string; seen_version?: number }
        Returns: {
          actor_id: string
          answered_at: string | null
          answered_by: string | null
          campaign_id: string
          created_at: string
          created_by: string | null
          field: string
          from_value: number | null
          id: string
          label: string
          reason: string
          requester_id: string | null
          status: string
          to_value: number
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "sheet_changes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      take_spell_from_book: {
        Args: { book: string; spell: string }
        Returns: {
          actor_id: string
          campaign_id: string
          created_at: string
          id: string
          name: string
          place: number
          spells: Json
          state: string | null
          undone: boolean
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "spell_books"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      take_turn: {
        Args: {
          by_seconds: number
          campaign: string
          days?: Json
          plans: Json
          rest?: Json
          seen_version: number
        }
        Returns: {
          campaign_id: string
          created_at: string
          id: string
          seconds: number
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "campaign_clocks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      take_town_room: {
        Args: {
          actor: string
          campaign: string
          entry_key: string
          nights?: number
          pay_way: string
          room: string
          seen_price: Json
        }
        Returns: string
      }
      tell_item: {
        Args: { facts: string[]; line: string; seen_version?: number }
        Returns: number
      }
      town_inn_for_gm: {
        Args: { campaign: string; entry_key: string; town: string }
        Returns: Json
      }
      town_inn_for_players: {
        Args: {
          as_player?: string
          campaign: string
          entry_key: string
          who: string
        }
        Returns: Json
      }
      town_nights_due: {
        Args: { as_player?: string; campaign: string }
        Returns: Json
      }
      town_names_for_players: {
        Args: { as_player?: string; campaign: string }
        Returns: {
          common: boolean
          entry_key: string
          group_number: number
          in_key: boolean
          listed: boolean
          map_number: string
          name: string
          service: boolean
          shop: boolean
        }[]
      }
      town_parts_shown: {
        Args: { visit: string }
        Returns: {
          piece_id: string
        }[]
      }
      town_services_for_gm: {
        Args: { campaign: string; entry_key: string; town: string }
        Returns: Json
      }
      town_services_for_players: {
        Args: {
          as_player?: string
          campaign: string
          entry_key: string
          who: string
        }
        Returns: Json
      }
      town_spots_for_players: {
        Args: { as_player?: string; campaign: string }
        Returns: {
          entry_key: string
          group_number: number
          stays_in: string
          x: number
          y: number
        }[]
      }
      town_whereabouts: {
        Args: { as_player?: string; campaign: string }
        Returns: {
          actor_id: string
          entry_key: string
          map_number: string
          place_name: string
          town_id: string
          town_name: string
        }[]
      }
      trap_alerts_for_me: {
        Args: { as_player?: string; campaign: string }
        Returns: {
          alert_id: string
          character_id: string
          damage: number
          effects: Json
        }[]
      }
      travel_move: {
        Args: {
          campaign: string
          cost: number
          group_no: number
          place_id?: string
          place_name?: string
          route_id?: string
          seen_version?: number
          terrain_id?: string
        }
        Returns: {
          campaign_id: string
          created_at: string
          created_by: string | null
          day: number
          expedition_id: string
          forced: number
          gm_per_day: number | null
          group_number: number
          id: string
          pace: string
          pending_owed: number | null
          pending_place_id: string | null
          pending_place_name: string | null
          pending_route_id: string | null
          pending_terrain_id: string | null
          route_id: string | null
          spent: number
          terrain_id: string | null
          total: number
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "travel_groups"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      undo_activity: {
        Args: { run_id: string }
        Returns: {
          activity_id: string
          activity_name: string
          actor_ids: string[]
          campaign_id: string
          created_at: string
          created_by: string | null
          day: number | null
          expedition_id: string
          finder_id: string | null
          group_number: number
          id: string
          outcome: string
          rolls: Json
          spent: number
          travel_group_id: string | null
          undone: boolean
          updated_at: string
          version: number
          yield_line_id: string | null
          yield_name: string | null
          yield_qty: number
        }
        SetofOptions: {
          from: "*"
          to: "activity_runs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      undo_buy: {
        Args: { request: string }
        Returns: {
          actor_id: string | null
          answer: Json | null
          answer_kind: string
          answered_at: string | null
          answered_by: string | null
          campaign_id: string
          cost_text: string
          created_at: string
          created_by: string | null
          direction: string
          entry: Json | null
          expedition_id: string | null
          group_number: number | null
          id: string
          kind: string
          prompt: Json
          replied_at: string | null
          reply: string | null
          requester_id: string | null
          status: string
          text: string
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      undo_find: { Args: { event_id: string }; Returns: undefined }
      undo_pick_patron: {
        Args: { actor: string; campaign: string }
        Returns: undefined
      }
      undo_request: { Args: { event_id: string }; Returns: undefined }
      undo_request_said: { Args: { event_id: string }; Returns: Json }
      unmark_mentor: {
        Args: {
          mentor: string
          seen_version?: number
        }
        Returns: {
          actor_id: string | null
          campaign_id: string
          classes: Json
          created_at: string
          created_by: string | null
          entry_id: string | null
          from_pack: boolean
          id: string
          level: number
          marked: boolean
          name: string
          pack_id: string | null
          place: string
          shown: boolean
          trains_to: number | null
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "mentors"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      unpin_table: {
        Args: { pin: string; seen_version?: number }
        Returns: {
          campaign_id: string
          created_at: string
          created_by: string | null
          id: string
          pinned_at: string
          table_id: string
          undone: boolean
          unpinned_at: string | null
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "table_pins"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      untell_item: {
        Args: { facts: string[]; line: string; seen_version?: number }
        Returns: number
      }
      use_ability: {
        Args: { ability: string; actor: string; spent: number }
        Returns: Json
      }
      use_marching_preset: {
        Args: {
          campaign: string
          party_group?: number
          preset_name: string
          seen_version?: number
        }
        Returns: {
          campaign_id: string
          created_at: string
          group_number: number
          id: string
          last_preset: string | null
          locked: boolean
          presets: Json
          rows: Json
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "marching_orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      use_safe_paths: {
        Args: { expedition: string }
        Returns: {
          campaign_id: string
          created_at: string
          ended_at: number | null
          ended_safe: boolean | null
          id: string
          mode: string
          safe_paths: boolean
          session_id: string | null
          started_at: number
          started_by: string | null
          steps_from: number | null
          summary: Json | null
          undone: boolean
          updated_at: string
          version: number
          who_went: string[]
        }
        SetofOptions: {
          from: "*"
          to: "expeditions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      weather_die: {
        Args: { campaign: string; table_id: string }
        Returns: string
      }
      withdraw_request: {
        Args: { request: string; seen_version?: number }
        Returns: {
          actor_id: string | null
          answer: Json | null
          answer_kind: string
          answered_at: string | null
          answered_by: string | null
          campaign_id: string
          cost_text: string
          created_at: string
          created_by: string | null
          direction: string
          entry: Json | null
          expedition_id: string | null
          group_number: number | null
          id: string
          kind: string
          prompt: Json
          replied_at: string | null
          reply: string | null
          requester_id: string | null
          status: string
          text: string
          undone: boolean
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
