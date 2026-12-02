import type { EquipmentDefinition, EquipmentTreeListItem, EquipmentTreeListResponse } from '@/types/ma.types';

function canonicalNodeId(id: string): string {
  return id.trim();
}

const rawDefinitions = new Map<string, string>();
const parsedDefinitions = new Map<string, EquipmentDefinition>();

export function cacheEquipmentDefinition(equipmentId: string, definition: EquipmentDefinition | null | undefined) {
  const id = canonicalNodeId(equipmentId);
  if (!id || !definition?.nodes?.length) {
    return;
  }
  parsedDefinitions.set(id, definition);
  rawDefinitions.delete(id);
}

export function readEquipmentDefinition(equipmentId: string): EquipmentDefinition | null {
  const id = canonicalNodeId(equipmentId);
  const parsed = parsedDefinitions.get(id);
  if (parsed) {
    return parsed;
  }

  const raw = rawDefinitions.get(id);
  if (!raw) {
    return null;
  }

  try {
    const definition = JSON.parse(raw) as EquipmentDefinition;
    parsedDefinitions.set(id, definition);
    rawDefinitions.delete(id);
    return definition;
  } catch {
    rawDefinitions.delete(id);
    return null;
  }
}

export function clearEquipmentDefinitions() {
  rawDefinitions.clear();
  parsedDefinitions.clear();
}

function skipWhitespace(text: string, index: number): number {
  while (index < text.length) {
    const code = text.charCodeAt(index);
    if (code !== 32 && code !== 9 && code !== 10 && code !== 13) {
      break;
    }
    index += 1;
  }
  return index;
}

function skipJsonString(text: string, index: number): number {
  index += 1;
  while (index < text.length) {
    const code = text.charCodeAt(index);
    if (code === 92) {
      index += 2;
      continue;
    }
    if (code === 34) {
      return index + 1;
    }
    index += 1;
  }
  return index;
}

function skipJsonValue(text: string, index: number): number {
  index = skipWhitespace(text, index);
  const code = text.charCodeAt(index);
  if (code === 34) {
    return skipJsonString(text, index);
  }
  if (code === 123 || code === 91) {
    const open = code;
    const close = code === 123 ? 125 : 93;
    let depth = 1;
    index += 1;
    while (index < text.length && depth > 0) {
      const current = text.charCodeAt(index);
      if (current === 34) {
        index = skipJsonString(text, index);
        continue;
      }
      if (current === open) {
        depth += 1;
      } else if (current === close) {
        depth -= 1;
      }
      index += 1;
    }
    return index;
  }

  while (index < text.length) {
    const current = text.charCodeAt(index);
    if (current === 44 || current === 125 || current === 93 || current === 32 || current === 9 || current === 10 || current === 13) {
      break;
    }
    index += 1;
  }
  return index;
}

function parseJsonString(text: string, index: number): { value: string; end: number } {
  const end = skipJsonString(text, index);
  return { value: JSON.parse(text.slice(index, end)) as string, end };
}

function parseListItem(text: string, start: number): { item: EquipmentTreeListItem; end: number } {
  let index = skipWhitespace(text, start) + 1;
  let equipmentId = '';
  let equipmentName = '';
  let revision = 0;
  let updatedAt = '';
  let nodeCount = 0;

  while (index < text.length) {
    index = skipWhitespace(text, index);
    if (text.charCodeAt(index) === 125) {
      index += 1;
      break;
    }
    if (text.charCodeAt(index) === 44) {
      index += 1;
      continue;
    }
    if (text.charCodeAt(index) !== 34) {
      index = skipJsonValue(text, index);
      continue;
    }

    const key = parseJsonString(text, index);
    index = skipWhitespace(text, key.end);
    if (text.charCodeAt(index) === 58) {
      index += 1;
    }
    index = skipWhitespace(text, index);

    if (key.value === 'definition') {
      index = skipJsonValue(text, index);
      continue;
    }

    if (key.value === 'equipmentId' && text.charCodeAt(index) === 34) {
      const value = parseJsonString(text, index);
      equipmentId = canonicalNodeId(value.value);
      index = value.end;
      continue;
    }
    if (key.value === 'equipmentName' && text.charCodeAt(index) === 34) {
      const value = parseJsonString(text, index);
      equipmentName = value.value;
      index = value.end;
      continue;
    }
    if (key.value === 'updatedAt' && text.charCodeAt(index) === 34) {
      const value = parseJsonString(text, index);
      updatedAt = value.value;
      index = value.end;
      continue;
    }

    const valueStart = index;
    index = skipJsonValue(text, index);
    if (key.value === 'revision') {
      revision = Number(text.slice(valueStart, index)) || 0;
    } else if (key.value === 'nodeCount') {
      nodeCount = Number(text.slice(valueStart, index)) || 0;
    }
  }

  return {
    item: {
      equipmentId,
      equipmentName: equipmentName || equipmentId,
      revision,
      updatedAt,
      nodeCount,
    },
    end: index,
  };
}

function parseItemsArray(text: string, start: number): { items: EquipmentTreeListItem[]; end: number } {
  const items: EquipmentTreeListItem[] = [];
  let index = skipWhitespace(text, start) + 1;
  while (index < text.length) {
    index = skipWhitespace(text, index);
    if (text.charCodeAt(index) === 93) {
      index += 1;
      break;
    }
    if (text.charCodeAt(index) === 44) {
      index += 1;
      continue;
    }
    if (text.charCodeAt(index) === 123) {
      const parsed = parseListItem(text, index);
      if (parsed.item.equipmentId) {
        items.push(parsed.item);
      }
      index = parsed.end;
      continue;
    }
    index = skipJsonValue(text, index);
  }
  return { items, end: index };
}

function stripParsedList(parsed: EquipmentTreeListResponse): EquipmentTreeListResponse {
  const items = (parsed.items ?? []).map((item) => ({
    equipmentId: canonicalNodeId(item.equipmentId),
    equipmentName: item.equipmentName,
    revision: item.revision,
    updatedAt: item.updatedAt,
    nodeCount: item.nodeCount || item.definition?.nodes?.length || 0,
  }));
  return { items, sequences: parsed.sequences ?? {} };
}

export function parseEquipmentListResponse(text: string): EquipmentTreeListResponse {
  clearEquipmentDefinitions();
  const trimmed = text.trim();
  if (!trimmed) {
    return { items: [], sequences: {} };
  }

  try {
    let index = skipWhitespace(trimmed, 0);
    if (trimmed.charCodeAt(index) !== 123) {
      return stripParsedList(JSON.parse(trimmed) as EquipmentTreeListResponse);
    }

    const items: EquipmentTreeListItem[] = [];
    let sequences: Record<string, number> = {};
    index += 1;
    while (index < trimmed.length) {
      index = skipWhitespace(trimmed, index);
      if (trimmed.charCodeAt(index) === 125) {
        break;
      }
      if (trimmed.charCodeAt(index) === 44) {
        index += 1;
        continue;
      }
      if (trimmed.charCodeAt(index) !== 34) {
        index = skipJsonValue(trimmed, index);
        continue;
      }

      const key = parseJsonString(trimmed, index);
      index = skipWhitespace(trimmed, key.end);
      if (trimmed.charCodeAt(index) === 58) {
        index += 1;
      }
      index = skipWhitespace(trimmed, index);

      if (key.value === 'items' && trimmed.charCodeAt(index) === 91) {
        const parsed = parseItemsArray(trimmed, index);
        items.push(...parsed.items);
        index = parsed.end;
        continue;
      }

      if (key.value === 'sequences' && trimmed.charCodeAt(index) === 123) {
        const end = skipJsonValue(trimmed, index);
        sequences = JSON.parse(trimmed.slice(index, end)) as Record<string, number>;
        index = end;
        continue;
      }

      index = skipJsonValue(trimmed, index);
    }

    if (items.length) {
      return { items, sequences };
    }
  } catch {
    clearEquipmentDefinitions();
  }

  return stripParsedList(JSON.parse(trimmed) as EquipmentTreeListResponse);
}
