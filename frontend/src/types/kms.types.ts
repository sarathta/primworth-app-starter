export interface KmsHierarchyMasterMeta {
  masterName: string;
  tableKey: string;
  level: number;
}

export interface KmsHierarchyDocumentType {
  id: number;
  name: string;
}

export interface KmsHierarchyComponentType {
  id: number;
  name: string;
  documentTypes: KmsHierarchyDocumentType[];
}

export interface KmsHierarchySubCategory {
  id: number;
  name: string;
  componentTypes: KmsHierarchyComponentType[];
}

export interface KmsHierarchyDiscipline {
  id: number;
  name: string;
  subCategories: KmsHierarchySubCategory[];
}

export interface KmsHierarchyMastersResponse {
  masters: KmsHierarchyMasterMeta[];
  disciplines: KmsHierarchyDiscipline[];
}

export type KmsHierarchyLevelKey = 'discipline' | 'subCategory' | 'componentType' | 'documentType';

export interface KmsHierarchyTableRow {
  id: number;
  name: string;
  level: KmsHierarchyLevelKey;
  levelLabel: string;
  pathLabel: string;
  disciplineId?: number;
  subCategoryId?: number;
  componentTypeId?: number;
}

export interface KmsHierarchyDialogContext {
  mode: 'add' | 'edit';
  level: KmsHierarchyLevelKey;
  levelLabel: string;
  itemId?: number;
  name: string;
  nameMode: 'existing' | 'new';
  disciplineId: number | null;
  subCategoryId: number | null;
  componentTypeId: number | null;
}

export interface KmsGeneralMasterItem {
  id: number;
  name?: string;
  keyName?: string;
  displayName?: string;
  displayOrder?: number;
  isActive?: boolean;
  controlType?: string | null;
  isMultiselect?: boolean;
  isRequired?: boolean;
}

export interface KmsGeneralMaster {
  masterName: string;
  tableKey: string;
  data: KmsGeneralMasterItem[];
}

export interface KmsGeneralMastersResponse {
  masters: KmsGeneralMaster[];
}

export interface KmsGeneralDialogContext {
  mode: 'add' | 'edit';
  tableKey: string;
  masterName: string;
  itemId?: number;
  name: string;
  keyName: string;
  controlType: string;
  isActive: boolean;
  isMultiselect: boolean;
  isRequired: boolean;
}

export interface KmsApiResponse {
  success?: boolean;
  isSuccess?: boolean;
  message?: string;
}

export interface KmsSaveHierarchyMasterRequest {
  tableKey: string;
  id?: number | null;
  name: string;
  disciplineId?: number | null;
  subCategoryId?: number | null;
  componentTypeId?: number | null;
}

export interface KmsSaveGeneralMasterRequest {
  tableKey: string;
  id?: number | null;
  name?: string;
  keyName?: string;
  displayName?: string;
  displayOrder?: number;
  isActive?: boolean;
  isMultiselect?: boolean;
  controlType?: string;
  isRequired?: boolean;
}

export interface KmsDocumentMetadataEntry {
  metadataKeyId: number;
  keyName: string;
  controlType: string;
  isMultiselect: boolean;
  value: number | string | null;
  values: Array<number | string>;
  displayValues: string[];
}

export interface KmsCreateDocumentRequest {
  disciplineId: number;
  subCategoryId: number;
  componentTypeId: number;
  documentTypeId: number;
  title: string;
  description: string;
  version: string;
  remarks: string;
  fileName: string;
  fileExtension: string;
  fileSize: number;
  fileType: string;
  metadata: KmsDocumentMetadataEntry[];
}

export interface KmsHierarchyDocumentCount {
  id: number;
  name: string;
  type: string;
  documentCount: number;
  children: KmsHierarchyDocumentCount[];
}

export interface KmsDocumentMetadataValue {
  metadataKeyId?: number;
  keyName: string;
  controlType?: string;
  isMultiselect?: boolean;
  value?: number | string | null;
  values?: Array<number | string>;
  displayValues?: string[];
}

export interface KmsHierarchyDocument {
  documentId: number;
  documentNumber: string | null;
  title: string | null;
  discipline?: string | null;
  subCategory?: string | null;
  componentType: string | null;
  documentType: string | null;
  version: string | null;
  uploadedOn: string | null;
  originalFileName?: string | null;
  storedFileName?: string | null;
  fileName?: string | null;
  fileExtension?: string | null;
  fileType?: string | null;
  fileSize?: number | string | null;
  fileServerpath?: string | null;
  description?: string | null;
  remarks?: string | null;
  manufacturer: string | null;
  plant?: string | null;
  area: string | null;
  equipment?: string | null;
  model?: string | null;
  status?: string | null;
  checksum?: string | null;
  keywords?: string | null;
  metadata?: KmsDocumentMetadataValue[];
}

export interface KmsHierarchySelection {
  id: number;
  type: string;
  name: string;
  documentCount: number;
}

export interface KmsDocumentsByHierarchyResponse {
  result: KmsHierarchyDocument[];
  documentCount: number;
}

export interface KmsImportDocumentRow {
  title: string;
  discipline: string;
  subCategory: string;
  componentType: string;
  documentType: string;
  version?: string;
  description?: string;
  remarks?: string;
  originalFileName?: string;
  fileExtension?: string;
  fileSize?: string;
  fileServerpath?: string;
  metadata?: Record<string, string>;
}

export interface KmsImportDocumentsRequest {
  rows: KmsImportDocumentRow[];
}

export interface IdLabelOption {
  label: string;
  value: number;
}

export interface MasterTab {
  key: string;
  title: string;
  kind: 'hierarchy' | 'general';
}

export interface KmsHierarchyDeleteWarning {
  levelLabel: string;
  name: string;
  hasChildren: boolean;
  impacts: { label: string; count: number }[];
  relatedDocuments: number;
  referenceField: string;
}

export type MetaControl = 'dropdown' | 'multiselect' | 'text' | 'tags';

export interface MetaField {
  id: number;
  keyName: string;
  displayName: string;
  controlType: string;
  control: MetaControl;
  options: IdLabelOption[];
  value: number | number[] | string | string[] | null;
  draft: string;
  required: boolean;
}

export interface WizardStep {
  key: 'classification' | 'details' | 'metadata' | 'review';
  label: string;
}

export interface MetaFilterField {
  id: number;
  keyName: string;
  displayName: string;
  controlType: string;
  control: MetaControl;
  options: IdLabelOption[];
  value: number | number[] | string | string[] | null;
  draft: string;
}

export interface EditMetaField {
  id: number;
  keyName: string;
  displayName: string;
  controlType: string;
  control: MetaControl;
  options: IdLabelOption[];
  value: number | number[] | string | string[] | null;
  draft: string;
  required: boolean;
}

export interface DocumentTreeNode {
  key: string;
  label: string;
  data: KmsHierarchyDocumentCount;
  children?: DocumentTreeNode[];
  leaf?: boolean;
}
