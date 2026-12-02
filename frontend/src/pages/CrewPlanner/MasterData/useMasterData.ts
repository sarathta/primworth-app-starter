import { useCallback, useEffect, useMemo, useState } from 'react';
import { confirmDialog } from 'primereact/confirmdialog';
import { ApiError } from '@/services/api';
import { crewPlannerService } from '@/services/crewPlannerService';
import { CONFIRM_BUTTONS, CONFIRM_MESSAGES } from '@/constants/confirmation-messages.constant';
import { useAppToast } from '@/hooks/useAppToast';
import type {
  CrewEmployee,
  EmployeeCrudPayload,
  EmployeeDropdownOptions,
  EmployeePayload,
  MasterPanel,
} from '@/types/crewPlanner.types';
import {
  EMPLOYEE_MASTER_SCHEMA,
  EMPLOYEE_MASTER_TABLE,
} from '@/types/crewPlanner.types';
import {
  getApiErrorMessage,
  isApiWarningStatus,
} from '@/utils/crewPlanner/crewPlannerApiHelpers';
import {
  downloadEmployeeImportTemplate,
  exportEmployeeRecords,
  parseEmployeeImportFile,
  type EmployeeImportIssue,
  type ValidEmployeeImportRow,
} from '@/utils/crewPlanner/employeeImport.util';
import {
  downloadMasterImportTemplate,
  parseMasterImportFile,
  type MasterImportIssue,
  type ValidMasterImportRow,
} from '@/utils/crewPlanner/masterImport.util';
import {
  BOOLEAN_OPTIONS,
  EMPLOYEE_STATUSES,
  buildEmployeeCrudPayload,
  buildEmployeeDropdownOptions,
  buildMasterCrudPayload,
  buildMasterForm,
  emptyEmployeeForm,
  filterEmployees,
  ensureActiveMasterKey,
  getLookupOptions,
  getMasterColumns,
  getMasterDialogFields,
  getMasterEntryLabel,
  getMasterFieldOptions,
  getMasterItemId,
  isBooleanField,
  isLookupField,
  isSelectField,
  isTimeField,
  mapEmployeeRow,
  normalizeMasterResponse,
  sanitizeMobile,
  validateEmployeeForm,
  validateMasterForm,
} from '@/utils/crewPlanner/masterdataUtils';

const EMPLOYEE_TABLE_ROWS_PER_PAGE_OPTIONS = [10, 20, 30, 40, 50];

interface MasterSaveContext {
  master: MasterPanel;
  masterKey: string;
  masterTitle: string;
  editingId: string | number | null;
  form: Record<string, string>;
  isEdit: boolean;
}

interface EmployeeSaveContext {
  editingId: string | null;
  form: EmployeePayload;
  isEdit: boolean;
  payload: EmployeeCrudPayload;
}

function confirmSave(isEdit: boolean, onAccept: () => void, onReject?: () => void) {
  confirmDialog({
    message: isEdit ? CONFIRM_MESSAGES.update : CONFIRM_MESSAGES.save,
    header: CONFIRM_MESSAGES.header,
    icon: 'pi pi-exclamation-triangle',
    acceptLabel: isEdit ? CONFIRM_BUTTONS.update : CONFIRM_BUTTONS.save,
    rejectLabel: CONFIRM_BUTTONS.cancel,
    acceptClassName: 'p-button-success',
    accept: onAccept,
    reject: onReject,
  });
}

function readEmployeeBulkIssues(error: unknown): EmployeeImportIssue[] {
  if (!(error instanceof ApiError) || !error.body || typeof error.body !== 'object' || !('errors' in error.body)) {
    return [];
  }

  const errors = (error.body as { errors?: unknown }).errors;
  if (!Array.isArray(errors)) {
    return [];
  }

  return errors.flatMap((item) => {
    if (!item || typeof item !== 'object') {
      return [];
    }

    const row = item as {
      rowNumber?: unknown;
      employeeId?: unknown;
      employeeName?: unknown;
      message?: unknown;
    };
    const rowNumber = Number(row.rowNumber);
    const message = String(row.message ?? '').trim();
    if (!Number.isFinite(rowNumber) || !message) {
      return [];
    }

    return [
      {
        rowNumber,
        employeeId: String(row.employeeId ?? '(blank)'),
        employeeName: String(row.employeeName ?? '(blank)'),
        message,
      },
    ];
  });
}

function readMasterBulkIssues(error: unknown): MasterImportIssue[] {
  if (!(error instanceof ApiError) || !error.body || typeof error.body !== 'object' || !('errors' in error.body)) {
    return [];
  }

  const errors = (error.body as { errors?: unknown }).errors;
  if (!Array.isArray(errors)) {
    return [];
  }

  return errors.flatMap((item) => {
    if (!item || typeof item !== 'object') {
      return [];
    }

    const row = item as {
      rowNumber?: unknown;
      recordName?: unknown;
      message?: unknown;
    };
    const rowNumber = Number(row.rowNumber);
    const message = String(row.message ?? '').trim();
    if (!Number.isFinite(rowNumber) || !message) {
      return [];
    }

    return [
      {
        rowNumber,
        recordName: String(row.recordName ?? '(blank)'),
        message,
      },
    ];
  });
}

function confirmDelete(message: string, onAccept: () => void) {
  confirmDialog({
    message,
    header: CONFIRM_MESSAGES.deleteHeader,
    icon: 'pi pi-exclamation-triangle',
    acceptLabel: CONFIRM_BUTTONS.delete,
    rejectLabel: CONFIRM_BUTTONS.cancel,
    acceptClassName: 'p-button-danger',
    accept: onAccept,
  });
}

export function useMasterData() {
  const toast = useAppToast();

  const [masters, setMasters] = useState<MasterPanel[]>([]);
  const [employees, setEmployees] = useState<CrewEmployee[]>([]);
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [employeeTableFirst, setEmployeeTableFirst] = useState(0);
  const [employeeTableRows, setEmployeeTableRows] = useState(10);
  const [activeMasterKey, setActiveMasterKey] = useState('');
  const [dropdownOptions, setDropdownOptions] = useState<EmployeeDropdownOptions>({
    departmentOptions: [],
    designationOptions: [],
    areaOptions: [],
    departmentIds: new Map(),
    designationIds: new Map(),
    areaIds: new Map(),
  });

  const [masterDialogVisible, setMasterDialogVisible] = useState(false);
  const [employeeDialogVisible, setEmployeeDialogVisible] = useState(false);
  const [employeeDeleteDialogVisible, setEmployeeDeleteDialogVisible] = useState(false);
  const [employeeDeleteStep, setEmployeeDeleteStep] = useState(1);
  const [employeeDeleteTarget, setEmployeeDeleteTarget] = useState<CrewEmployee | null>(null);
  const [selectedEmployees, setSelectedEmployees] = useState<CrewEmployee[]>([]);
  const [bulkDeleteDialogVisible, setBulkDeleteDialogVisible] = useState(false);
  const [bulkDeleteStep, setBulkDeleteStep] = useState(1);
  const [bulkDeleteTargets, setBulkDeleteTargets] = useState<CrewEmployee[]>([]);
  const [bulkDeleteBusy, setBulkDeleteBusy] = useState(false);

  const [masterDialogTitle, setMasterDialogTitle] = useState('');
  const [employeeDialogTitle, setEmployeeDialogTitle] = useState('Add Employee');
  const [currentMaster, setCurrentMaster] = useState<MasterPanel | null>(null);
  const [editingMasterId, setEditingMasterId] = useState<string | number | null>(null);
  const [masterForm, setMasterForm] = useState<Record<string, string>>({});
  const [masterSubmitted, setMasterSubmitted] = useState(false);

  const [editingEmployeeId, setEditingEmployeeId] = useState<string | null>(null);
  const [employeeForm, setEmployeeForm] = useState<EmployeePayload>(emptyEmployeeForm());
  const [employeeSubmitted, setEmployeeSubmitted] = useState(false);
  const [employeeUploadBusy, setEmployeeUploadBusy] = useState(false);
  const [employeeImportDialogVisible, setEmployeeImportDialogVisible] = useState(false);
  const [employeeImportIssues, setEmployeeImportIssues] = useState<EmployeeImportIssue[]>([]);
  const [masterUploadBusy, setMasterUploadBusy] = useState(false);
  const [masterImportDialogVisible, setMasterImportDialogVisible] = useState(false);
  const [masterImportIssues, setMasterImportIssues] = useState<MasterImportIssue[]>([]);
  const [masterImportTitle, setMasterImportTitle] = useState('');

  const activeMaster = useMemo(
    () => (masters.length ? masters.find((master) => master.key === activeMasterKey) ?? masters[0] : null),
    [activeMasterKey, masters],
  );

  const filteredEmployees = useMemo(
    () => filterEmployees(employees, employeeSearch),
    [employeeSearch, employees],
  );

  useEffect(() => {
    const visibleIds = new Set(filteredEmployees.map((employee) => employee.employeeId));
    setSelectedEmployees((current) => current.filter((employee) => visibleIds.has(employee.employeeId)));
  }, [filteredEmployees]);

  const isMasterEditMode = editingMasterId !== null;
  const isEmployeeEditMode = editingEmployeeId !== null;

  const showApiError = useCallback(
    (error: unknown, fallback: string) => {
      const status = error instanceof ApiError ? error.status : 0;
      const isDuplicate = status === 409;
      const isWarning = status === 400 || status === 422;
      const useWarn = isDuplicate || isWarning || isApiWarningStatus(status);

      toast.show({
        severity: useWarn ? 'warn' : 'error',
        summary: isDuplicate ? 'Duplicate' : isWarning ? 'Warning' : 'Error',
        detail: getApiErrorMessage(error, fallback),
      });
    },
    [toast],
  );

  const loadMasters = useCallback(async () => {
    try {
      const response = await crewPlannerService.getMasterTree();
      const nextMasters = normalizeMasterResponse(response);
      setMasters(nextMasters);
      setDropdownOptions(buildEmployeeDropdownOptions(nextMasters));
      setActiveMasterKey((current) => ensureActiveMasterKey(current, nextMasters));
    } catch {
      toast.error('Failed to load master data.', 'Error');
    }
  }, [toast]);

  const loadEmployees = useCallback(async () => {
    try {
      const response = await crewPlannerService.getEmployees();
      setEmployees((response ?? []).map((row) => mapEmployeeRow(row)));
    } catch {
      setEmployees([]);
      toast.error('Failed to load employees.', 'Error');
    }
  }, [toast]);

  useEffect(() => {
    void loadMasters();
    void loadEmployees();
  }, [loadEmployees, loadMasters]);

  const refreshMasterTab = useCallback(
    async (masterKey: string) => {
      setActiveMasterKey(masterKey);
      await loadMasters();
    },
    [loadMasters],
  );

  const resetMasterDialogState = useCallback(() => {
    setMasterSubmitted(false);
    setEditingMasterId(null);
    setCurrentMaster(null);
    setMasterForm({});
  }, []);

  const selectMasterTab = useCallback((key: string) => {
    setActiveMasterKey(key);
  }, []);

  const isActiveMasterTab = useCallback(
    (key: string) => activeMaster?.key === key,
    [activeMaster?.key],
  );

  const hideMasterDialog = useCallback(() => {
    setMasterSubmitted(false);
    setMasterDialogVisible(false);
  }, []);

  const onMasterDialogHide = useCallback(() => {
    resetMasterDialogState();
  }, [resetMasterDialogState]);

  const openMasterDialog = useCallback((master: MasterPanel, item?: Record<string, unknown>) => {
    const editingId = item ? getMasterItemId(item) : null;
    setCurrentMaster(master);
    setEditingMasterId(editingId);
    setMasterDialogTitle(item ? `Edit ${master.title}` : `Add ${master.title}`);
    setMasterSubmitted(false);
    setMasterForm(buildMasterForm(master, item));
    setMasterDialogVisible(true);
  }, []);

  const persistMasterForm = useCallback(
    async (context: MasterSaveContext) => {
      const payload = buildMasterCrudPayload(
        context.master,
        context.form,
        context.editingId,
        context.isEdit,
      );

      try {
        if (context.isEdit) {
          await crewPlannerService.updateMasterItem(payload);
        } else {
          await crewPlannerService.createMasterItem(payload);
        }

        setMasterDialogVisible(false);
        await refreshMasterTab(context.masterKey);
        toast.success(
          context.isEdit
            ? `${context.masterTitle} updated successfully.`
            : `${context.masterTitle} added successfully.`,
          'Success',
        );
      } catch (error) {
        showApiError(error, `Failed to save ${context.masterTitle}.`);
      }
    },
    [refreshMasterTab, showApiError, toast],
  );

  const saveMasterForm = useCallback(() => {
    if (!currentMaster) {
      return;
    }

    setMasterSubmitted(true);
    if (!validateMasterForm(currentMaster, masterForm)) {
      return;
    }

    const isEdit = isMasterEditMode;
    confirmSave(isEdit, () => {
      void persistMasterForm({
        master: currentMaster,
        masterKey: currentMaster.key,
        masterTitle: currentMaster.title,
        editingId: editingMasterId,
        form: { ...masterForm },
        isEdit,
      });
    });
  }, [currentMaster, editingMasterId, isMasterEditMode, masterForm, persistMasterForm]);

  const deleteMasterRecord = useCallback(
    async (master: MasterPanel, id: string | number) => {
      try {
        await crewPlannerService.deleteMasterItem({
          tableName: master.tableName,
          schema: master.schema,
          id,
          data: {},
        });
        toast.success(`${master.title} entry deleted.`, 'Deleted');
        await refreshMasterTab(master.key);
      } catch (error) {
        showApiError(error, `Failed to delete ${master.title} entry.`);
      }
    },
    [refreshMasterTab, showApiError, toast],
  );

  const deleteMasterItem = useCallback(
    (master: MasterPanel, item: Record<string, unknown>) => {
      const id = getMasterItemId(item);
      if (id === null) {
        return;
      }

      const label = getMasterEntryLabel(master, item);
      confirmDelete(CONFIRM_MESSAGES.deleteItem(label), () => {
        void deleteMasterRecord(master, id);
      });
    },
    [deleteMasterRecord],
  );

  const hideEmployeeDialog = useCallback(() => {
    setEmployeeSubmitted(false);
    setEmployeeDialogVisible(false);
  }, []);

  const reopenEmployeeDialog = useCallback((context: EmployeeSaveContext) => {
    setEditingEmployeeId(context.editingId);
    setEmployeeForm({ ...context.form });
    setEmployeeDialogTitle(context.isEdit ? 'Edit Employee' : 'Add Employee');
    setEmployeeSubmitted(true);
    setEmployeeDialogVisible(true);
  }, []);

  const openEmployeeDialog = useCallback((employee?: CrewEmployee) => {
    setEditingEmployeeId(employee?.employeeId ?? null);
    setEmployeeDialogTitle(employee ? 'Edit Employee' : 'Add Employee');
    setEmployeeSubmitted(false);
    setEmployeeForm(
      employee
        ? {
            employeeId: employee.employeeId,
            name: employee.name,
            department: employee.department,
            designation: employee.designation,
            area: employee.area,
            mobile: sanitizeMobile(employee.mobile),
            status: employee.status,
          }
        : emptyEmployeeForm(),
    );
    setEmployeeDialogVisible(true);
  }, []);

  const persistEmployeeForm = useCallback(
    async (context: EmployeeSaveContext) => {
      try {
        if (context.isEdit) {
          await crewPlannerService.updateEmployee(context.payload);
        } else {
          await crewPlannerService.createEmployee(context.payload);
        }

        toast.success(
          context.isEdit ? 'Employee updated successfully.' : 'Employee added successfully.',
          'Success',
        );
        hideEmployeeDialog();
        await loadEmployees();
      } catch (error) {
        if (!context.isEdit) {
          const latest = await crewPlannerService.getEmployees().catch(() => null);
          const uploadedId = context.form.employeeId.trim().toLowerCase();
          const createdNow = (latest ?? []).some(
            (employee) => employee.empid.trim().toLowerCase() === uploadedId,
          );
          const alreadyExisted = employees.some(
            (employee) => employee.employeeId.trim().toLowerCase() === uploadedId,
          );
          if (createdNow && !alreadyExisted && latest) {
            setEmployees(latest.map((employee) => mapEmployeeRow(employee)));
            toast.success('Employee added successfully.', 'Success');
            hideEmployeeDialog();
            return;
          }
        }

        showApiError(error, context.isEdit ? 'Failed to update employee.' : 'Failed to save employee.');
        reopenEmployeeDialog(context);
      }
    },
    [employees, hideEmployeeDialog, loadEmployees, reopenEmployeeDialog, showApiError, toast],
  );

  const saveEmployeeForm = useCallback(() => {
    setEmployeeSubmitted(true);
    const nextForm = { ...employeeForm };

    if (!validateEmployeeForm(nextForm)) {
      setEmployeeForm(nextForm);
      return;
    }

    const isEdit = isEmployeeEditMode;
    const payload = buildEmployeeCrudPayload(nextForm, editingEmployeeId, isEdit, dropdownOptions);
    const context: EmployeeSaveContext = {
      editingId: editingEmployeeId,
      form: nextForm,
      isEdit,
      payload,
    };

    setEmployeeDialogVisible(false);
    confirmSave(isEdit, () => {
      void persistEmployeeForm(context);
    }, () => {
      reopenEmployeeDialog(context);
    });
  }, [
    dropdownOptions,
    editingEmployeeId,
    employeeForm,
    isEmployeeEditMode,
    persistEmployeeForm,
    reopenEmployeeDialog,
  ]);

  const onMobileNumberInput = useCallback((value: string) => {
    setEmployeeForm((current) => ({ ...current, mobile: sanitizeMobile(value) }));
  }, []);

  const closeEmployeeImportDialog = useCallback(() => {
    setEmployeeImportDialogVisible(false);
  }, []);

  const downloadEmployeeTemplate = useCallback(() => {
    downloadEmployeeImportTemplate(dropdownOptions);
  }, [dropdownOptions]);

  const exportEmployees = useCallback(() => {
    if (!employees.length) {
      toast.warn('No employees available to export.', 'Export');
      return;
    }

    exportEmployeeRecords(employees);
  }, [employees, toast]);

  const persistEmployeeUpload = useCallback(
    async (rows: ValidEmployeeImportRow[]) => {
      setEmployeeUploadBusy(true);

      try {
        const result = await crewPlannerService.createEmployees({
          tableName: EMPLOYEE_MASTER_TABLE,
          schema: EMPLOYEE_MASTER_SCHEMA,
          rows: rows.map((row) => ({
            rowNumber: row.rowNumber,
            ...buildEmployeeCrudPayload(row.form, null, false, dropdownOptions).data,
          })),
        });

        toast.success(
          result.message ||
            (result.saved === 1 ? '1 employee uploaded.' : `${result.saved} employees uploaded.`),
          'Success',
        );
        await loadEmployees();
      } catch (error) {
        const issues = readEmployeeBulkIssues(error);
        if (issues.length) {
          setEmployeeImportIssues(issues);
          setEmployeeImportDialogVisible(true);
          return;
        }

        toast.error(getApiErrorMessage(error, 'Failed to upload employees.'), 'Upload');
      } finally {
        setEmployeeUploadBusy(false);
      }
    },
    [dropdownOptions, loadEmployees, toast],
  );

  const uploadEmployeeFile = useCallback(
    (file: File) => {
      const extension = file.name.split('.').pop()?.toLowerCase();
      if (extension !== 'xlsx' && extension !== 'xls') {
        toast.warn('Upload an Excel file (.xlsx or .xls).', 'Upload');
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        if (!(reader.result instanceof ArrayBuffer)) {
          toast.error('Unable to read the Excel file.', 'Upload');
          return;
        }

        try {
          const result = parseEmployeeImportFile(reader.result, dropdownOptions, employees);
          if (result.headerError) {
            toast.warn(result.headerError, 'Upload');
            return;
          }

          if (!result.validRows.length && !result.issues.length) {
            toast.warn('The file has no employee rows to upload.', 'Upload');
            return;
          }

          if (result.issues.length) {
            setEmployeeImportIssues(result.issues);
            setEmployeeImportDialogVisible(true);
            return;
          }

          confirmDialog({
            message: `Upload ${result.validRows.length} employee${result.validRows.length === 1 ? '' : 's'} from the Excel file?`,
            header: CONFIRM_MESSAGES.header,
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: CONFIRM_BUTTONS.save,
            rejectLabel: CONFIRM_BUTTONS.cancel,
            acceptClassName: 'p-button-success',
            accept: () => {
              void persistEmployeeUpload(result.validRows);
            },
          });
        } catch {
          toast.error('Unable to read the Excel file.', 'Upload');
        }
      };
      reader.onerror = () => {
        toast.error('Unable to read the Excel file.', 'Upload');
      };
      reader.readAsArrayBuffer(file);
    },
    [dropdownOptions, employees, persistEmployeeUpload, toast],
  );

  const closeMasterImportDialog = useCallback(() => {
    setMasterImportDialogVisible(false);
  }, []);

  const showMasterImportIssues = useCallback((master: MasterPanel, issues: MasterImportIssue[]) => {
    setMasterImportTitle(master.title);
    setMasterImportIssues(issues);
    setMasterImportDialogVisible(true);
  }, []);

  const downloadMasterTemplate = useCallback(() => {
    if (!activeMaster) {
      return;
    }

    if (!getMasterDialogFields(activeMaster).length) {
      toast.warn(`${activeMaster.title} has no columns to include in a template.`, 'Template');
      return;
    }

    downloadMasterImportTemplate(activeMaster, masters);
  }, [activeMaster, masters, toast]);

  const persistMasterUpload = useCallback(
    async (master: MasterPanel, rows: ValidMasterImportRow[]) => {
      setMasterUploadBusy(true);

      try {
        const result = await crewPlannerService.createMasterItems({
          tableName: master.tableName,
          schema: master.schema,
          rows: rows.map((row) => ({
            rowNumber: row.rowNumber,
            ...buildMasterCrudPayload(master, row.form, null, false).data,
          })),
        });

        await refreshMasterTab(master.key);
        toast.success(
          result.message ||
            (result.saved === 1
              ? `1 ${master.title} record uploaded.`
              : `${result.saved} ${master.title} records uploaded.`),
          'Success',
        );
      } catch (error) {
        const issues = readMasterBulkIssues(error);
        if (issues.length) {
          showMasterImportIssues(master, issues);
          return;
        }

        showApiError(error, `Failed to upload ${master.title}.`);
      } finally {
        setMasterUploadBusy(false);
      }
    },
    [refreshMasterTab, showApiError, showMasterImportIssues, toast],
  );

  const uploadMasterFile = useCallback(
    (master: MasterPanel, file: File) => {
      if (masterUploadBusy) {
        return;
      }

      const extension = file.name.split('.').pop()?.toLowerCase();
      if (extension !== 'xlsx' && extension !== 'xls') {
        toast.warn('Upload an Excel file (.xlsx or .xls).', 'Upload');
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        if (!(reader.result instanceof ArrayBuffer)) {
          toast.error('Unable to read the Excel file.', 'Upload');
          return;
        }

        try {
          const result = parseMasterImportFile(reader.result, master, masters, file.name);
          if (result.headerError) {
            toast.warn(result.headerError, 'Upload');
            return;
          }

          if (!result.validRows.length && !result.issues.length) {
            toast.warn(`The file has no ${master.title} rows to upload.`, 'Upload');
            return;
          }

          if (result.issues.length) {
            showMasterImportIssues(master, result.issues);
            return;
          }

          confirmDialog({
            message: `Upload ${result.validRows.length} ${master.title} record${result.validRows.length === 1 ? '' : 's'} from the Excel file?`,
            header: CONFIRM_MESSAGES.header,
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: CONFIRM_BUTTONS.save,
            rejectLabel: CONFIRM_BUTTONS.cancel,
            acceptClassName: 'p-button-success',
            accept: () => {
              void persistMasterUpload(master, result.validRows);
            },
          });
        } catch {
          toast.error('Unable to read the Excel file.', 'Upload');
        }
      };
      reader.onerror = () => {
        toast.error('Unable to read the Excel file.', 'Upload');
      };
      reader.readAsArrayBuffer(file);
    },
    [masterUploadBusy, masters, persistMasterUpload, showMasterImportIssues, toast],
  );

  const deleteEmployee = useCallback((employee: CrewEmployee) => {
    setEmployeeDeleteTarget(employee);
    setEmployeeDeleteStep(1);
    setEmployeeDeleteDialogVisible(true);
  }, []);

  const closeEmployeeDeleteDialog = useCallback(() => {
    setEmployeeDeleteDialogVisible(false);
    setEmployeeDeleteTarget(null);
    setEmployeeDeleteStep(1);
  }, []);

  const proceedEmployeeDelete = useCallback(() => {
    setEmployeeDeleteStep(2);
  }, []);

  const backEmployeeDeleteStep = useCallback(() => {
    setEmployeeDeleteStep(1);
  }, []);

  const confirmEmployeeDelete = useCallback(() => {
    if (!employeeDeleteTarget) {
      return;
    }

    const payload: EmployeeCrudPayload = {
      tableName: EMPLOYEE_MASTER_TABLE,
      schema: EMPLOYEE_MASTER_SCHEMA,
      id: employeeDeleteTarget.employeeId,
      data: {},
    };

    closeEmployeeDeleteDialog();

    void (async () => {
      try {
        await crewPlannerService.deleteEmployee(payload);
        toast.success('Employee deleted successfully.', 'Deleted');
        await loadEmployees();
      } catch (error) {
        showApiError(error, 'Failed to delete employee.');
      }
    })();
  }, [closeEmployeeDeleteDialog, employeeDeleteTarget, loadEmployees, showApiError, toast]);

  const makeEmployeeInactive = useCallback(async () => {
    if (!employeeDeleteTarget) {
      return;
    }

    const target = employeeDeleteTarget;
    if (target.status === 'Inactive') {
      toast.show({
        severity: 'info',
        summary: 'Already inactive',
        detail: `${target.name} is already marked as Inactive.`,
      });
      return;
    }

    const payload = buildEmployeeCrudPayload(
      {
        employeeId: target.employeeId,
        name: target.name,
        department: target.department,
        designation: target.designation,
        area: target.area,
        mobile: target.mobile ?? '',
        status: 'Inactive',
      },
      target.employeeId,
      true,
      dropdownOptions,
    );

    try {
      await crewPlannerService.updateEmployee(payload);
      closeEmployeeDeleteDialog();
      toast.success(`${target.name} has been marked as Inactive.`, 'Updated');
      await loadEmployees();
    } catch (error) {
      showApiError(error, 'Failed to mark employee as Inactive.');
    }
  }, [closeEmployeeDeleteDialog, dropdownOptions, employeeDeleteTarget, loadEmployees, showApiError, toast]);

  const openBulkEmployeeDelete = useCallback(() => {
    if (!selectedEmployees.length || bulkDeleteBusy) {
      return;
    }

    setBulkDeleteTargets(selectedEmployees);
    setBulkDeleteStep(1);
    setBulkDeleteDialogVisible(true);
  }, [bulkDeleteBusy, selectedEmployees]);

  const closeBulkEmployeeDeleteDialog = useCallback(() => {
    if (bulkDeleteBusy) {
      return;
    }

    setBulkDeleteDialogVisible(false);
    setBulkDeleteTargets([]);
    setBulkDeleteStep(1);
  }, [bulkDeleteBusy]);

  const proceedBulkEmployeeDelete = useCallback(() => {
    setBulkDeleteStep(2);
  }, []);

  const backBulkEmployeeDeleteStep = useCallback(() => {
    setBulkDeleteStep(1);
  }, []);

  const confirmBulkEmployeeDelete = useCallback(() => {
    if (!bulkDeleteTargets.length || bulkDeleteBusy) {
      return;
    }

    const ids = bulkDeleteTargets.map((employee) => employee.employeeId);
    const count = ids.length;
    setBulkDeleteBusy(true);

    void (async () => {
      try {
        await crewPlannerService.deleteEmployees(ids);
        setBulkDeleteDialogVisible(false);
        setBulkDeleteTargets([]);
        setBulkDeleteStep(1);
        setSelectedEmployees([]);
        toast.success(
          `${count} employee${count === 1 ? '' : 's'} and related crew plans deleted.`,
          'Deleted',
        );
        await loadEmployees();
      } catch (error) {
        showApiError(error, 'Failed to delete the selected employees.');
      } finally {
        setBulkDeleteBusy(false);
      }
    })();
  }, [bulkDeleteBusy, bulkDeleteTargets, loadEmployees, showApiError, toast]);

  const updateMasterFormField = useCallback((field: string, value: string) => {
    setMasterForm((current) => ({ ...current, [field]: value }));
  }, []);

  const isMasterFieldInvalid = useCallback(
    (field: string) => masterSubmitted && !String(masterForm[field] ?? '').trim(),
    [masterForm, masterSubmitted],
  );

  const isEmployeeFieldInvalid = useCallback(
    (field: keyof EmployeePayload) => employeeSubmitted && !String(employeeForm[field] ?? '').trim(),
    [employeeForm, employeeSubmitted],
  );

  const getLookupOptionsForField = useCallback(
    (fieldKey: string) => getLookupOptions(fieldKey, masters),
    [masters],
  );

  return {
    masters,
    activeMaster,
    filteredEmployees,
    employeeSearch,
    setEmployeeSearch,
    employeeTableFirst,
    setEmployeeTableFirst,
    employeeTableRows,
    setEmployeeTableRows,
    employeeTableRowsPerPageOptions: EMPLOYEE_TABLE_ROWS_PER_PAGE_OPTIONS,
    departmentOptions: dropdownOptions.departmentOptions,
    designationOptions: dropdownOptions.designationOptions,
    areaOptions: dropdownOptions.areaOptions,
    employeeStatuses: EMPLOYEE_STATUSES,
    booleanOptions: BOOLEAN_OPTIONS,
    masterDialogVisible,
    employeeDialogVisible,
    employeeDeleteDialogVisible,
    employeeDeleteStep,
    employeeDeleteTarget,
    masterDialogTitle,
    employeeDialogTitle,
    currentMaster,
    masterForm,
    employeeForm,
    setEmployeeForm,
    isMasterEditMode,
    isEmployeeEditMode,
    selectMasterTab,
    isActiveMasterTab,
    openMasterDialog,
    hideMasterDialog,
    onMasterDialogHide,
    saveMasterForm,
    deleteMasterItem,
    openEmployeeDialog,
    hideEmployeeDialog,
    saveEmployeeForm,
    onMobileNumberInput,
    deleteEmployee,
    selectedEmployees,
    setSelectedEmployees,
    bulkDeleteDialogVisible,
    bulkDeleteStep,
    bulkDeleteTargets,
    bulkDeleteBusy,
    openBulkEmployeeDelete,
    closeBulkEmployeeDeleteDialog,
    proceedBulkEmployeeDelete,
    backBulkEmployeeDeleteStep,
    confirmBulkEmployeeDelete,
    employeeUploadBusy,
    employeeImportDialogVisible,
    employeeImportIssues,
    masterUploadBusy,
    masterImportDialogVisible,
    masterImportIssues,
    masterImportTitle,
    downloadMasterTemplate,
    uploadMasterFile,
    closeMasterImportDialog,
    downloadEmployeeTemplate,
    exportEmployees,
    uploadEmployeeFile,
    closeEmployeeImportDialog,
    closeEmployeeDeleteDialog,
    proceedEmployeeDelete,
    backEmployeeDeleteStep,
    confirmEmployeeDelete,
    makeEmployeeInactive,
    updateMasterFormField,
    isMasterFieldInvalid,
    isEmployeeFieldInvalid,
    getMasterColumns,
    getMasterDialogFields,
    getLookupOptionsForField,
    getMasterFieldOptions,
    isTimeField,
    isLookupField,
    isSelectField,
    isBooleanField,
  };
}
