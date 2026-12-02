import * as XLSX from 'xlsx';
import type {
  MmsApiResponse,
  MmsFacility,
  MmsGlobalMaster,
  MmsProjectHierarchy,
} from '@/types/mms.types';
import { getApiMessage } from '@/utils/kms/kmsHelpers';

const GENERAL_FILES: Record<string, { sheet: string; file: string; token: string }> = {
  global_master_disciplines: { sheet: 'Master', file: 'MMS_Discipline', token: 'MMS-GENERAL-global_master_disciplines-V1' },
  mms_master_checklist: { sheet: 'Checklist', file: 'MMS_Checklist', token: 'MMS-GENERAL-mms_master_checklist-V1' },
  global_master_frequency: { sheet: 'Master', file: 'MMS_Frequency', token: 'MMS-GENERAL-global_master_frequency-V1' },
  global_master_severity: { sheet: 'Master', file: 'MMS_Severity', token: 'MMS-GENERAL-global_master_severity-V1' },
  global_master_status: { sheet: 'Master', file: 'MMS_Status', token: 'MMS-GENERAL-global_master_status-V1' },
};

function stamp(workbook: XLSX.WorkBook, token: string) {
  const book = workbook as XLSX.WorkBook & { Custprops?: Record<string, string> };
  book.Custprops = { ...(book.Custprops ?? {}), MMS: token };
}

function sheet(rows: unknown[][], widths: number[]) {
  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  worksheet['!cols'] = widths.map((width) => ({ wch: width }));
  return worksheet;
}

function download(workbook: XLSX.WorkBook, fileName: string) {
  XLSX.writeFile(workbook, fileName);
}

function dated(name: string) {
  return `${name}_${new Date().toISOString().slice(0, 10)}.xlsx`;
}

function text(value?: string | null) {
  return value?.trim() ?? '';
}

function yesNo(value?: boolean | null) {
  return value ? 'Yes' : 'No';
}

export function downloadMmsHierarchyTemplate() {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet([
    ['Facility Type', 'Description'],
    ['Sample Mill', 'Sample cement mill used to show the type chain'],
  ], [28, 64]), 'Facility Types');
  XLSX.utils.book_append_sheet(workbook, sheet([
    ['Facility Type', 'Equipment Type', 'Description'],
    ['Sample Mill', '18 MW Main Drive', 'Main mill drive motor and gearbox'],
    ['Sample Mill', '40 Ton EOT Crane', 'Overhead crane serving the mill bay'],
  ], [24, 28, 48]), 'Equipment Types');
  XLSX.utils.book_append_sheet(workbook, sheet([
    ['Facility Type', 'Equipment Type', 'Discipline', 'Subsystem', 'Description'],
    ['Sample Mill', '18 MW Main Drive', 'Electrical', 'Motor', '18 MW drive motor'],
    ['Sample Mill', '18 MW Main Drive', 'Mechanical', 'Gearbox', 'Main drive gearbox'],
    ['Sample Mill', '18 MW Main Drive', 'Mechanical', 'Lubrication', 'Gearbox lubrication system'],
    ['Sample Mill', '40 Ton EOT Crane', 'Mechanical', 'Hoist', 'Main hoist'],
    ['Sample Mill', '40 Ton EOT Crane', 'Mechanical', 'Long Travel', 'Long travel motion'],
    ['Sample Mill', '40 Ton EOT Crane', 'Mechanical', 'Cross Travel', 'Cross travel motion'],
  ], [22, 24, 16, 18, 36]), 'Subsystems');
  XLSX.utils.book_append_sheet(workbook, sheet([
    ['Facility Type', 'Equipment Type', 'Subsystem', 'Checklist', 'Sequence', 'Mandatory'],
    ['Sample Mill', '18 MW Main Drive', 'Motor', 'Winding temperature', 1, 'Yes'],
    ['Sample Mill', '40 Ton EOT Crane', 'Hoist', 'Wire rope condition', 1, 'Yes'],
  ], [22, 24, 18, 28, 12, 14]), 'Checklist Mapping');
  XLSX.utils.book_append_sheet(workbook, sheet([
    ['How to fill this file'],
    ['One workbook covers the whole type chain. Fill the sheets from top to bottom.'],
    ['1. Facility Types — the kind of plant area, for example Sample Mill.'],
    ['2. Equipment Types — the kind of machine, and which facility type it belongs to.'],
    ['3. Subsystems — the parts of that machine. Discipline must already exist in the Discipline master.'],
    ['4. Checklist Mapping — which checklist belongs to which subsystem. The checklist must already exist.'],
    ['Use the names exactly as they appear on the earlier sheet. Uploading this file again skips names that already exist.'],
    ['Example chain: Sample Mill → 18 MW Main Drive (Motor, Gearbox, Lubrication) and 40 Ton EOT Crane (Hoist, Long Travel, Cross Travel).'],
  ], [110]), 'Read Me');
  stamp(workbook, 'MMS-HIERARCHY-TYPES-V1');
  download(workbook, 'MMS_Hierarchy_Types_Template.xlsx');
}

export function downloadMmsHierarchyExport(facilities: MmsFacility[]) {
  const workbook = XLSX.utils.book_new();
  const facilityRows: unknown[][] = [['Facility Type', 'Description']];
  const equipmentRows: unknown[][] = [['Facility Type', 'Equipment Type', 'Description']];
  const subsystemRows: unknown[][] = [['Facility Type', 'Equipment Type', 'Discipline', 'Subsystem', 'Description']];
  const mappingRows: unknown[][] = [['Facility Type', 'Equipment Type', 'Subsystem', 'Checklist', 'Sequence', 'Mandatory']];

  facilities.forEach((facility) => {
    facilityRows.push([facility.name, text(facility.description)]);
    facility.equipments.forEach((equipment) => {
      equipmentRows.push([facility.name, equipment.name, text(equipment.description)]);
      equipment.subsystems.forEach((subsystem) => {
        subsystemRows.push([
          facility.name,
          equipment.name,
          text(subsystem.disciplineName),
          subsystem.name,
          text(subsystem.description),
        ]);
        subsystem.checklists.forEach((checklist) => {
          mappingRows.push([
            facility.name,
            equipment.name,
            subsystem.name,
            checklist.name,
            checklist.sequenceNo,
            yesNo(checklist.isMandatory),
          ]);
        });
      });
    });
  });

  XLSX.utils.book_append_sheet(workbook, sheet(facilityRows, [28, 64]), 'Facility Types');
  XLSX.utils.book_append_sheet(workbook, sheet(equipmentRows, [24, 28, 48]), 'Equipment Types');
  XLSX.utils.book_append_sheet(workbook, sheet(subsystemRows, [22, 24, 16, 18, 36]), 'Subsystems');
  XLSX.utils.book_append_sheet(workbook, sheet(mappingRows, [22, 24, 18, 28, 12, 14]), 'Checklist Mapping');
  stamp(workbook, 'MMS-HIERARCHY-TYPES-V1');
  download(workbook, dated('MMS_Hierarchy_Types'));
}

export function downloadMmsGeneralTemplate(tableKey: string) {
  const file = GENERAL_FILES[tableKey];
  if (!file) return;
  const workbook = XLSX.utils.book_new();
  if (tableKey === 'mms_master_checklist') {
    XLSX.utils.book_append_sheet(workbook, sheet([
      ['Name', 'Description', 'What To Check', 'How To Check', 'Input Required', 'Input Type', 'Mandatory'],
      ['Winding temperature', 'Motor winding temperature check', 'Measure winding temperature', 'Use an IR thermometer on the winding housing', 'Yes', '°C', 'Yes'],
      ['Wire rope condition', 'Hoist wire rope inspection', 'Inspect the rope for broken strands', 'Visual inspection along the rope', 'No', '', 'Yes'],
    ], [26, 36, 36, 48, 16, 14, 14]), file.sheet);
  } else if (tableKey === 'global_master_disciplines') {
    XLSX.utils.book_append_sheet(workbook, sheet([
      ['Name', 'Description'],
      ['Electrical', 'Electrical systems'],
      ['Mechanical', 'Mechanical systems'],
    ], [24, 40]), file.sheet);
  } else if (tableKey === 'global_master_frequency') {
    XLSX.utils.book_append_sheet(workbook, sheet([
      ['Name', 'Description'],
      ['Monthly', 'Once every month'],
    ], [24, 40]), file.sheet);
  } else if (tableKey === 'global_master_severity') {
    XLSX.utils.book_append_sheet(workbook, sheet([
      ['Name', 'Description'],
      ['High', 'High impact'],
    ], [24, 40]), file.sheet);
  } else {
    XLSX.utils.book_append_sheet(workbook, sheet([
      ['Name', 'Description'],
      ['Open', 'Open work status'],
    ], [24, 40]), file.sheet);
  }
  stamp(workbook, file.token);
  download(workbook, `${file.file}_Template.xlsx`);
}

export function downloadMmsGeneralExport(master: MmsGlobalMaster) {
  const file = GENERAL_FILES[master.tableKey];
  if (!file) return;
  const workbook = XLSX.utils.book_new();
  const rows = master.tableKey === 'mms_master_checklist'
    ? [
        ['Name', 'Description', 'What To Check', 'How To Check', 'Input Required', 'Input Type', 'Mandatory'],
        ...master.data.map((item) => [
          item.name,
          text(item.description),
          text(item.whatToCheck),
          text(item.howToCheck),
          yesNo(item.inputRequired),
          text(item.inputType),
          yesNo(item.isMandatory),
        ]),
      ]
    : [
        ['Name', 'Description'],
        ...master.data.map((item) => [item.name, text(item.description)]),
      ];
  XLSX.utils.book_append_sheet(workbook, sheet(rows, [26, 36, 36, 48, 16, 14, 14]), file.sheet);
  stamp(workbook, file.token);
  download(workbook, dated(file.file));
}

export function downloadMmsConfigurationTemplate() {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet([
    ['Project', 'Description'],
    ['Sample Plant', 'Sample plant used to show facility and equipment instances'],
  ], [24, 64]), 'Projects');
  XLSX.utils.book_append_sheet(workbook, sheet([
    ['Project', 'Facility Type', 'Facility Instance', 'Description'],
    ['Sample Plant', 'Sample Mill', 'Mill Line 1', 'Mill line that contains the 18 MW drive and the 40 ton crane'],
  ], [22, 22, 24, 64]), 'Facility Instances');
  XLSX.utils.book_append_sheet(workbook, sheet([
    ['Project', 'Facility Instance', 'Equipment Type', 'Equipment Instance', 'Model', 'Manufacturer', 'Description'],
    ['Sample Plant', 'Mill Line 1', '18 MW Main Drive', 'Mill Line 1 - 18 MW Main Drive', 'MD-18', 'Sample Motors', 'Installed main drive'],
    ['Sample Plant', 'Mill Line 1', '40 Ton EOT Crane', 'Mill Line 1 - 40 Ton EOT Crane', 'EOT-40', 'Sample Cranes', 'Bay crane'],
  ], [20, 22, 24, 36, 14, 18, 28]), 'Equipment Instances');
  XLSX.utils.book_append_sheet(workbook, sheet([
    ['How to fill this file'],
    ['This file creates the real plant records. It uses the type names from the hierarchy file.'],
    ['1. Projects — the plant or site, for example Sample Plant.'],
    ['2. Facility Instances — one physical area. Facility Type must already exist, for example Sample Mill.'],
    ['3. Equipment Instances — one physical machine. Equipment Type must belong to that facility type.'],
    ['Subsystems are created automatically from the equipment type. Do not add them in this file.'],
    ['Example: Sample Plant → Mill Line 1 (Sample Mill) → Mill Line 1 - 18 MW Main Drive and Mill Line 1 - 40 Ton EOT Crane.'],
  ], [120]), 'Read Me');
  stamp(workbook, 'MMS-CONFIGURATION-V1');
  download(workbook, 'MMS_Configuration_Template.xlsx');
}

export function downloadMmsConfigurationExport(projects: MmsProjectHierarchy[]) {
  const workbook = XLSX.utils.book_new();
  const projectRows: unknown[][] = [['Project', 'Description']];
  const facilityRows: unknown[][] = [['Project', 'Facility Type', 'Facility Instance', 'Description']];
  const equipmentRows: unknown[][] = [['Project', 'Facility Instance', 'Equipment Type', 'Equipment Instance', 'Model', 'Manufacturer', 'Description']];

  projects.forEach((project) => {
    projectRows.push([project.projectName, text(project.description)]);
    project.facilities.forEach((facility) => {
      facilityRows.push([project.projectName, text(facility.facilityTypeName), facility.name, text(facility.description)]);
      facility.equipments.forEach((equipment) => {
        equipmentRows.push([
          project.projectName,
          facility.name,
          text(equipment.equipmentTypeName),
          equipment.name,
          text(equipment.model),
          text(equipment.manufacturer),
          text(equipment.description),
        ]);
      });
    });
  });

  XLSX.utils.book_append_sheet(workbook, sheet(projectRows, [24, 64]), 'Projects');
  XLSX.utils.book_append_sheet(workbook, sheet(facilityRows, [22, 22, 24, 64]), 'Facility Instances');
  XLSX.utils.book_append_sheet(workbook, sheet(equipmentRows, [20, 22, 24, 36, 14, 18, 28]), 'Equipment Instances');
  stamp(workbook, 'MMS-CONFIGURATION-V1');
  download(workbook, dated('MMS_Configuration'));
}

export function describeMmsImport(response: MmsApiResponse) {
  const data = response.data as { failed?: number; errors?: string[] } | null | undefined;
  const errors = data?.errors?.filter(Boolean).slice(0, 5).join(' ') ?? '';
  return {
    failed: data?.failed ?? 0,
    message: [getApiMessage(response, 'Import finished.'), errors].filter(Boolean).join(' '),
  };
}
