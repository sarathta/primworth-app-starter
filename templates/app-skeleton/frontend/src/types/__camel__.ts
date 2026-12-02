// Shapes returned by api/__kebab__/*. Field names are the API's snake_case.
export interface Item {
  item_id: number;
  code: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_by: number | null;
  created_on: string;
  updated_by: number | null;
  updated_on: string;
}

export interface ItemInput {
  code: string;
  name: string;
  description?: string | null;
  is_active: boolean;
}
