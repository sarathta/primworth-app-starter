// Shapes returned by api/raw-material-planner/*. Field names are the API's snake_case,
// the same convention every other platform service uses.

export interface RawMaterial {
  raw_material_id: number;
  code: string;
  name: string;
  category_id: number;
  category_name: string;
  unit_id: number;
  unit_symbol: string;
  description: string | null;
  is_active: boolean;
  created_by: number | null;
  created_on: string;
  updated_by: number | null;
  updated_on: string;
}

export interface RawMaterialInput {
  code: string;
  name: string;
  category_id: number;
  unit_id: number;
  description?: string | null;
  is_active: boolean;
}

export interface RawMaterialCategory {
  category_id: number;
  code: string;
  name: string;
  is_active: boolean;
}

export interface MeasurementUnit {
  unit_id: number;
  code: string;
  name: string;
  symbol: string;
  is_active: boolean;
}
