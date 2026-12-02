import * as XLSX from 'xlsx-js-style';
import type { DashboardEmployeeDetailRow } from '@/types/crewPlanner.types';

const headerStyle = {
  font: { bold: true },
  alignment: { wrapText: true, vertical: 'center', horizontal: 'center' },
};

const DETAIL_COLUMNS: { key: keyof DashboardEmployeeDetailRow; header: string }[] = [
  { key: 'employeeId', header: 'Employee ID' },
  { key: 'employeeName', header: 'Employee Name' },
  { key: 'department', header: 'Department' },
  { key: 'area', header: 'Area' },
  { key: 'designation', header: 'Designation' },
  { key: 'mobileNo', header: 'Mobile Number' },
  { key: 'planDate', header: 'Plan Date' },
  { key: 'statusCode', header: 'Status Code' },
  { key: 'statusName', header: 'Status' },
  { key: 'shiftName', header: 'Shift' },
];

function formatCellValue(value: unknown): string {
  if (value === null || value === undefined || value === '') {
    return '';
  }

  return String(value);
}

export function exportDashboardEmployeeDetails(
  rows: DashboardEmployeeDetailRow[],
  title: string,
  fromDate: string,
  toDate: string,
): void {
  const headers = DETAIL_COLUMNS.map((column) => column.header);
  const dataRows = rows.map((row) =>
    DETAIL_COLUMNS.map((column) => formatCellValue(row[column.key])),
  );

  const worksheet = XLSX.utils.aoa_to_sheet([headers, ...dataRows]);
  worksheet['!cols'] = DETAIL_COLUMNS.map((column) => ({
    wch: column.key === 'employeeName' ? 22 : 14,
  }));

  for (let column = 0; column < headers.length; column++) {
    const cellRef = XLSX.utils.encode_cell({ r: 0, c: column });
    const cell = worksheet[cellRef];
    if (cell) {
      cell.s = headerStyle;
    }
  }

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Employee Details');

  const safeTitle = title.replace(/[^\w-]+/g, '_');
  const rangeLabel = `${fromDate}_${toDate}`.replace(/[^\w-]+/g, '_');
  XLSX.writeFile(workbook, `Dashboard_${safeTitle}_${rangeLabel}.xlsx`);
}
