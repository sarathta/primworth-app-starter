export type FieldType = string;

export interface FieldConfig {
  index: number;
  included: boolean;
  name: string;
  type: FieldType;
  uom: string;
  bulkApplied: boolean;
}

export interface ProcessorConfig {
  targetHeaderRow: number;
  fields: Pick<FieldConfig, 'index' | 'name' | 'type' | 'uom' | 'included'>[];
}

export const DEFAULT_FIELD_TYPES: FieldType[] = [
  'String',
  'Numeric',
  'Date',
  'DateTime',
  'Time',
  'Boolean',
];
