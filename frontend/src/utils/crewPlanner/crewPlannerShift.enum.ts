export const CrewShiftCode = {
  A: 'A',
  B: 'B',
  C: 'C',
  G: 'G',
  H: 'H',
  L: 'L',
  O: 'O',
} as const;

export type CrewShiftCode = (typeof CrewShiftCode)[keyof typeof CrewShiftCode];

/** API shiftName → UI display code */
export const SHIFT_NAME_TO_CODE: Record<string, CrewShiftCode> = {
  'Shift A': CrewShiftCode.A,
  'Shift B': CrewShiftCode.B,
  'Shift C': CrewShiftCode.C,
  General: CrewShiftCode.G,
};

/** UI code → API shiftName (work shifts only) */
export const CODE_TO_SHIFT_NAME: Partial<Record<CrewShiftCode, string>> = {
  [CrewShiftCode.A]: 'Shift A',
  [CrewShiftCode.B]: 'Shift B',
  [CrewShiftCode.C]: 'Shift C',
  [CrewShiftCode.G]: 'General',
};

/** Click order when editing a cell */
export const CREW_EDIT_CYCLE: CrewShiftCode[] = [
  CrewShiftCode.A,
  CrewShiftCode.B,
  CrewShiftCode.C,
  CrewShiftCode.O,
  CrewShiftCode.H,
  CrewShiftCode.L,
];

export const CREW_SHIFT_LEGEND = [
  { code: CrewShiftCode.A, label: 'Shift A' },
  { code: CrewShiftCode.B, label: 'Shift B' },
  { code: CrewShiftCode.C, label: 'Shift C' },
  { code: CrewShiftCode.G, label: 'General' },
  { code: CrewShiftCode.H, label: 'Holiday' },
  { code: CrewShiftCode.L, label: 'Leave' },
  { code: CrewShiftCode.O, label: 'Off Duty' },
];

export const CREW_SUMMARY_COLUMNS = [
  { key: 'P', codes: [CrewShiftCode.A, CrewShiftCode.B, CrewShiftCode.C, CrewShiftCode.G] },
  { key: 'H', codes: [CrewShiftCode.H] },
  { key: 'L', codes: [CrewShiftCode.L] },
  { key: 'O', codes: [CrewShiftCode.O] },
];
