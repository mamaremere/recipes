
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "imports": {
                  Row: {
                    "created_at": string,"created_by": string | null,"deleted_at": string | null,"error": string | null,"id": string,"recipe_id": string | null,"result": Json | null,"source_text": string | null,"source_url": string | null,"status": string,"updated_at": string,"usage": Json | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"error"?: string | null,"id"?: string,"recipe_id"?: string | null,"result"?: Json | null,"source_text"?: string | null,"source_url"?: string | null,"status"?: string,"updated_at"?: string,"usage"?: Json | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"error"?: string | null,"id"?: string,"recipe_id"?: string | null,"result"?: Json | null,"source_text"?: string | null,"source_url"?: string | null,"status"?: string,"updated_at"?: string,"usage"?: Json | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "imports_recipe_id_fkey"
      columns: ["recipe_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["id"]
    }
                  ]
                },"ingredient_units": {
                  Row: {
                    "created_at": string,"ingredient_id": string,"to_base": number,"unit_code": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"ingredient_id": string,"to_base": number,"unit_code": string
                  }
                  Update: {
                    "created_at"?: string,"ingredient_id"?: string,"to_base"?: number,"unit_code"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ingredient_units_ingredient_id_fkey"
      columns: ["ingredient_id"]
isOneToOne: false
      referencedRelation: "ingredients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ingredient_units_unit_code_fkey"
      columns: ["unit_code"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["code"]
    }
                  ]
                },"ingredients": {
                  Row: {
                    "aliases": (string)[],"base_unit": string,"created_at": string,"deleted_at": string | null,"id": string,"is_staple": boolean,"name": string,"section_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "aliases"?: (string)[],"base_unit": string,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"is_staple"?: boolean,"name": string,"section_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "aliases"?: (string)[],"base_unit"?: string,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"is_staple"?: boolean,"name"?: string,"section_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ingredients_base_unit_fkey"
      columns: ["base_unit"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "ingredients_section_id_fkey"
      columns: ["section_id"]
isOneToOne: false
      referencedRelation: "shopping_list_lines"
      referencedColumns: ["section_id"]
    },{
      foreignKeyName: "ingredients_section_id_fkey"
      columns: ["section_id"]
isOneToOne: false
      referencedRelation: "store_sections"
      referencedColumns: ["id"]
    }
                  ]
                },"list_items": {
                  Row: {
                    "added_by": string | null,"batch_id": string,"carried_from": string | null,"checked_at": string | null,"checked_by": string | null,"created_at": string,"deleted_at": string | null,"id": string,"ingredient_id": string | null,"label": string | null,"quantity": number | null,"recipe_id": string | null,"trip_id": string | null,"unit_code": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_by"?: string | null,"batch_id"?: string,"carried_from"?: string | null,"checked_at"?: string | null,"checked_by"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"ingredient_id"?: string | null,"label"?: string | null,"quantity"?: number | null,"recipe_id"?: string | null,"trip_id"?: string | null,"unit_code"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "added_by"?: string | null,"batch_id"?: string,"carried_from"?: string | null,"checked_at"?: string | null,"checked_by"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"ingredient_id"?: string | null,"label"?: string | null,"quantity"?: number | null,"recipe_id"?: string | null,"trip_id"?: string | null,"unit_code"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "list_items_carried_from_fkey"
      columns: ["carried_from"]
isOneToOne: false
      referencedRelation: "list_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "list_items_carried_from_fkey"
      columns: ["carried_from"]
isOneToOne: false
      referencedRelation: "shopping_list_lines"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "list_items_ingredient_id_fkey"
      columns: ["ingredient_id"]
isOneToOne: false
      referencedRelation: "ingredients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "list_items_recipe_id_fkey"
      columns: ["recipe_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "list_items_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "shopping_trips"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "list_items_unit_code_fkey"
      columns: ["unit_code"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["code"]
    }
                  ]
                },"members": {
                  Row: {
                    "created_at": string,"email": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string
                  }
                  Relationships: [
                    
                  ]
                },"recipe_ingredients": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"group_label": string | null,"id": string,"ingredient_id": string,"note": string | null,"original_text": string | null,"position": number,"quantity": number | null,"recipe_id": string,"unit_code": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"group_label"?: string | null,"id"?: string,"ingredient_id": string,"note"?: string | null,"original_text"?: string | null,"position": number,"quantity"?: number | null,"recipe_id": string,"unit_code"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"group_label"?: string | null,"id"?: string,"ingredient_id"?: string,"note"?: string | null,"original_text"?: string | null,"position"?: number,"quantity"?: number | null,"recipe_id"?: string,"unit_code"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "recipe_ingredients_ingredient_id_fkey"
      columns: ["ingredient_id"]
isOneToOne: false
      referencedRelation: "ingredients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipe_ingredients_recipe_id_fkey"
      columns: ["recipe_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipe_ingredients_unit_code_fkey"
      columns: ["unit_code"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["code"]
    }
                  ]
                },"recipe_revisions": {
                  Row: {
                    "id": string,"recipe_id": string,"saved_at": string,"saved_by": string | null,"snapshot": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"recipe_id": string,"saved_at"?: string,"saved_by"?: string | null,"snapshot": NonNullable<Json>
                  }
                  Update: {
                    "id"?: string,"recipe_id"?: string,"saved_at"?: string,"saved_by"?: string | null,"snapshot"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "recipe_revisions_recipe_id_fkey"
      columns: ["recipe_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["id"]
    }
                  ]
                },"recipes": {
                  Row: {
                    "created_at": string,"created_by": string | null,"deleted_at": string | null,"description": string | null,"id": string,"image_url": string | null,"servings": number | null,"source_name": string | null,"source_url": string | null,"status": string,"steps": NonNullable<Json>,"title": string,"updated_at": string,"video_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"description"?: string | null,"id"?: string,"image_url"?: string | null,"servings"?: number | null,"source_name"?: string | null,"source_url"?: string | null,"status"?: string,"steps"?: NonNullable<Json>,"title": string,"updated_at"?: string,"video_url"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"description"?: string | null,"id"?: string,"image_url"?: string | null,"servings"?: number | null,"source_name"?: string | null,"source_url"?: string | null,"status"?: string,"steps"?: NonNullable<Json>,"title"?: string,"updated_at"?: string,"video_url"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"shopping_trips": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"finished_at": string,"finished_by": string | null,"id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"finished_at"?: string,"finished_by"?: string | null,"id"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"finished_at"?: string,"finished_by"?: string | null,"id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"store_sections": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"id": string,"name": string,"position": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"id"?: string,"name": string,"position": number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"id"?: string,"name"?: string,"position"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"units": {
                  Row: {
                    "code": string,"dimension": string,"plural": string,"singular": string,"to_base": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"dimension": string,"plural": string,"singular": string,"to_base"?: number | null
                  }
                  Update: {
                    "code"?: string,"dimension"?: string,"plural"?: string,"singular"?: string,"to_base"?: number | null
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            "recipe_ingredient_lines": {
                  Row: {
                    "base_quantity": number | null,"base_unit": string,"group_label": string | null,"id": string,"ingredient_id": string,"ingredient_name": string,"note": string | null,"position": number,"quantity": number | null,"recipe_id": string,"unit_code": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "ingredients_base_unit_fkey"
      columns: ["base_unit"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "recipe_ingredients_ingredient_id_fkey"
      columns: ["ingredient_id"]
isOneToOne: false
      referencedRelation: "ingredients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipe_ingredients_recipe_id_fkey"
      columns: ["recipe_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipe_ingredients_unit_code_fkey"
      columns: ["unit_code"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["code"]
    }
                  ]
                },"recipe_use_totals": {
                  Row: {
                    "last_used_at": string | null,"recipe_id": string | null,"times_used": number
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "list_items_recipe_id_fkey"
      columns: ["recipe_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["id"]
    }
                  ]
                },"recipe_uses": {
                  Row: {
                    "finished_at": string,"recipe_id": string | null,"recipe_title": string,"trip_id": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "list_items_recipe_id_fkey"
      columns: ["recipe_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "list_items_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "shopping_trips"
      referencedColumns: ["id"]
    }
                  ]
                },"shopping_list_lines": {
                  Row: {
                    "base_quantity": number | null,"base_unit": string | null,"batch_id": string,"checked_at": string | null,"created_at": string,"deleted_at": string | null,"id": string,"ingredient_id": string | null,"is_carried": boolean | null,"is_staple": boolean,"label": string | null,"name": string | null,"quantity": number | null,"recipe_id": string | null,"recipe_title": string | null,"section_id": string | null,"section_name": string | null,"section_position": number | null,"trip_id": string | null,"unit_code": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "ingredients_base_unit_fkey"
      columns: ["base_unit"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "list_items_ingredient_id_fkey"
      columns: ["ingredient_id"]
isOneToOne: false
      referencedRelation: "ingredients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "list_items_recipe_id_fkey"
      columns: ["recipe_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "list_items_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "shopping_trips"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "list_items_unit_code_fkey"
      columns: ["unit_code"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["code"]
    }
                  ]
                }
          }
          Functions: {
            "add_recipe_to_list":
{ Args: { "p_batch_id"?: string,"p_recipe_id": string }; Returns: string
                           },
"finish_shopping":
{ Args: { "p_keep_unticked"?: boolean,"p_trip_id"?: string }; Returns: string
                           },
"is_member":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"save_recipe":
{ Args: { "p_recipe": Json,"p_recipe_id": string }; Returns: string
                           },
"to_base_quantity":
{ Args: { "p_ingredient_id": string,"p_quantity": number,"p_unit_code": string }; Returns: number
                           },
"undo_finish_shopping":
{ Args: { "p_trip_id": string }; Returns: undefined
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

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
