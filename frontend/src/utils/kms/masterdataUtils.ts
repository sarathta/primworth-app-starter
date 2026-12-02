import type {
  KmsGeneralDialogContext,
  KmsGeneralMaster,
  KmsGeneralMasterItem,
  KmsHierarchyDeleteWarning,
  KmsHierarchyDialogContext,
  KmsHierarchyDiscipline,
  KmsHierarchyDocumentCount,
  KmsHierarchyLevelKey,
  KmsHierarchySubCategory,
  KmsHierarchyTableRow,
  MasterTab,
} from '@/types/kms.types';

export const HIERARCHY_LEVELS: { key: KmsHierarchyLevelKey; label: string }[] = [
  { key: 'discipline', label: 'Disciplines' },
  { key: 'subCategory', label: 'Sub Categories' },
  { key: 'componentType', label: 'Component Types' },
  { key: 'documentType', label: 'Document Types' },
];

export const GENERAL_TABS: MasterTab[] = [
  { key: 'manufacturers', title: 'Manufacturers', kind: 'general' },
  { key: 'master_plant', title: 'Plants', kind: 'general' },
  { key: 'master_area', title: 'Areas', kind: 'general' },
  { key: 'master_equipment', title: 'Equipment', kind: 'general' },
  { key: 'metadata_keys', title: 'Metadata Keys', kind: 'general' },
];

export const MASTER_TABS: MasterTab[] = [
  { key: 'hierarchy', title: 'Hierarchy Masters', kind: 'hierarchy' },
  ...GENERAL_TABS,
];

export const KMS_MASTER_TABLE_ROWS = 12;
export const KMS_MASTER_TABLE_ROWS_OPTIONS = [12, 25, 50, 100];
export const KMS_MASTER_TABLE_PAGINATOR_TEMPLATE =
  'CurrentPageReport FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown';

export function filterMasterTableRows<T extends object>(rows: T[], search: string): T[] {
  const term = search.trim().toLowerCase();
  if (!term) {
    return rows;
  }

  return rows.filter((row) =>
    Object.values(row).some((value) => {
      if (value == null || typeof value === 'object') {
        return false;
      }

      return String(value).toLowerCase().includes(term);
    }),
  );
}

export const METADATA_CONTROL_TYPE_OPTIONS = [
  { label: 'DROPDOWN', value: 'DROPDOWN' },
  { label: 'TAGS', value: 'TAGS' },
];

export const HIERARCHY_TABLE_KEYS: Record<KmsHierarchyLevelKey, string> = {
  discipline: 'master_disciplines',
  subCategory: 'master_sub_categories',
  componentType: 'master_component_types',
  documentType: 'master_document_types',
};

export const HIERARCHY_REFERENCE_FIELDS: Record<KmsHierarchyLevelKey, string> = {
  discipline: 'disciplineId',
  subCategory: 'subCategoryId',
  componentType: 'componentTypeId',
  documentType: 'documentTypeId',
};

export const GENERAL_TAB_MAP: Record<string, string> = {
  manufacturers: 'Manufacturers',
  master_plant: 'Plants',
  master_area: 'Areas',
  master_equipment: 'Equipment',
  metadata_keys: 'Metadata Keys',
};

export const SHEET_NAME_BY_TABLE_KEY: Record<string, string> = {
  master_disciplines: 'Disciplines',
  master_sub_categories: 'Sub Categories',
  master_component_types: 'Component Types',
  master_document_types: 'Document Types',
  manufacturers: 'Manufacturers',
  master_plant: 'Plants',
  master_area: 'Areas',
  master_equipment: 'Equipment',
  metadata_keys: 'Metadata Keys',
};

export function findDiscipline(
  disciplines: KmsHierarchyDiscipline[],
  disciplineId: number | null,
): KmsHierarchyDiscipline | undefined {
  if (disciplineId == null) return undefined;
  return disciplines.find((item) => item.id === disciplineId);
}

export function findSubCategory(
  disciplines: KmsHierarchyDiscipline[],
  disciplineId: number | null,
  subCategoryId: number | null,
): KmsHierarchySubCategory | undefined {
  if (disciplineId == null || subCategoryId == null) return undefined;
  return findDiscipline(disciplines, disciplineId)?.subCategories.find((item) => item.id === subCategoryId);
}

export function needsDiscipline(level: KmsHierarchyLevelKey): boolean {
  return level !== 'discipline';
}

export function needsSubCategory(level: KmsHierarchyLevelKey): boolean {
  return level === 'componentType' || level === 'documentType';
}

export function needsComponentType(level: KmsHierarchyLevelKey): boolean {
  return level === 'documentType';
}

export function newHierarchyDialog(
  mode: 'add' | 'edit',
  level: KmsHierarchyLevelKey,
): KmsHierarchyDialogContext {
  const levelLabel = HIERARCHY_LEVELS.find((item) => item.key === level)?.label ?? 'Disciplines';

  return {
    mode,
    level,
    levelLabel,
    name: '',
    nameMode: 'new',
    disciplineId: null,
    subCategoryId: null,
    componentTypeId: null,
  };
}

export function newGeneralDialog(
  tableKey: string,
  masterName: string,
  mode: 'add' | 'edit' = 'add',
): KmsGeneralDialogContext {
  return {
    mode,
    tableKey,
    masterName,
    name: '',
    keyName: '',
    controlType: tableKey === 'metadata_keys' ? 'DROPDOWN' : '',
    isActive: true,
    isMultiselect: false,
    isRequired: true,
  };
}

export function itemLabel(item: KmsGeneralMasterItem): string {
  return item.name ?? item.displayName ?? item.keyName ?? '';
}

export function sheetNameByTableKey(tableKey: string): string {
  return SHEET_NAME_BY_TABLE_KEY[tableKey] ?? tableKey;
}

export function exportFileNameByTableKey(tableKey: string): string {
  const today = new Date();
  const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  return `KMS_${tableKey}_${date}.xlsx`;
}

export function exportAllMastersFileName(): string {
  const now = new Date();
  return `KMS_Masterdata_${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}.xlsx`;
}

export function exportHierarchyMastersFileName(): string {
  const today = new Date();
  const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  return `KMS_Hierarchy_Masters_${date}.xlsx`;
}

export function refreshHierarchyRows(
  disciplines: KmsHierarchyDiscipline[],
  hierarchyLevel: KmsHierarchyLevelKey,
  filterDisciplineId: number | null,
  filterSubCategoryId: number | null,
  filterComponentTypeId: number | null,
): KmsHierarchyTableRow[] {
  const rows: KmsHierarchyTableRow[] = [];

  for (const discipline of disciplines) {
    if (hierarchyLevel === 'discipline') {
      rows.push({
        id: discipline.id,
        name: discipline.name,
        level: 'discipline',
        levelLabel: 'Discipline',
        pathLabel: discipline.name,
        disciplineId: discipline.id,
      });
      continue;
    }

    for (const subCategory of discipline.subCategories) {
      if (hierarchyLevel === 'subCategory') {
        rows.push({
          id: subCategory.id,
          name: subCategory.name,
          level: 'subCategory',
          levelLabel: 'Sub Category',
          pathLabel: `${discipline.name} / ${subCategory.name}`,
          disciplineId: discipline.id,
          subCategoryId: subCategory.id,
        });
        continue;
      }

      for (const componentType of subCategory.componentTypes) {
        if (hierarchyLevel === 'componentType') {
          rows.push({
            id: componentType.id,
            name: componentType.name,
            level: 'componentType',
            levelLabel: 'Component Type',
            pathLabel: `${discipline.name} / ${subCategory.name} / ${componentType.name}`,
            disciplineId: discipline.id,
            subCategoryId: subCategory.id,
            componentTypeId: componentType.id,
          });
          continue;
        }

        for (const documentType of componentType.documentTypes) {
          rows.push({
            id: documentType.id,
            name: documentType.name,
            level: 'documentType',
            levelLabel: 'Document Type',
            pathLabel: `${discipline.name} / ${subCategory.name} / ${componentType.name} / ${documentType.name}`,
            disciplineId: discipline.id,
            subCategoryId: subCategory.id,
            componentTypeId: componentType.id,
          });
        }
      }
    }
  }

  return rows.filter((row) => {
    if (filterDisciplineId != null && row.disciplineId !== filterDisciplineId) return false;
    if (filterSubCategoryId != null && row.subCategoryId !== filterSubCategoryId) return false;
    if (filterComponentTypeId != null && row.componentTypeId !== filterComponentTypeId) return false;
    return true;
  });
}

export function collectAllItemsAtLevel(
  disciplines: KmsHierarchyDiscipline[],
  level: KmsHierarchyLevelKey,
): { id: number; name: string }[] {
  const items: { id: number; name: string }[] = [];

  for (const discipline of disciplines) {
    if (level === 'discipline') {
      items.push({ id: discipline.id, name: discipline.name });
      continue;
    }

    for (const subCategory of discipline.subCategories) {
      if (level === 'subCategory') {
        items.push({ id: subCategory.id, name: subCategory.name });
        continue;
      }

      for (const componentType of subCategory.componentTypes) {
        if (level === 'componentType') {
          items.push({ id: componentType.id, name: componentType.name });
          continue;
        }

        for (const documentType of componentType.documentTypes) {
          items.push({ id: documentType.id, name: documentType.name });
        }
      }
    }
  }

  return items;
}

export function collectAllNamesAtLevel(disciplines: KmsHierarchyDiscipline[], level: KmsHierarchyLevelKey): string[] {
  const names = new Set(collectAllItemsAtLevel(disciplines, level).map((item) => item.name));
  return [...names].sort((a, b) => a.localeCompare(b));
}

export function collectSiblingItems(
  disciplines: KmsHierarchyDiscipline[],
  dialog: KmsHierarchyDialogContext,
): { id: number; name: string }[] {
  if (dialog.level === 'discipline') {
    return disciplines.map((item) => ({ id: item.id, name: item.name }));
  }

  if (dialog.level === 'subCategory' && dialog.disciplineId != null) {
    return (findDiscipline(disciplines, dialog.disciplineId)?.subCategories ?? []).map((item) => ({
      id: item.id,
      name: item.name,
    }));
  }

  if (dialog.level === 'componentType' && dialog.disciplineId != null && dialog.subCategoryId != null) {
    return (findSubCategory(disciplines, dialog.disciplineId, dialog.subCategoryId)?.componentTypes ?? []).map(
      (item) => ({ id: item.id, name: item.name }),
    );
  }

  if (
    dialog.level === 'documentType' &&
    dialog.disciplineId != null &&
    dialog.subCategoryId != null &&
    dialog.componentTypeId != null
  ) {
    const componentType = findSubCategory(disciplines, dialog.disciplineId, dialog.subCategoryId)?.componentTypes.find(
      (item) => item.id === dialog.componentTypeId,
    );

    return (componentType?.documentTypes ?? []).map((item) => ({
      id: item.id,
      name: item.name,
    }));
  }

  return [];
}

export function getNamesUsedByOtherSiblings(
  disciplines: KmsHierarchyDiscipline[],
  dialog: KmsHierarchyDialogContext,
): string[] {
  const excludeId = dialog.mode === 'edit' ? dialog.itemId : undefined;

  return collectSiblingItems(disciplines, dialog)
    .filter((sibling) => excludeId == null || sibling.id !== excludeId)
    .map((sibling) => sibling.name);
}

export function getAvailableHierarchyNames(
  disciplines: KmsHierarchyDiscipline[],
  dialog: KmsHierarchyDialogContext,
): string[] {
  const usedByOthers = getNamesUsedByOtherSiblings(disciplines, dialog);

  return collectAllNamesAtLevel(disciplines, dialog.level).filter(
    (name) => !usedByOthers.some((usedName) => usedName.trim() === name.trim()),
  );
}

export function getDefaultNameMode(
  disciplines: KmsHierarchyDiscipline[],
  dialog: KmsHierarchyDialogContext,
): 'existing' | 'new' {
  return getAvailableHierarchyNames(disciplines, dialog).length > 0 ? 'existing' : 'new';
}

export function findConflictingSiblingName(
  disciplines: KmsHierarchyDiscipline[],
  dialog: KmsHierarchyDialogContext,
): { name: string } | null {
  const name = dialog.name.trim();
  if (!name) {
    return null;
  }

  const excludeId = dialog.mode === 'edit' ? dialog.itemId : undefined;

  for (const sibling of collectSiblingItems(disciplines, dialog)) {
    if (excludeId != null && sibling.id === excludeId) {
      continue;
    }

    if (sibling.name.trim() === name) {
      return { name: sibling.name };
    }
  }

  return null;
}

export function getHierarchyDuplicateNameMessage(
  disciplines: KmsHierarchyDiscipline[],
  dialog: KmsHierarchyDialogContext,
): string | null {
  if (!dialog.name.trim()) {
    return null;
  }

  if (dialog.mode === 'add' && dialog.nameMode === 'existing') {
    return null;
  }

  const conflict = findConflictingSiblingName(disciplines, dialog);
  if (!conflict) {
    return null;
  }

  return `Name already exists under this parent as "${conflict.name}".`;
}

export function getGeneralDuplicateNameMessage(
  activeGeneralMaster: KmsGeneralMaster | undefined,
  dialog: KmsGeneralDialogContext,
  isMetadataKeysTab: boolean,
): string | null {
  if (!dialog.name.trim() || isMetadataKeysTab) {
    return null;
  }

  const match = (activeGeneralMaster?.data ?? []).find(
    (item) => item.id !== dialog.itemId && (item.name ?? '').trim() === dialog.name.trim(),
  );

  return match?.name ? `Name already exists as "${match.name}".` : null;
}

export function validateHierarchyDialog(
  disciplines: KmsHierarchyDiscipline[],
  dialog: KmsHierarchyDialogContext,
): boolean {
  if (!dialog.name.trim()) return false;
  if (needsDiscipline(dialog.level) && dialog.disciplineId == null) return false;
  if (needsSubCategory(dialog.level) && dialog.subCategoryId == null) return false;
  if (needsComponentType(dialog.level) && dialog.componentTypeId == null) return false;
  if (getHierarchyDuplicateNameMessage(disciplines, dialog)) return false;

  if (dialog.mode === 'add' && dialog.nameMode === 'existing') {
    const conflict = findConflictingSiblingName(disciplines, dialog);
    if (conflict) {
      return false;
    }
  }

  return true;
}

export function validateGeneralDialog(
  dialog: KmsGeneralDialogContext,
  activeGeneralMaster: KmsGeneralMaster | undefined,
  isMetadataKeysTab: boolean,
): boolean {
  if (isMetadataKeysTab) {
    return !!dialog.keyName.trim() && !!dialog.controlType.trim();
  }

  if (!dialog.name.trim()) return false;
  if (getGeneralDuplicateNameMessage(activeGeneralMaster, dialog, isMetadataKeysTab)) return false;

  return true;
}

function normalizeHierarchyType(value: string): string {
  return value.trim().toLowerCase().replace(/[\s_-]+/g, '');
}

function findNodeDocumentCount(
  items: KmsHierarchyDocumentCount[],
  id: number,
  targetType: string,
): number | null {
  for (const item of items) {
    if (item.id === id && normalizeHierarchyType(item.type) === targetType) {
      return item.documentCount;
    }

    if (item.children?.length) {
      const found = findNodeDocumentCount(item.children, id, targetType);
      if (found != null) {
        return found;
      }
    }
  }

  return null;
}

function findHierarchyDocumentCount(
  hierarchyDocumentCounts: KmsHierarchyDocumentCount[],
  id: number,
  level: KmsHierarchyLevelKey,
): number {
  const targetType = normalizeHierarchyType(level);
  return findNodeDocumentCount(hierarchyDocumentCounts, id, targetType) ?? 0;
}

function getHierarchyDeleteImpact(
  disciplines: KmsHierarchyDiscipline[],
  row: KmsHierarchyTableRow,
): { subCategories: number; componentTypes: number; documentTypes: number } {
  const empty = { subCategories: 0, componentTypes: 0, documentTypes: 0 };

  if (row.level === 'documentType') {
    return empty;
  }

  if (row.level === 'discipline') {
    const discipline = findDiscipline(disciplines, row.disciplineId ?? row.id);
    if (!discipline) {
      return empty;
    }

    let componentTypes = 0;
    let documentTypes = 0;

    for (const subCategory of discipline.subCategories) {
      componentTypes += subCategory.componentTypes.length;
      for (const componentType of subCategory.componentTypes) {
        documentTypes += componentType.documentTypes.length;
      }
    }

    return {
      subCategories: discipline.subCategories.length,
      componentTypes,
      documentTypes,
    };
  }

  if (row.level === 'subCategory' && row.disciplineId != null && row.subCategoryId != null) {
    const subCategory = findSubCategory(disciplines, row.disciplineId, row.subCategoryId);
    if (!subCategory) {
      return empty;
    }

    let documentTypes = 0;
    for (const componentType of subCategory.componentTypes) {
      documentTypes += componentType.documentTypes.length;
    }

    return {
      subCategories: 0,
      componentTypes: subCategory.componentTypes.length,
      documentTypes,
    };
  }

  if (
    row.level === 'componentType' &&
    row.disciplineId != null &&
    row.subCategoryId != null &&
    row.componentTypeId != null
  ) {
    const componentType = findSubCategory(disciplines, row.disciplineId, row.subCategoryId)?.componentTypes.find(
      (item) => item.id === row.componentTypeId,
    );

    return {
      subCategories: 0,
      componentTypes: 0,
      documentTypes: componentType?.documentTypes.length ?? 0,
    };
  }

  return empty;
}

export function buildHierarchyDeleteWarning(
  disciplines: KmsHierarchyDiscipline[],
  hierarchyDocumentCounts: KmsHierarchyDocumentCount[],
  row: KmsHierarchyTableRow,
): KmsHierarchyDeleteWarning {
  const impact = getHierarchyDeleteImpact(disciplines, row);
  const impacts: { label: string; count: number }[] = [];

  if (impact.subCategories > 0) {
    impacts.push({
      label: impact.subCategories === 1 ? 'Sub Category' : 'Sub Categories',
      count: impact.subCategories,
    });
  }

  if (impact.componentTypes > 0) {
    impacts.push({
      label: impact.componentTypes === 1 ? 'Component Type' : 'Component Types',
      count: impact.componentTypes,
    });
  }

  if (impact.documentTypes > 0) {
    impacts.push({
      label: impact.documentTypes === 1 ? 'Document Type' : 'Document Types',
      count: impact.documentTypes,
    });
  }

  return {
    levelLabel: row.levelLabel,
    name: row.name,
    hasChildren: impacts.length > 0,
    impacts,
    relatedDocuments: findHierarchyDocumentCount(hierarchyDocumentCounts, row.id, row.level),
    referenceField: HIERARCHY_REFERENCE_FIELDS[row.level],
  };
}

export function buildExportRows(
  tableKey: string,
  disciplines: KmsHierarchyDiscipline[],
  activeGeneralMaster: KmsGeneralMaster | undefined,
): string[][] {
  switch (tableKey) {
    case 'master_disciplines':
      return [['Name'], ...disciplines.map((discipline) => [discipline.name ?? ''])];
    case 'master_sub_categories':
      return [
        ['Discipline Name', 'Name'],
        ...disciplines.flatMap((discipline) =>
          (discipline.subCategories ?? []).map((sub) => [discipline.name ?? '', sub.name ?? '']),
        ),
      ];
    case 'master_component_types':
      return [
        ['Discipline Name', 'Sub Category Name', 'Name'],
        ...disciplines.flatMap((discipline) =>
          (discipline.subCategories ?? []).flatMap((sub) =>
            (sub.componentTypes ?? []).map((comp) => [discipline.name ?? '', sub.name ?? '', comp.name ?? '']),
          ),
        ),
      ];
    case 'master_document_types':
      return [
        ['Discipline Name', 'Sub Category Name', 'Component Type Name', 'Name'],
        ...disciplines.flatMap((discipline) =>
          (discipline.subCategories ?? []).flatMap((sub) =>
            (sub.componentTypes ?? []).flatMap((comp) =>
              (comp.documentTypes ?? []).map((doc) => [
                discipline.name ?? '',
                sub.name ?? '',
                comp.name ?? '',
                doc.name ?? '',
              ]),
            ),
          ),
        ),
      ];
    case 'metadata_keys':
      return [
        ['Key Name', 'Display Name', 'Control Type', 'Is Multiselect', 'Is Required', 'Is Active', 'Display Order'],
        ...(activeGeneralMaster?.data ?? []).map((item) => [
          item.keyName ?? '',
          item.displayName ?? '',
          item.controlType ?? '',
          item.isMultiselect != null ? String(item.isMultiselect) : '',
          item.isRequired != null ? String(item.isRequired) : '',
          item.isActive != null ? String(item.isActive) : '',
          item.displayOrder != null ? String(item.displayOrder) : '',
        ]),
      ];
    default:
      return [['Name'], ...(activeGeneralMaster?.data ?? []).map((item) => [item.name ?? ''])];
  }
}

export function buildAllMastersHierarchyRows(disciplines: KmsHierarchyDiscipline[]): string[][] {
  const hierarchyRows: string[][] = [['Discipline', 'Sub Category', 'Component Type', 'Document Type']];

  for (const discipline of disciplines ?? []) {
    if (!discipline?.subCategories?.length) {
      hierarchyRows.push([discipline.name ?? '', '', '', '']);
      continue;
    }

    for (const sub of discipline.subCategories) {
      if (!sub?.componentTypes?.length) {
        hierarchyRows.push([discipline.name ?? '', sub?.name ?? '', '', '']);
        continue;
      }

      for (const comp of sub.componentTypes) {
        if (!comp?.documentTypes?.length) {
          hierarchyRows.push([discipline.name ?? '', sub?.name ?? '', comp?.name ?? '', '']);
          continue;
        }

        for (const docType of comp.documentTypes) {
          hierarchyRows.push([discipline.name ?? '', sub?.name ?? '', comp?.name ?? '', docType?.name ?? '']);
        }
      }
    }
  }

  return hierarchyRows;
}

export function buildAllMastersGeneralSheetRows(
  master: KmsGeneralMaster,
): { sheetName: string; rows: string[][] } {
  const isMetadata = master.tableKey === 'metadata_keys';
  const sheetName = GENERAL_TAB_MAP[master.tableKey] ?? master.masterName ?? master.tableKey;

  if (isMetadata) {
    return {
      sheetName,
      rows: [
        ['Id', 'Key Name'],
        ...(master.data ?? []).map((item) => [item.id != null ? String(item.id) : '', item.keyName ?? '']),
      ],
    };
  }

  return {
    sheetName,
    rows: [
      ['Id', 'Name'],
      ...(master.data ?? []).map((item) => [item.id != null ? String(item.id) : '', item.name ?? item.displayName ?? '']),
    ],
  };
}

export function currentTableKeyForImportExport(
  activeTab: MasterTab | undefined,
  hierarchyLevel: KmsHierarchyLevelKey,
  activeGeneralMaster: KmsGeneralMaster | undefined,
): string | null {
  if (activeTab?.kind === 'hierarchy') {
    return HIERARCHY_TABLE_KEYS[hierarchyLevel];
  }

  return activeGeneralMaster?.tableKey ?? null;
}
