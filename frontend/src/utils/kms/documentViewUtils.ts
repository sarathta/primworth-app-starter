import type { TreeNode } from 'primereact/treenode';
import type {
  DocumentTreeNode,
  EditMetaField,
  IdLabelOption,
  KmsDocumentMetadataValue,
  KmsGeneralMaster,
  KmsGeneralMasterItem,
  KmsHierarchyDiscipline,
  KmsHierarchyDocument,
  KmsHierarchyDocumentCount,
  KmsHierarchySelection,
  KmsImportDocumentRow,
  MetaControl,
  MetaFilterField,
} from '@/types/kms.types';
import { getFileNameFromContentDisposition } from '@/services/api';
import { chipValues, normalizeKey, optionLabel, singular } from '@/utils/kms/kmsHelpers';

export function toTreeNode(item: KmsHierarchyDocumentCount): DocumentTreeNode {
  const children = (item.children ?? []).map((child) => toTreeNode(child));

  return {
    key: `${item.type}-${item.id}`,
    label: item.name,
    data: item,
    children: children.length ? children : undefined,
    leaf: !children.length,
  };
}

export function findTreeNodeByKey(nodes: TreeNode[], key: string): TreeNode | null {
  for (const node of nodes) {
    if (node.key === key) {
      return node;
    }

    if (node.children?.length) {
      const match = findTreeNodeByKey(node.children, key);
      if (match) {
        return match;
      }
    }
  }

  return null;
}

export function hierarchySelectionFromNode(node: TreeNode | null | undefined): KmsHierarchySelection | null {
  if (!node?.data) {
    return null;
  }

  const item = node.data as KmsHierarchyDocumentCount;
  return {
    id: item.id,
    type: item.type,
    name: item.name,
    documentCount: item.documentCount,
  };
}

function findOptionsMaster(
  generalMasters: KmsGeneralMaster[],
  keyName: string,
  displayName: string,
): KmsGeneralMaster | undefined {
  const targets = [keyName, displayName]
    .map((value) => normalizeKey(value))
    .filter(Boolean);

  return generalMasters.find((master) => {
    if (master.tableKey === 'metadata_keys') {
      return false;
    }

    const names = [master.masterName, master.tableKey]
      .map((value) => normalizeKey(value ?? ''))
      .filter(Boolean);

    return targets.some((target) =>
      names.some(
        (name) =>
          name === target ||
          name.includes(target) ||
          target.includes(name) ||
          singular(name) === singular(target),
      ),
    );
  });
}

export function resolveDropdownOptions(
  generalMasters: KmsGeneralMaster[],
  keyName: string,
  displayName: string,
): IdLabelOption[] {
  const master = findOptionsMaster(generalMasters, keyName, displayName);
  if (!master) {
    return [];
  }

  return (master.data ?? [])
    .filter((item) => item.isActive !== false)
    .map((item) => ({
      label: item.name ?? item.displayName ?? item.keyName ?? '',
      value: item.id,
    }))
    .filter((item) => !!item.label);
}

function toFilterField(item: KmsGeneralMasterItem, generalMasters: KmsGeneralMaster[]): MetaFilterField {
  const keyName = (item.keyName || item.name || item.displayName || '').trim();
  const displayName = (item.displayName || item.keyName || item.name || keyName).trim();
  const controlType = (item.controlType || 'TEXT').trim().toUpperCase();
  const isMultiselect = !!item.isMultiselect;
  const isDropdown = controlType === 'DROPDOWN' || controlType === 'SELECT';
  const isTags = controlType === 'TAGS' || controlType === 'TAG';

  let control: MetaControl = 'text';
  if (isTags) {
    control = 'tags';
  } else if (isDropdown && isMultiselect) {
    control = 'multiselect';
  } else if (isDropdown) {
    control = 'dropdown';
  }

  const options = isDropdown ? resolveDropdownOptions(generalMasters, keyName, displayName) : [];

  return {
    id: item.id,
    keyName,
    displayName,
    controlType,
    control,
    options,
    value: control === 'multiselect' || control === 'tags' ? [] : control === 'dropdown' ? null : '',
    draft: '',
  };
}

export function buildFilterFields(generalMasters: KmsGeneralMaster[]): MetaFilterField[] {
  const metadataMaster = generalMasters.find(
    (master) =>
      master.tableKey === 'metadata_keys' ||
      master.masterName?.toLowerCase().includes('metadata'),
  );

  return (metadataMaster?.data ?? [])
    .filter((item) => item.isActive !== false)
    .filter((item) => !!(item.keyName || item.displayName || item.name))
    .map((item) => toFilterField(item, generalMasters));
}

export function hasFilterValue(field: MetaFilterField): boolean {
  if (field.control === 'multiselect' || field.control === 'tags') {
    return Array.isArray(field.value) && field.value.length > 0;
  }

  if (field.control === 'dropdown') {
    return field.value != null && field.value !== '';
  }

  return String(field.value ?? '').trim().length > 0;
}

export function filterTagValues(field: MetaFilterField | EditMetaField): string[] {
  if (!Array.isArray(field.value)) {
    return [];
  }

  return field.value.map((item) => String(item).trim()).filter(Boolean);
}

export function getDocumentFieldValue(doc: KmsHierarchyDocument, keyName: string): string {
  const key = normalizeKey(keyName);
  const map: Record<string, string | null | undefined> = {
    manufacturer: doc.manufacturer,
    plant: doc.plant,
    area: doc.area,
    equipment: doc.equipment,
    keywords: doc.keywords,
    model: doc.model,
  };

  const direct = map[key];
  if (direct) {
    return direct;
  }

  const record = doc as unknown as Record<string, string | null | undefined>;
  const camelKey = keyName.charAt(0).toLowerCase() + keyName.slice(1);
  return record[camelKey] ?? record[key] ?? record[keyName] ?? '';
}

function documentMatchesFilterLabels(
  doc: KmsHierarchyDocument,
  keyName: string,
  labels: string[],
): boolean {
  const docValue = getDocumentFieldValue(doc, keyName);
  if (!docValue) {
    return false;
  }

  const docParts = docValue
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);

  return labels.some((label) => {
    const filter = label.trim().toLowerCase();
    if (!filter) {
      return false;
    }

    return docParts.some((part) => part === filter);
  });
}

function documentMatchesTagsFilter(doc: KmsHierarchyDocument, keyName: string, tags: string[]): boolean {
  const docParts = chipValues(getDocumentFieldValue(doc, keyName)).map((part) => part.toLowerCase());

  if (!docParts.length) {
    return false;
  }

  return tags.some((tag) => {
    const filter = tag.trim().toLowerCase();
    if (!filter) {
      return false;
    }

    return docParts.some((part) => part === filter || part.includes(filter));
  });
}

function documentMatchesTextFilter(doc: KmsHierarchyDocument, keyName: string, text: string): boolean {
  const docValue = getDocumentFieldValue(doc, keyName);
  const query = text.trim().toLowerCase();
  if (!docValue || !query) {
    return false;
  }

  return docValue.split(',').some((part) => part.trim().toLowerCase().includes(query));
}

export function filterDocuments(
  documents: KmsHierarchyDocument[],
  tableSearch: string,
  filterFields: MetaFilterField[],
): KmsHierarchyDocument[] {
  let list = [...documents];

  const query = tableSearch.trim().toLowerCase();
  if (query) {
    list = list.filter((doc) =>
      [
        doc.documentNumber,
        doc.title,
        doc.documentType,
        doc.componentType,
        doc.manufacturer,
        doc.plant,
        doc.area,
        doc.version,
        doc.remarks,
        doc.keywords,
      ].some((value) => (value ?? '').toLowerCase().includes(query)),
    );
  }

  for (const field of filterFields) {
    if (!hasFilterValue(field)) {
      continue;
    }

    if (field.control === 'dropdown') {
      const label = optionLabel(field.options, field.value as number | null);
      list = list.filter((doc) => documentMatchesFilterLabels(doc, field.keyName, [label]));
      continue;
    }

    if (field.control === 'multiselect') {
      const values = Array.isArray(field.value) ? (field.value as number[]) : [];
      const labels = values.map((value) => optionLabel(field.options, value)).filter(Boolean);
      if (!labels.length) {
        continue;
      }

      list = list.filter((doc) => documentMatchesFilterLabels(doc, field.keyName, labels));
      continue;
    }

    if (field.control === 'tags') {
      const tags = filterTagValues(field);
      if (!tags.length) {
        continue;
      }

      list = list.filter((doc) => documentMatchesTagsFilter(doc, field.keyName, tags));
      continue;
    }

    const text = String(field.value ?? '').trim();
    if (text) {
      list = list.filter((doc) => documentMatchesTextFilter(doc, field.keyName, text));
    }
  }

  return list;
}

export function parseDocumentsResponse(
  response:
    | { result?: KmsHierarchyDocument[]; Result?: KmsHierarchyDocument[]; documentCount?: number; DocumentCount?: number }
    | KmsHierarchyDocument[]
    | null
    | undefined,
): { documents: KmsHierarchyDocument[]; documentCount: number } {
  if (!response) {
    return { documents: [], documentCount: 0 };
  }

  if (Array.isArray(response)) {
    return { documents: [...response], documentCount: response.length };
  }

  const raw = response as Record<string, unknown>;
  const list = raw.result ?? raw.Result ?? [];
  const documents = Array.isArray(list) ? ([...list] as KmsHierarchyDocument[]) : [];
  const countRaw = raw.documentCount ?? raw.DocumentCount ?? documents.length;
  const documentCount = typeof countRaw === 'number' ? countRaw : Number(countRaw) || documents.length;

  return { documents, documentCount };
}

export function buildDocumentCacheKey(doc: KmsHierarchyDocument): string {
  return [
    doc.documentId,
    doc.uploadedOn,
    doc.version,
    doc.checksum,
    doc.fileName,
    doc.originalFileName,
    doc.storedFileName,
    doc.fileSize,
    doc.fileServerpath,
  ]
    .map((part) => String(part ?? '').trim())
    .filter(Boolean)
    .join('|');
}

export function getDownloadFileName(contentDisposition: string | null, doc: KmsHierarchyDocument): string {
  if (doc.originalFileName) {
    return doc.originalFileName;
  }

  const headerName = getFileNameFromContentDisposition(contentDisposition);
  return headerName || doc.fileName || `document-${doc.documentId}`;
}

export function formatDocumentFileSize(value: number | string | null | undefined): string {
  if (value == null || value === '') {
    return '—';
  }

  if (typeof value === 'string' && Number.isNaN(Number(value))) {
    return value;
  }

  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes < 0) {
    return '—';
  }

  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function isImageFileName(doc: KmsHierarchyDocument): boolean {
  const name = (
    doc.originalFileName ||
    doc.storedFileName ||
    doc.fileName ||
    doc.fileExtension ||
    ''
  ).toLowerCase();

  return ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.svg', '.tif', '.tiff'].some(
    (extension) => name.endsWith(extension) || name === extension.slice(1),
  );
}

export function resolveFileExtension(doc: KmsHierarchyDocument | null | undefined): string {
  if (!doc) {
    return '';
  }

  const fromExt = String(doc.fileExtension ?? '')
    .trim()
    .replace(/^\./, '')
    .toLowerCase();
  if (fromExt) {
    return fromExt;
  }

  const name = (doc.originalFileName || doc.storedFileName || doc.fileName || '').toLowerCase();
  const match = name.match(/\.([a-z0-9]+)$/i);
  return match?.[1] ?? '';
}

export function previewFileIcon(doc: KmsHierarchyDocument | null | undefined): string {
  const ext = resolveFileExtension(doc);
  const map: Record<string, string> = {
    xls: 'pi pi-file-excel',
    xlsx: 'pi pi-file-excel',
    xlsm: 'pi pi-file-excel',
    csv: 'pi pi-file-excel',
    doc: 'pi pi-file-word',
    docx: 'pi pi-file-word',
    rtf: 'pi pi-file-word',
    ppt: 'pi pi-file',
    pptx: 'pi pi-file',
    pdf: 'pi pi-file-pdf',
    html: 'pi pi-code',
    htm: 'pi pi-code',
    zip: 'pi pi-box',
    rar: 'pi pi-box',
    '7z': 'pi pi-box',
    txt: 'pi pi-file',
    json: 'pi pi-code',
    xml: 'pi pi-code',
  };
  return map[ext] || 'pi pi-file';
}

export function previewFileLabel(doc: KmsHierarchyDocument | null | undefined): string {
  const ext = resolveFileExtension(doc).toUpperCase();
  return ext ? `${ext} file` : 'File';
}

export function classificationPath(doc: KmsHierarchyDocument | null | undefined): string {
  if (!doc) {
    return '';
  }

  return [doc.discipline, doc.subCategory, doc.componentType, doc.documentType]
    .map((part) => String(part ?? '').trim())
    .filter(Boolean)
    .join(' > ');
}

export function isInlinePreviewableDoc(doc: KmsHierarchyDocument): boolean {
  const name = (
    doc.originalFileName ||
    doc.storedFileName ||
    doc.fileName ||
    doc.fileExtension ||
    ''
  ).toLowerCase();
  const ext = resolveFileExtension(doc);

  if (isImageFileName(doc)) {
    return true;
  }

  return (
    ['.pdf', '.txt', '.json'].some((extension) => name.endsWith(extension)) ||
    ['pdf', 'txt', 'json'].includes(ext)
  );
}

export function normalizePreviewBlob(blob: Blob, fileName: string): Blob {
  const mimeType = (blob.type || '').toLowerCase().trim();
  if (mimeType && mimeType !== 'application/octet-stream' && mimeType !== 'binary/octet-stream') {
    return blob;
  }

  const lowerName = fileName.toLowerCase();
  const extensionMimeMap: Record<string, string> = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.bmp': 'image/bmp',
    '.svg': 'image/svg+xml',
    '.tif': 'image/tiff',
    '.tiff': 'image/tiff',
    '.pdf': 'application/pdf',
    '.txt': 'text/plain',
    '.html': 'text/html',
    '.htm': 'text/html',
    '.xml': 'application/xml',
    '.json': 'application/json',
  };

  const matched = Object.entries(extensionMimeMap).find(([extension]) => lowerName.endsWith(extension));
  return matched ? new Blob([blob], { type: matched[1] }) : blob;
}

export function isImageFile(blob: Blob, fileName: string): boolean {
  const mimeType = blob.type.toLowerCase();
  const lowerName = fileName.toLowerCase();
  return (
    mimeType.startsWith('image/') ||
    ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.svg', '.tif', '.tiff'].some((extension) =>
      lowerName.endsWith(extension),
    )
  );
}

export function isIframePreviewable(blob: Blob, fileName: string): boolean {
  const mimeType = blob.type.toLowerCase();
  const lowerName = fileName.toLowerCase();

  if (
    mimeType.includes('officedocument') ||
    mimeType.includes('msword') ||
    mimeType.includes('ms-excel') ||
    mimeType.includes('ms-powerpoint') ||
    mimeType.includes('spreadsheet') ||
    mimeType.includes('presentation')
  ) {
    return false;
  }

  return (
    mimeType === 'application/pdf' ||
    mimeType === 'text/plain' ||
    mimeType === 'application/json' ||
    ['.pdf', '.txt', '.json'].some((extension) => lowerName.endsWith(extension))
  );
}

export function isLikelyErrorBlob(blob: Blob): boolean {
  const type = (blob.type || '').toLowerCase();
  return type.includes('application/json') && blob.size < 4096;
}

export function compareUploadedOn(left: string | null, right: string | null, order: number): number {
  const leftTime = left ? new Date(left).getTime() : Number.NaN;
  const rightTime = right ? new Date(right).getTime() : Number.NaN;
  const leftValid = !Number.isNaN(leftTime);
  const rightValid = !Number.isNaN(rightTime);

  if (!leftValid && !rightValid) {
    return 0;
  }

  if (!leftValid) {
    return 1;
  }

  if (!rightValid) {
    return -1;
  }

  return (leftTime - rightTime) * order;
}

function findDocumentMetadata(
  doc: KmsHierarchyDocument,
  keyName: string,
  metadataKeyId: number,
): KmsDocumentMetadataValue | undefined {
  return (doc.metadata ?? []).find(
    (item) =>
      item.metadataKeyId === metadataKeyId ||
      normalizeKey(item.keyName) === normalizeKey(keyName),
  );
}

function resolveEditMetaValue(
  control: MetaControl,
  options: IdLabelOption[],
  metadata: KmsDocumentMetadataValue | undefined,
  doc: KmsHierarchyDocument,
  keyName: string,
): number | number[] | string | string[] | null {
  if (control === 'multiselect') {
    if (metadata?.values?.length) {
      const ids: number[] = [];
      for (const value of metadata.values) {
        const id = Number(value);
        if (Number.isFinite(id)) {
          ids.push(id);
        }
      }
      return ids;
    }

    const labels = metadata?.displayValues?.length
      ? metadata.displayValues
      : getDocumentFieldValue(doc, keyName)
          .split(',')
          .map((part) => part.trim())
          .filter(Boolean);

    return options
      .filter((option) => labels.some((label) => label.toLowerCase() === option.label.toLowerCase()))
      .map((option) => option.value);
  }

  if (control === 'dropdown') {
    if (metadata?.value != null && metadata.value !== '') {
      return Number(metadata.value);
    }

    const label = metadata?.displayValues?.[0] || getDocumentFieldValue(doc, keyName).trim();
    return options.find((option) => option.label.toLowerCase() === label.toLowerCase())?.value ?? null;
  }

  if (control === 'tags') {
    if (metadata?.displayValues?.length) {
      return metadata.displayValues.map((item) => String(item).trim()).filter(Boolean);
    }

    if (metadata?.values?.length) {
      return metadata.values.map((item) => String(item).trim()).filter(Boolean);
    }

    if (metadata?.value != null && String(metadata.value).trim() !== '') {
      return String(metadata.value)
        .split(/[,;]+/)
        .map((part) => part.trim())
        .filter(Boolean);
    }

    const fallback = getDocumentFieldValue(doc, keyName).trim();
    return fallback
      ? fallback
          .split(/[,;]+/)
          .map((part) => part.trim())
          .filter(Boolean)
      : [];
  }

  if (metadata?.value != null && metadata.value !== '') {
    return String(metadata.value);
  }

  if (metadata?.displayValues?.[0]) {
    return metadata.displayValues[0];
  }

  return getDocumentFieldValue(doc, keyName);
}

function toEditMetaField(
  item: KmsGeneralMasterItem,
  doc: KmsHierarchyDocument,
  generalMasters: KmsGeneralMaster[],
): EditMetaField {
  const keyName = (item.keyName || item.name || item.displayName || '').trim();
  const displayName = (item.displayName || item.keyName || item.name || '').trim();
  const controlType = (item.controlType || 'TEXT').trim().toUpperCase();
  const isMultiselect = !!item.isMultiselect;
  const isDropdown = controlType === 'DROPDOWN' || controlType === 'SELECT';
  const isTags = controlType === 'TAGS' || controlType === 'TAG';

  let control: MetaControl = 'text';
  if (isTags) {
    control = 'tags';
  } else if (isDropdown && isMultiselect) {
    control = 'multiselect';
  } else if (isDropdown) {
    control = 'dropdown';
  }

  const options = isDropdown ? resolveDropdownOptions(generalMasters, keyName, displayName) : [];
  const metadata = findDocumentMetadata(doc, keyName, item.id);

  return {
    id: item.id,
    keyName,
    displayName,
    controlType,
    control,
    required: item.isRequired === true,
    options,
    value: resolveEditMetaValue(control, options, metadata, doc, keyName),
    draft: '',
  };
}

export function buildEditMetaFields(doc: KmsHierarchyDocument, generalMasters: KmsGeneralMaster[]): EditMetaField[] {
  const metadataMaster = generalMasters.find(
    (master) =>
      master.tableKey === 'metadata_keys' ||
      master.masterName?.toLowerCase().includes('metadata'),
  );

  return (metadataMaster?.data ?? [])
    .filter((item) => item.isActive !== false && !!(item.keyName || item.displayName || item.name))
    .map((item) => toEditMetaField(item, doc, generalMasters));
}

export function hasEditMetaValue(field: EditMetaField): boolean {
  if (field.control === 'multiselect' || field.control === 'tags') {
    return Array.isArray(field.value) && field.value.length > 0;
  }

  if (field.control === 'dropdown') {
    return field.value != null && field.value !== '';
  }

  return String(field.value ?? '').trim().length > 0;
}

export function buildMetadataPayload(editMetaFields: EditMetaField[]) {
  return editMetaFields.map((field) => {
    if (field.control === 'multiselect') {
      const values = Array.isArray(field.value) ? (field.value as number[]) : [];
      return {
        metadataKeyId: field.id,
        keyName: field.keyName,
        controlType: field.controlType,
        isMultiselect: true,
        value: null,
        values,
        displayValues: values.map((v) => optionLabel(field.options, v)).filter(Boolean),
      };
    }

    if (field.control === 'dropdown') {
      const selectedId = field.value as number | null;
      return {
        metadataKeyId: field.id,
        keyName: field.keyName,
        controlType: field.controlType,
        isMultiselect: false,
        value: selectedId,
        values: selectedId != null ? [selectedId] : [],
        displayValues: selectedId != null ? [optionLabel(field.options, selectedId)] : [],
      };
    }

    if (field.control === 'tags') {
      const tags = filterTagValues(field);
      return {
        metadataKeyId: field.id,
        keyName: field.keyName,
        controlType: field.controlType,
        isMultiselect: true,
        value: tags.length ? tags.join(', ') : null,
        values: tags,
        displayValues: tags,
      };
    }

    const text = String(field.value ?? '').trim();
    return {
      metadataKeyId: field.id,
      keyName: field.keyName,
      controlType: field.controlType,
      isMultiselect: false,
      value: text || null,
      values: [],
      displayValues: text ? [text] : [],
    };
  });
}

export interface EditHierarchyState {
  editSelectedDisciplineId: number | null;
  editSelectedSubCategoryId: number | null;
  editSelectedComponentTypeId: number | null;
  editSelectedDocumentTypeId: number | null;
  editSubCategoryOptions: IdLabelOption[];
  editComponentTypeOptions: IdLabelOption[];
  editDocumentTypeOptions: IdLabelOption[];
}

export function resolveEditHierarchy(
  doc: KmsHierarchyDocument,
  editDisciplines: KmsHierarchyDiscipline[],
): EditHierarchyState {
  const disciplineName = (doc.discipline ?? '').trim().toLowerCase();
  const subCatName = (doc.subCategory ?? '').trim().toLowerCase();
  const compTypeName = (doc.componentType ?? '').trim().toLowerCase();
  const docTypeName = (doc.documentType ?? '').trim().toLowerCase();

  const discipline =
    editDisciplines.find((d) => d.name.trim().toLowerCase() === disciplineName) ?? null;
  const editSelectedDisciplineId = discipline?.id ?? null;
  const editSubCategoryOptions =
    discipline?.subCategories.map((s) => ({ label: s.name, value: s.id })) ?? [];

  const subCat =
    discipline?.subCategories.find((s) => s.name.trim().toLowerCase() === subCatName) ?? null;
  const editSelectedSubCategoryId = subCat?.id ?? null;
  const editComponentTypeOptions =
    subCat?.componentTypes.map((c) => ({ label: c.name, value: c.id })) ?? [];

  const compType =
    subCat?.componentTypes.find((c) => c.name.trim().toLowerCase() === compTypeName) ?? null;
  const editSelectedComponentTypeId = compType?.id ?? null;
  const editDocumentTypeOptions =
    compType?.documentTypes.map((dt) => ({ label: dt.name, value: dt.id })) ?? [];

  const docType =
    compType?.documentTypes.find((dt) => dt.name.trim().toLowerCase() === docTypeName) ?? null;
  const editSelectedDocumentTypeId = docType?.id ?? null;

  return {
    editSelectedDisciplineId,
    editSelectedSubCategoryId,
    editSelectedComponentTypeId,
    editSelectedDocumentTypeId,
    editSubCategoryOptions,
    editComponentTypeOptions,
    editDocumentTypeOptions,
  };
}

export function getExportMetadataKeys(
  filterFields: MetaFilterField[],
  documents: KmsHierarchyDocument[],
): string[] {
  const fromMasters = filterFields.map((field) => field.keyName).filter(Boolean);
  if (fromMasters.length) {
    return fromMasters;
  }

  const known = ['Manufacturer', 'Plant', 'Area', 'Equipment', 'Keywords'];
  return known.filter((key) => documents.some((doc) => !!getDocumentFieldValue(doc, key)));
}

export function mapDocumentImportRow(record: Record<string, unknown>): KmsImportDocumentRow | null {
  const read = (...keys: string[]): string => {
    for (const key of keys) {
      const value = record[key];
      if (value != null && String(value).trim()) {
        return String(value).trim();
      }
    }
    return '';
  };

  const title = read('Title', 'title');
  const discipline = read('Discipline', 'discipline');
  const subCategory = read('Sub Category', 'SubCategory', 'subCategory');
  const componentType = read('Component Type', 'ComponentType', 'componentType');
  const documentType = read('Document Type', 'DocumentType', 'documentType');

  if (!title || !discipline || !subCategory || !componentType || !documentType) {
    return null;
  }

  const coreHeaders = new Set(
    [
      'Title',
      'Discipline',
      'Sub Category',
      'SubCategory',
      'Component Type',
      'ComponentType',
      'Document Type',
      'DocumentType',
      'Version',
      'Description',
      'Remarks',
      'Original File Name',
      'OriginalFileName',
      'File Extension',
      'FileExtension',
      'File Size',
      'FileSize',
      'File Server Path',
      'FileServerpath',
      'Document ID',
      'DocumentId',
      'Uploaded On',
      'Stored File Name',
    ].map((item) => item.toLowerCase()),
  );

  const metadata: Record<string, string> = {};
  for (const [key, value] of Object.entries(record)) {
    if (!key || coreHeaders.has(key.toLowerCase())) continue;
    const text = value == null ? '' : String(value).trim();
    if (!text) continue;
    metadata[key.trim()] = text;
  }

  return {
    title,
    discipline,
    subCategory,
    componentType,
    documentType,
    version: read('Version', 'version') || undefined,
    description: read('Description', 'description') || undefined,
    remarks: read('Remarks', 'remarks') || undefined,
    originalFileName: read('Original File Name', 'OriginalFileName', 'originalFileName') || undefined,
    fileExtension: read('File Extension', 'FileExtension', 'fileExtension') || undefined,
    fileSize: read('File Size', 'FileSize', 'fileSize') || undefined,
    fileServerpath: read('File Server Path', 'FileServerpath', 'fileServerpath') || undefined,
    metadata,
  };
}

export function commitTagDraft<T extends MetaFilterField | EditMetaField>(field: T): T {
  const parts = String(field.draft ?? '')
    .split(/[,;]+/)
    .map((part) => part.trim())
    .filter(Boolean);

  if (!parts.length) {
    return { ...field, draft: '' };
  }

  const existing = filterTagValues(field);
  const merged = [...existing];

  for (const part of parts) {
    if (!merged.some((tag) => tag.toLowerCase() === part.toLowerCase())) {
      merged.push(part);
    }
  }

  return { ...field, value: merged, draft: '' };
}
