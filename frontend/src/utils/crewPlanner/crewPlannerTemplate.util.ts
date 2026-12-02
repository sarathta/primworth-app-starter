import * as XLSX from 'xlsx-js-style';
import type { CrewPlanDayColumn, CrewPlanRow, RosterWeekGroup } from '@/types/crewPlanner.types';
import {
  type CrewPlanSummaryColumn,
  getDefaultCrewPlanCodeRegistry,
} from '@/utils/crewPlanner/crewPlannerCode.util';

const boldNoteStyle = {
  font: { bold: true },
  alignment: { wrapText: true, vertical: 'center', horizontal: 'left' },
};

const boldHeaderStyle = {
  font: { bold: true },
  alignment: { wrapText: true, vertical: 'center', horizontal: 'center' },
};

export function formatCrewPlanDayHeader(day: CrewPlanDayColumn, weekLabel?: string): string {
  const dayNumber = String(day.day).padStart(2, '0');
  if (weekLabel) {
    return `${weekLabel}\n${day.dayName}\n${dayNumber}`;
  }

  return `${day.dayName}\n${dayNumber}`;
}

export function buildRosterWeekGroups(days: CrewPlanDayColumn[]): RosterWeekGroup[] {
  if (!days.length) {
    return [];
  }

  const sortedDays = [...days].sort((a, b) => a.date.localeCompare(b.date));
  const groups: RosterWeekGroup[] = [];
  let startIndex = 0;

  for (const day of sortedDays) {
    const weekNo = day.weekNo;
    const lastGroup = groups[groups.length - 1];

    if (!lastGroup || lastGroup.weekNo !== weekNo) {
      groups.push({
        label: `Week ${weekNo}`,
        weekNo,
        startIndex,
        days: [day],
        isCurrentWeek: !!day.isCurrentWeek,
      });
    } else {
      lastGroup.days.push(day);
      if (day.isCurrentWeek) {
        lastGroup.isCurrentWeek = true;
      }
    }

    startIndex += 1;
  }

  return groups;
}

export function buildCrewPlanDayHeaders(days: CrewPlanDayColumn[]): string[] {
  return buildRosterWeekGroups(days).flatMap((week) =>
    week.days.map((day, index) => formatCrewPlanDayHeader(day, index === 0 ? week.label : undefined)),
  );
}

export function buildCrewPlanTemplateHeaders(days: CrewPlanDayColumn[]): string[] {
  return ['Employee ID', 'Employee Name', ...buildCrewPlanDayHeaders(days)];
}

function applyWorksheetStyles(worksheet: XLSX.WorkSheet, headerCount: number, headerRow = 1): void {
  const noteCell = worksheet.A1;
  if (noteCell && headerRow > 0) {
    noteCell.s = boldNoteStyle;
  }

  for (let column = 0; column < headerCount; column++) {
    const cellRef = XLSX.utils.encode_cell({ r: headerRow, c: column });
    const cell = worksheet[cellRef];
    if (cell) {
      cell.s = {
        ...boldHeaderStyle,
        alignment: {
          ...boldHeaderStyle.alignment,
          horizontal: column < 2 ? 'left' : 'center',
        },
      };
    }
  }
}

export function formatTemplateMonthYear(year: number, month: number): string {
  return new Date(year, month - 1, 1).toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

export function buildCrewPlanUploadNote(year: number, month: number, allowedCodes: string[]): string {
  const monthYear = formatTemplateMonthYear(year, month);
  const codes = [
    ...new Set(
      allowedCodes
        .map((code) => String(code ?? '').trim().toUpperCase())
        .filter(Boolean),
    ),
  ].join(', ');

  const codeText = codes || 'No codes configured';

  return [
    `Use only Shift/Status codes allowed: ${codeText}.`,
    `This template is valid only for ${monthYear}. Upload crew plan data for this month and year only.`,
  ].join(' ');
}

export function downloadCrewPlanUploadTemplate(
  days: CrewPlanDayColumn[],
  year: number,
  month: number,
  allowedCodes: string[] = getDefaultCrewPlanCodeRegistry().legend.map((item) => item.code),
): void {
  const headers = buildCrewPlanTemplateHeaders(days);
  const uploadNote = buildCrewPlanUploadNote(year, month, allowedCodes);
  const worksheet = XLSX.utils.aoa_to_sheet([[uploadNote], headers]);

  worksheet['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: headers.length - 1 } }];
  worksheet['!cols'] = [{ wch: 14 }, { wch: 20 }, ...days.map(() => ({ wch: 8 }))];
  worksheet['!rows'] = [{ hpt: 52 }, { hpt: 42 }];

  applyWorksheetStyles(worksheet, headers.length);

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Crew Plan');

  const monthLabel = String(month).padStart(2, '0');
  XLSX.writeFile(workbook, `CrewPlan_Template_${year}_${monthLabel}.xlsx`);
}

function countSummary(assignments: string[], codes: readonly string[]): number {
  const allowed = codes.map((code) => code.toUpperCase());
  return assignments.filter((value) => allowed.includes(String(value ?? '').trim().toUpperCase())).length;
}

export function exportCrewPlanToExcel(
  rows: CrewPlanRow[],
  days: CrewPlanDayColumn[],
  year: number,
  month: number,
  summaryColumns: CrewPlanSummaryColumn[] = getDefaultCrewPlanCodeRegistry().summaryColumns,
): void {
  const headers = [...buildCrewPlanTemplateHeaders(days), ...summaryColumns.map((column) => column.key)];

  const dataRows = rows.map((row) => [
    row.employeeId,
    row.name,
    ...row.assignments.map((code) => String(code ?? '').trim().toUpperCase()),
    ...summaryColumns.map((column) => countSummary(row.assignments, column.codes)),
  ]);

  const worksheet = XLSX.utils.aoa_to_sheet([headers, ...dataRows]);
  worksheet['!cols'] = [
    { wch: 14 },
    { wch: 20 },
    ...days.map(() => ({ wch: 8 })),
    ...summaryColumns.map(() => ({ wch: 6 })),
  ];
  worksheet['!rows'] = [{ hpt: 42 }];

  applyWorksheetStyles(worksheet, headers.length, 0);

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Crew Plan');

  const monthLabel = String(month).padStart(2, '0');
  XLSX.writeFile(workbook, `CrewPlan_Export_${year}_${monthLabel}.xlsx`);
}
