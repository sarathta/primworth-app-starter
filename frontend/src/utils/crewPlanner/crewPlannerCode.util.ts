import type { ApiMasterNode } from '@/types/masterdata.types';

export interface CrewPlanCodeStyle {
  background: string;
  color: string;
  borderColor: string;
}

export interface CrewPlanCodeDefinition {
  code: string;
  label: string;
  kind: 'shift' | 'status';
  shiftName?: string | null;
  statusName?: string | null;
  shiftId?: number | null;
  statusId?: number | null;
  style: CrewPlanCodeStyle;
}

export interface CrewPlanSummaryColumn {
  key: string;
  codes: string[];
}

export interface CrewPlanCodeRegistry {
  definitions: CrewPlanCodeDefinition[];
  legend: CrewPlanCodeDefinition[];
  editCycle: string[];
  summaryColumns: CrewPlanSummaryColumn[];
  shiftNameToCode: Record<string, string>;
  codeToShiftName: Record<string, string>;
  byCode: Map<string, CrewPlanCodeDefinition>;
  byShiftId: Map<number, CrewPlanCodeDefinition>;
}

const CHIP_PALETTE: CrewPlanCodeStyle[] = [
  { background: '#dcfce7', color: '#166534', borderColor: '#86efac' },
  { background: '#dbeafe', color: '#1d4ed8', borderColor: '#93c5fd' },
  { background: '#ede9fe', color: '#6d28d9', borderColor: '#c4b5fd' },
  { background: '#ffedd5', color: '#c2410c', borderColor: '#fdba74' },
  { background: '#fef3c7', color: '#b45309', borderColor: '#fcd34d' },
  { background: '#ffe4e6', color: '#be123c', borderColor: '#fda4af' },
  { background: '#ccfbf1', color: '#0f766e', borderColor: '#5eead4' },
  { background: '#fce7f3', color: '#9d174d', borderColor: '#f9a8d4' },
  { background: '#e0e7ff', color: '#4338ca', borderColor: '#a5b4fc' },
];

const OFF_DUTY_CODE = 'O';
const PRESENT_STATUS_CODE = 'P';

const OFF_DUTY_CHIP_STYLE: CrewPlanCodeStyle = {
  background: '#ffffff',
  color: '#64748b',
  borderColor: '#cbd5e1',
};

const LEGACY_SHIFT_NAME_TO_CODE: Record<string, string> = {
  'Shift A': 'A',
  'Shift B': 'B',
  'Shift C': 'C',
  General: 'G',
};

function normalizeCode(value: string | null | undefined): string {
  return String(value ?? '').trim().toUpperCase();
}

function readMasterString(item: Record<string, unknown>, keys: string[]): string {
  const entries = Object.entries(item);

  for (const key of keys) {
    const match = entries.find(([itemKey]) => itemKey.toLowerCase() === key.toLowerCase());
    const value = match?.[1];
    if (value !== null && value !== undefined && String(value).trim() !== '') {
      return String(value).trim();
    }
  }

  return '';
}

function isCodeToken(value: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9_-]{0,9}$/.test(value);
}

function shiftNameToken(shiftName: string): string {
  const trimmed = shiftName.trim();
  if (!trimmed) {
    return '';
  }

  const shiftMatch = /^Shift\s+([A-Za-z0-9_-]+)$/i.exec(trimmed);
  if (shiftMatch?.[1]) {
    return normalizeCode(shiftMatch[1]);
  }

  if (trimmed.toLowerCase() === 'general') {
    return 'G';
  }

  if (isCodeToken(trimmed)) {
    return normalizeCode(trimmed);
  }

  return '';
}

function prefersLongerShiftToken(candidate: string, nameToken: string): boolean {
  return Boolean(
    nameToken
    && candidate.length === 1
    && nameToken.length > 1
    && nameToken.startsWith(candidate),
  );
}

function resolveItemStyle(index: number, code?: string): CrewPlanCodeStyle {
  if (normalizeCode(code) === OFF_DUTY_CODE) {
    return OFF_DUTY_CHIP_STYLE;
  }

  return CHIP_PALETTE[index % CHIP_PALETTE.length];
}

function deriveShiftCode(name: string, item: Record<string, unknown>): string {
  const explicit = normalizeCode(readMasterString(item, ['code', 'shift_code', 'shiftCode']));
  if (explicit) {
    return explicit;
  }

  const normalizedName = name.trim();
  if (LEGACY_SHIFT_NAME_TO_CODE[normalizedName]) {
    return LEGACY_SHIFT_NAME_TO_CODE[normalizedName];
  }

  const shiftMatch = /^Shift\s+([A-Za-z0-9_-]+)$/i.exec(normalizedName);
  if (shiftMatch?.[1]) {
    return normalizeCode(shiftMatch[1]);
  }

  if (normalizedName.toLowerCase() === 'general') {
    return 'G';
  }

  const compactName = normalizedName.replace(/[^A-Za-z0-9]/g, '');
  if (/\d/.test(compactName) && isCodeToken(compactName)) {
    return normalizeCode(compactName);
  }

  return normalizeCode(normalizedName.charAt(0));
}

function isMasterItemActive(item: Record<string, unknown>): boolean {
  if ('is_active' in item && item.is_active === false) {
    return false;
  }

  if ('isActive' in item && item.isActive === false) {
    return false;
  }

  if ('isdeleted' in item && item.isdeleted === true) {
    return false;
  }

  return true;
}

function mapShiftDefinitions(master: ApiMasterNode | undefined): CrewPlanCodeDefinition[] {
  if (!master?.children?.length) {
    return [];
  }

  return master.children
    .filter((child) => isMasterItemActive(child as Record<string, unknown>))
    .map((child, index) => {
      const item = child as Record<string, unknown>;
      const label = readMasterString(item, ['name', 'shift_name', 'label']) || `Shift ${index + 1}`;
      const code = deriveShiftCode(label, item);
      const shiftId = Number(readMasterString(item, ['id', 'shift_id', 'shiftId']));

      return {
        code,
        label,
        kind: 'shift' as const,
        shiftName: label,
        shiftId: Number.isFinite(shiftId) && shiftId > 0 ? shiftId : null,
        style: resolveItemStyle(index, code),
      };
    })
    .filter((definition) => definition.code);
}

function applyOffDutyStyle(definition: CrewPlanCodeDefinition): CrewPlanCodeDefinition {
  if (definition.code !== OFF_DUTY_CODE) {
    return definition;
  }

  return {
    ...definition,
    style: OFF_DUTY_CHIP_STYLE,
  };
}

function mapStatusDefinitions(master: ApiMasterNode | undefined): CrewPlanCodeDefinition[] {
  if (!master?.children?.length) {
    return [];
  }

  return master.children
    .filter((child) => isMasterItemActive(child as Record<string, unknown>))
    .map((child, index) => {
      const item = child as Record<string, unknown>;
      const code = normalizeCode(readMasterString(item, ['code', 'status_code', 'statusCode']));
      const label =
        readMasterString(item, ['name', 'status_name', 'label']) || code || `Status ${index + 1}`;
      const statusId = item.id;

      if (!code) {
        return null;
      }

      return {
        code,
        label,
        kind: 'status' as const,
        statusName: label,
        statusId: typeof statusId === 'number' ? statusId : null,
        style: resolveItemStyle(index + 4, code),
      };
    })
    .filter((definition) => definition !== null)
    .map(applyOffDutyStyle) as CrewPlanCodeDefinition[];
}

function ensureOffDutyStatus(statuses: CrewPlanCodeDefinition[]): CrewPlanCodeDefinition[] {
  if (statuses.some((status) => status.code === OFF_DUTY_CODE)) {
    return statuses;
  }

  return [
    ...statuses,
    {
      code: OFF_DUTY_CODE,
      label: 'Off Duty',
      kind: 'status',
      statusName: 'Off Duty',
      style: OFF_DUTY_CHIP_STYLE,
    },
  ];
}

function withUniqueShiftCodes(shifts: CrewPlanCodeDefinition[]): CrewPlanCodeDefinition[] {
  const used = new Set<string>();

  return shifts.map((shift) => {
    let code = shift.code;
    if (used.has(code)) {
      const fromName = normalizeCode((shift.shiftName ?? '').replace(/[^A-Za-z0-9]/g, ''));
      if (fromName && !used.has(fromName)) {
        code = fromName;
      }
    }

    used.add(code);
    return code === shift.code ? shift : { ...shift, code };
  });
}

function buildFallbackRegistry(): CrewPlanCodeRegistry {
  const shifts = [
    { code: 'A', label: 'Shift A', shiftName: 'Shift A' },
    { code: 'B', label: 'Shift B', shiftName: 'Shift B' },
    { code: 'C', label: 'Shift C', shiftName: 'Shift C' },
    { code: 'G', label: 'General', shiftName: 'General' },
  ].map((shift, index) => ({
    ...shift,
    kind: 'shift' as const,
    style: CHIP_PALETTE[index],
  }));

  const statuses = ensureOffDutyStatus([
    { code: 'H', label: 'Holiday', kind: 'status', statusName: 'Holiday', style: CHIP_PALETTE[4] },
    { code: 'L', label: 'Leave', kind: 'status', statusName: 'Leave', style: CHIP_PALETTE[5] },
  ]);

  return buildCrewPlanCodeRegistry(shifts, statuses);
}

export function buildCrewPlanCodeRegistry(
  shiftDefinitions: CrewPlanCodeDefinition[],
  statusDefinitions: CrewPlanCodeDefinition[],
): CrewPlanCodeRegistry {
  const statuses = ensureOffDutyStatus(statusDefinitions).map(applyOffDutyStyle);
  const shifts = withUniqueShiftCodes(shiftDefinitions);
  const legendStatuses = statuses.filter((status) => status.code !== PRESENT_STATUS_CODE);
  const definitions = [...shifts, ...statuses];
  const byCode = new Map<string, CrewPlanCodeDefinition>();
  const byShiftId = new Map<number, CrewPlanCodeDefinition>();

  for (const definition of definitions) {
    if (!byCode.has(definition.code)) {
      byCode.set(definition.code, definition);
    }
    if (definition.kind === 'shift' && definition.shiftId != null) {
      byShiftId.set(definition.shiftId, definition);
    }
  }

  const shiftNameToCode: Record<string, string> = {};
  const codeToShiftName: Record<string, string> = {};

  for (const shift of shifts) {
    if (shift.shiftName && !shiftNameToCode[shift.shiftName]) {
      shiftNameToCode[shift.shiftName] = shift.code;
    }
    if (!codeToShiftName[shift.code]) {
      codeToShiftName[shift.code] = shift.shiftName ?? shift.label;
    }
  }

  const editCycle = [
    ...shifts.map((shift) => shift.code),
    ...legendStatuses.map((status) => status.code),
  ];

  const summaryColumns: CrewPlanSummaryColumn[] = [
    {
      key: PRESENT_STATUS_CODE,
      codes: shifts.map((shift) => shift.code),
    },
    ...legendStatuses.map((status) => ({
      key: status.code,
      codes: [status.code],
    })),
  ];

  return {
    definitions,
    legend: [...shifts, ...legendStatuses],
    editCycle,
    summaryColumns,
    shiftNameToCode,
    codeToShiftName,
    byCode,
    byShiftId,
  };
}

export function buildCrewPlanCodeRegistryFromMasters(nodes: ApiMasterNode[]): CrewPlanCodeRegistry {
  const shiftMaster = nodes.find((node) => node.key === 'shift_master');
  const statusMaster = nodes.find((node) => node.key === 'plan_status_master');
  const shiftDefinitions = mapShiftDefinitions(shiftMaster);
  const statusDefinitions = mapStatusDefinitions(statusMaster);

  if (!shiftDefinitions.length && !statusDefinitions.length) {
    return buildFallbackRegistry();
  }

  return buildCrewPlanCodeRegistry(shiftDefinitions, statusDefinitions);
}

export function getDefaultCrewPlanCodeRegistry(): CrewPlanCodeRegistry {
  return buildFallbackRegistry();
}

export interface StatusCardTheme {
  ring: string;
  text: string;
  track: string;
}

function parseHexColor(color: string): [number, number, number] | null {
  const match = /^#([\da-f]{6})$/i.exec(color.trim());
  if (!match) {
    return null;
  }

  const value = Number.parseInt(match[1], 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function emphasizeStatusColor(color: string): string {
  const rgb = parseHexColor(color);
  if (!rgb) {
    return '#0f172a';
  }

  const [red, green, blue] = rgb.map((channel) => channel / 255) as [number, number, number];
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const lightness = (max + min) / 2;
  const delta = max - min;
  const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1));

  if (saturation < 0.22) {
    return '#0f172a';
  }

  const hue = (() => {
    if (delta === 0) {
      return 0;
    }
    if (max === red) {
      return ((green - blue) / delta) % 6;
    }
    if (max === green) {
      return (blue - red) / delta + 2;
    }
    return (red - green) / delta + 4;
  })();
  const hueDegrees = (hue * 60 + 360) % 360;
  const nextLightness = Math.min(lightness, 0.32);
  const chroma = (1 - Math.abs(2 * nextLightness - 1)) * Math.max(saturation, 0.62);
  const segment = chroma * (1 - Math.abs(((hueDegrees / 60) % 2) - 1));
  const match = nextLightness - chroma / 2;
  const hueIndex = Math.floor(hueDegrees / 60);
  const channels = [
    [chroma, segment, 0],
    [segment, chroma, 0],
    [0, chroma, segment],
    [0, segment, chroma],
    [segment, 0, chroma],
    [chroma, 0, segment],
  ][hueIndex] ?? [0, 0, 0];

  const [nextRed, nextGreen, nextBlue] = channels.map((channel) =>
    Math.round((channel + match) * 255),
  );
  return `#${[nextRed, nextGreen, nextBlue].map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

function mapChipStyleToStatusCardTheme(style: CrewPlanCodeStyle, code: string): StatusCardTheme {
  if (normalizeCode(code) === OFF_DUTY_CODE) {
    return { ring: '#94a3b8', text: '#0f172a', track: '#f8fafc' };
  }

  return {
    ring: style.borderColor,
    text: emphasizeStatusColor(style.color),
    track: style.background,
  };
}

export function resolvePlanDisplayCode(
  plan: {
    shiftId?: number | null;
    shiftName?: string | null;
    code?: string | null;
    statusCode?: string | null;
  },
  registry: CrewPlanCodeRegistry,
): string {
  const status = normalizeCode(plan.statusCode);
  if (status && status !== PRESENT_STATUS_CODE) {
    return status;
  }

  const shiftName = String(plan.shiftName ?? '').trim();
  const nameToken = shiftNameToken(shiftName);
  const namedShift = nameToken ? registry.byCode.get(nameToken) : undefined;

  const chooseShiftCode = (candidate: string): string => {
    if (namedShift?.kind === 'shift' && prefersLongerShiftToken(candidate, nameToken)) {
      return namedShift.code;
    }

    if (prefersLongerShiftToken(candidate, nameToken)) {
      return nameToken;
    }

    return candidate;
  };

  const shiftId = Number(plan.shiftId);
  if (Number.isFinite(shiftId) && shiftId > 0) {
    const byId = registry.byShiftId.get(shiftId);
    if (byId) {
      return chooseShiftCode(byId.code);
    }
  }

  const mappedFromName = shiftName ? registry.shiftNameToCode[shiftName] : undefined;
  if (mappedFromName) {
    return chooseShiftCode(mappedFromName);
  }

  if (namedShift?.kind === 'shift') {
    return namedShift.code;
  }

  const planCode = normalizeCode(plan.code);
  const planDefinition = planCode ? registry.byCode.get(planCode) : undefined;
  if (planDefinition?.kind === 'shift') {
    return chooseShiftCode(planDefinition.code);
  }

  if (nameToken) {
    return nameToken;
  }

  if (planDefinition) {
    return planDefinition.code;
  }

  if (planCode && isCodeToken(planCode)) {
    return planCode;
  }

  return OFF_DUTY_CODE;
}

export function matchCrewPlanCodes(
  query: string,
  items: CrewPlanCodeDefinition[],
): CrewPlanCodeDefinition[] {
  const normalizedQuery = query.trim().toUpperCase();
  if (!normalizedQuery) {
    return [];
  }

  const rankMatch = (item: CrewPlanCodeDefinition): number => {
    const code = item.code.toUpperCase();
    const label = item.label.toUpperCase();

    if (code === normalizedQuery) {
      return 0;
    }
    if (code.startsWith(normalizedQuery)) {
      return 1;
    }
    if (label.startsWith(normalizedQuery)) {
      return 2;
    }
    if (code.includes(normalizedQuery)) {
      return 3;
    }
    if (label.includes(normalizedQuery)) {
      return 4;
    }
    return -1;
  };

  return items
    .map((item) => ({ item, rank: rankMatch(item) }))
    .filter((entry) => entry.rank >= 0)
    .sort(
      (left, right) =>
        left.rank - right.rank
        || left.item.code.localeCompare(right.item.code)
        || left.item.label.localeCompare(right.item.label),
    )
    .map((entry) => entry.item);
}

export function resolveStatusCardTheme(
  code: string,
  index: number,
  registry: CrewPlanCodeRegistry,
): StatusCardTheme {
  const normalized = normalizeCode(code);
  const definition = registry.byCode.get(normalized);

  if (definition) {
    return mapChipStyleToStatusCardTheme(definition.style, normalized);
  }

  return mapChipStyleToStatusCardTheme(CHIP_PALETTE[index % CHIP_PALETTE.length], normalized);
}
