import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError } from '@/services/api';
import { crewPlannerService } from '@/services/crewPlannerService';
import { masterdataService } from '@/services/masterdataService';
import type { useAppToast } from '@/hooks/useAppToast';
import type {
  CrewPlanDayColumn,
  CrewPlanEntry,
  CrewPlanRow,
  EditDraft,
  EmployeeMasterRecord,
  RosterWeekGroup,
  SelectOption,
} from '@/types/crewPlanner.types';
import type { ApiEmployeeRow, ApiMasterNode } from '@/types/masterdata.types';
import {
  getApiErrorMessage,
  getApiWarnings,
  isApiWarningStatus,
  unwrapMasterNodes,
} from '@/utils/crewPlanner/crewPlannerApiHelpers';
import {
  buildCrewPlanCodeRegistryFromMasters,
  getDefaultCrewPlanCodeRegistry,
  resolvePlanDisplayCode,
  type CrewPlanCodeRegistry,
  type CrewPlanCodeStyle,
} from '@/utils/crewPlanner/crewPlannerCode.util';
import {
  buildRosterWeekGroups,
  downloadCrewPlanUploadTemplate,
  exportCrewPlanToExcel,
} from '@/utils/crewPlanner/crewPlannerTemplate.util';

const FILTER_ALL_DEPARTMENTS = 'All Departments';
const FILTER_ALL_AREAS = 'All Areas';
const FILTER_ALL_EMPLOYEES = '';
const ROSTER_PAGE_SIZE = 12;

export function useCrewPlanner(showToast: ReturnType<typeof useAppToast>) {
  const uploadFileInputRef = useRef<HTMLInputElement>(null);

  const [rosterDays, setRosterDays] = useState<CrewPlanDayColumn[]>([]);
  const [rosterWeekGroups, setRosterWeekGroups] = useState<RosterWeekGroup[]>([]);
  const [planRows, setPlanRows] = useState<CrewPlanRow[]>([]);
  const [filteredPlanRows, setFilteredPlanRows] = useState<CrewPlanRow[]>([]);
  const [tableFirst, setTableFirst] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const now = new Date();
  const [planYear, setPlanYear] = useState(now.getFullYear());
  const [planMonth, setPlanMonth] = useState(now.getMonth() + 1);
  const [filterMonthValue, setFilterMonthValue] = useState('');
  const loadedPlanRef = useRef({ year: 0, month: 0 });

  const [selectedDepartment, setSelectedDepartment] = useState(FILTER_ALL_DEPARTMENTS);
  const [selectedArea, setSelectedArea] = useState(FILTER_ALL_AREAS);
  const [selectedEmployee, setSelectedEmployee] = useState(FILTER_ALL_EMPLOYEES);
  const [crewPlanSearch, setCrewPlanSearch] = useState('');

  const [departmentOptions, setDepartmentOptions] = useState<SelectOption[]>([
    { label: FILTER_ALL_DEPARTMENTS, value: FILTER_ALL_DEPARTMENTS },
  ]);
  const [areaOptions, setAreaOptions] = useState<SelectOption[]>([
    { label: FILTER_ALL_AREAS, value: FILTER_ALL_AREAS },
  ]);
  const [employeeOptions, setEmployeeOptions] = useState<SelectOption[]>([
    { label: 'All Employees', value: FILTER_ALL_EMPLOYEES },
  ]);

  const employeeMasterRecordsRef = useRef<EmployeeMasterRecord[]>([]);
  const employeeMasterByIdRef = useRef(new Map<string, EmployeeMasterRecord>());
  const allDepartmentNamesRef = useRef<string[]>([]);
  const allAreaNamesRef = useRef<string[]>([]);

  const [editingEmployeeId, setEditingEmployeeId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<EditDraft | null>(null);

  const [uploadDialogVisible, setUploadDialogVisible] = useState(false);
  const [copyDialogVisible, setCopyDialogVisible] = useState(false);
  const [employeeDetailDialogVisible, setEmployeeDetailDialogVisible] = useState(false);
  const [selectedEmployeeDetail, setSelectedEmployeeDetail] = useState<CrewPlanRow | null>(null);
  const [selectedUploadFileName, setSelectedUploadFileName] = useState('');
  const [selectedUploadFile, setSelectedUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadErrorMessage, setUploadErrorMessage] = useState('');
  const [uploadWarnings, setUploadWarnings] = useState<string[]>([]);
  const [copySourceRow, setCopySourceRow] = useState<CrewPlanRow | null>(null);
  const [copyTargetEmployeeId, setCopyTargetEmployeeId] = useState('');

  const [codeRegistry, setCodeRegistry] = useState<CrewPlanCodeRegistry>(getDefaultCrewPlanCodeRegistry());
  const codeRegistryRef = useRef(codeRegistry);

  const shiftLegend = codeRegistry.legend;
  const summaryColumns = codeRegistry.summaryColumns;

  const setFilterMonthValueFromParts = useCallback((year: number, month: number) => {
    setFilterMonthValue(`${year}-${String(month).padStart(2, '0')}`);
  }, []);

  const normalizeCode = useCallback((code: string | null | undefined) => {
    return String(code ?? '').trim().toUpperCase();
  }, []);

  const normalizePlanDate = useCallback((value: string | null | undefined) => {
    const text = String(value ?? '').trim();
    if (!text) {
      return '';
    }
    return text.slice(0, 10);
  }, []);

  const getTodayDateKey = useCallback(() => {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }, []);

  const toDisplayCode = useCallback(
    (plan: CrewPlanEntry) => resolvePlanDisplayCode(plan, codeRegistry),
    [codeRegistry],
  );

  const toPlanFields = useCallback(
    (code: string) => {
      const displayCode = normalizeCode(code);
      const definition = codeRegistry.byCode.get(displayCode);

      if (!definition) {
        return {
          shiftName: null as string | null,
          code: displayCode,
          statusCode: displayCode,
          status: null as string | null,
          shiftId: null as number | null,
        };
      }

      if (definition.kind === 'status') {
        return {
          shiftName: null,
          code: displayCode,
          statusCode: displayCode,
          status: definition.statusName ?? definition.label,
          shiftId: null,
        };
      }

      return {
        shiftName: definition.shiftName ?? codeRegistry.codeToShiftName[displayCode] ?? null,
        code: displayCode,
        statusCode: 'P',
        status: null,
        shiftId: definition.shiftId ?? null,
      };
    },
    [codeRegistry, normalizeCode],
  );

  const enrichPlanRow = useCallback((row: CrewPlanRow): CrewPlanRow => {
    const master = employeeMasterByIdRef.current.get(row.employeeId);
    if (!master) {
      return row;
    }

    return {
      ...row,
      department: row.department ?? master.department ?? null,
      area: row.area ?? master.area ?? null,
    };
  }, []);

  const mapEmployeeToRow = useCallback(
    (employee: {
      employeeId: string;
      employeeName: string;
      departmentId?: number | null;
      department?: string | null;
      areaId?: number | null;
      area?: string | null;
      mobileNo?: string | null;
      designationId?: number | null;
      designation?: string | null;
      plans?: CrewPlanEntry[];
    }): CrewPlanRow => {
      const plans = [...(employee.plans ?? [])].sort((a, b) => a.date.localeCompare(b.date));

      return enrichPlanRow({
        employeeId: employee.employeeId,
        name: employee.employeeName,
        departmentId: employee.departmentId ?? null,
        department: employee.department ?? null,
        areaId: employee.areaId ?? null,
        area: employee.area ?? null,
        mobileNo: employee.mobileNo ?? null,
        designationId: employee.designationId ?? null,
        designation: employee.designation ?? null,
        assignments: plans.map((plan) => toDisplayCode(plan)),
        plans,
      });
    },
    [enrichPlanRow, toDisplayCode],
  );

  const applyClientFilters = useCallback(
    (rows: CrewPlanRow[], resetPage = true) => {
      if (resetPage) {
        setTableFirst(0);
      }
      setFilteredPlanRows(
        rows.filter((row) => {
          if (
            selectedDepartment &&
            selectedDepartment !== FILTER_ALL_DEPARTMENTS &&
            row.department !== selectedDepartment
          ) {
            return false;
          }

          if (selectedArea && selectedArea !== FILTER_ALL_AREAS && row.area !== selectedArea) {
            return false;
          }

          if (selectedEmployee && row.employeeId !== selectedEmployee) {
            return false;
          }

          const term = crewPlanSearch.trim().toLowerCase();
          if (term) {
            const matchesSearch = [row.employeeId, row.name, row.department, row.area, row.designation].some(
              (value) => String(value ?? '').toLowerCase().includes(term),
            );

            if (!matchesSearch) {
              return false;
            }
          }

          return true;
        }),
      );
    },
    [crewPlanSearch, selectedArea, selectedDepartment, selectedEmployee],
  );

  const computeFilterOptionsPass = useCallback((): boolean => {
    const records = employeeMasterRecordsRef.current;

    const matchesDepartment = (record: EmployeeMasterRecord): boolean =>
      selectedDepartment === FILTER_ALL_DEPARTMENTS || record.department === selectedDepartment;
    const matchesArea = (record: EmployeeMasterRecord): boolean =>
      selectedArea === FILTER_ALL_AREAS || record.area === selectedArea;
    const matchesEmployee = (record: EmployeeMasterRecord): boolean =>
      selectedEmployee === FILTER_ALL_EMPLOYEES || record.employeeId === selectedEmployee;

    const departments =
      selectedArea !== FILTER_ALL_AREAS || selectedEmployee !== FILTER_ALL_EMPLOYEES
        ? [
            ...new Set(
              records
                .filter((record) => matchesArea(record) && matchesEmployee(record))
                .map((record) => record.department.trim())
                .filter(Boolean),
            ),
          ].sort((a, b) => a.localeCompare(b))
        : [...allDepartmentNamesRef.current];

    const areas =
      selectedDepartment !== FILTER_ALL_DEPARTMENTS || selectedEmployee !== FILTER_ALL_EMPLOYEES
        ? [
            ...new Set(
              records
                .filter((record) => matchesDepartment(record) && matchesEmployee(record))
                .map((record) => record.area.trim())
                .filter(Boolean),
            ),
          ].sort((a, b) => a.localeCompare(b))
        : [...allAreaNamesRef.current];

    const seenEmployees = new Set<string>();
    const employees: SelectOption[] = [];
    for (const record of records) {
      if (!matchesDepartment(record) || !matchesArea(record)) {
        continue;
      }
      if (!record.employeeId || seenEmployees.has(record.employeeId)) {
        continue;
      }
      seenEmployees.add(record.employeeId);
      employees.push({
        label: `${record.employeeId} - ${record.name}`,
        value: record.employeeId,
      });
    }
    employees.sort((a, b) => a.label.localeCompare(b.label));

    setDepartmentOptions([
      { label: FILTER_ALL_DEPARTMENTS, value: FILTER_ALL_DEPARTMENTS },
      ...departments.map((department) => ({ label: department, value: department })),
    ]);
    setAreaOptions([
      { label: FILTER_ALL_AREAS, value: FILTER_ALL_AREAS },
      ...areas.map((area) => ({ label: area, value: area })),
    ]);
    setEmployeeOptions([{ label: 'All Employees', value: FILTER_ALL_EMPLOYEES }, ...employees]);

    let selectionReset = false;

    if (selectedDepartment !== FILTER_ALL_DEPARTMENTS && !departments.includes(selectedDepartment)) {
      setSelectedDepartment(FILTER_ALL_DEPARTMENTS);
      selectionReset = true;
    }
    if (selectedArea !== FILTER_ALL_AREAS && !areas.includes(selectedArea)) {
      setSelectedArea(FILTER_ALL_AREAS);
      selectionReset = true;
    }
    if (selectedEmployee !== FILTER_ALL_EMPLOYEES && !seenEmployees.has(selectedEmployee)) {
      setSelectedEmployee(FILTER_ALL_EMPLOYEES);
      selectionReset = true;
    }

    return selectionReset;
  }, [selectedArea, selectedDepartment, selectedEmployee]);

  const refreshFilterOptions = useCallback(() => {
    for (let pass = 0; pass < 3; pass += 1) {
      if (!computeFilterOptionsPass()) {
        break;
      }
    }
  }, [computeFilterOptionsPass]);

  const extractMasterNames = useCallback((master: ApiMasterNode | undefined): string[] => {
    if (!master?.children?.length) {
      return [];
    }

    return [
      ...new Set(
        master.children.map((item) => String(item.name ?? '').trim()).filter(Boolean),
      ),
    ].sort((a, b) => a.localeCompare(b));
  }, []);

  const applyCodeRegistry = useCallback(
    (nodes: ApiMasterNode[], currentRows: CrewPlanRow[]) => {
      const registry = buildCrewPlanCodeRegistryFromMasters(nodes);
      codeRegistryRef.current = registry;
      setCodeRegistry(registry);

      if (!currentRows.length) {
        return currentRows;
      }

      return currentRows.map((row) => ({
        ...row,
        assignments: row.plans.map((plan) => resolvePlanDisplayCode(plan, registry)),
      }));
    },
    [],
  );

  const showApiError = useCallback(
    (error: unknown, fallback: string) => {
      const status = error instanceof ApiError ? error.status : 0;
      const isWarning = isApiWarningStatus(status);

      showToast.show({
        severity: isWarning ? 'warn' : 'error',
        summary: isWarning ? 'Warning' : 'Error',
        detail: getApiErrorMessage(error, fallback),
      });
    },
    [showToast],
  );

  const loadCrewPlan = useCallback(async () => {
    setLoading(true);

    try {
      const response = await crewPlannerService.getCrewPlan({ year: planYear, month: planMonth });
      setPlanYear(response.year);
      setPlanMonth(response.month);
      loadedPlanRef.current = { year: response.year, month: response.month };
      setFilterMonthValueFromParts(response.year, response.month);

      const days = response.days ?? [];
      setRosterDays(days);
      setRosterWeekGroups(buildRosterWeekGroups(days));

      const registry = codeRegistryRef.current;
      const rows = (response.employees ?? []).map((employee) => {
        const row = mapEmployeeToRow(employee);
        return {
          ...row,
          assignments: row.plans.map((plan) => resolvePlanDisplayCode(plan, registry)),
        };
      });
      setPlanRows(rows);
      refreshFilterOptions();
      applyClientFilters(rows);
    } catch (error) {
      showApiError(error, 'Failed to load crew plan.');
    } finally {
      setLoading(false);
    }
  }, [
    applyClientFilters,
    mapEmployeeToRow,
    planMonth,
    planYear,
    refreshFilterOptions,
    setFilterMonthValueFromParts,
    showApiError,
  ]);

  const loadFilterDropdowns = useCallback(async () => {
    try {
      const response = await masterdataService.getMasterTree();
      const nodes = unwrapMasterNodes(response);
      const departmentMaster = nodes.find((node) => node.key === 'department_master');
      const areaMaster = nodes.find((node) => node.key === 'area_master');
      allDepartmentNamesRef.current = extractMasterNames(departmentMaster);
      allAreaNamesRef.current = extractMasterNames(areaMaster);

      setPlanRows((currentRows) => {
        const updatedRows = applyCodeRegistry(nodes, currentRows);
        applyClientFilters(updatedRows);
        return updatedRows;
      });
      refreshFilterOptions();
    } catch {
      showToast.warn('Failed to load department and area filters.', 'Filters');
    }

    try {
      const rows = await masterdataService.getEmployees();
      employeeMasterRecordsRef.current = (rows ?? []).map((row: ApiEmployeeRow) => ({
        employeeId: row.empid,
        name: row.empname,
        department: row.Department ?? '',
        area: row.Area ?? row.area ?? '',
      }));
      employeeMasterByIdRef.current = new Map(
        employeeMasterRecordsRef.current.map((record) => [record.employeeId, record]),
      );

      setPlanRows((currentRows) => {
        if (!currentRows.length) {
          return currentRows;
        }
        const updatedRows = currentRows.map((row) => enrichPlanRow(row));
        applyClientFilters(updatedRows);
        return updatedRows;
      });
      refreshFilterOptions();
    } catch {
      showToast.warn('Failed to load employee filter list.', 'Filters');
    }
  }, [
    applyClientFilters,
    applyCodeRegistry,
    enrichPlanRow,
    extractMasterNames,
    refreshFilterOptions,
    showToast,
  ]);

  useEffect(() => {
    setFilterMonthValueFromParts(planYear, planMonth);
    void loadFilterDropdowns();
    void loadCrewPlan();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cancelInlineEdit = useCallback(() => {
    setEditingEmployeeId(null);
    setEditDraft(null);
  }, []);

  const isDayEditable = useCallback(
    (day: CrewPlanDayColumn) => {
      const dayKey = normalizePlanDate(day.date);
      if (!dayKey) {
        return false;
      }

      const today = new Date();
      const currentYear = today.getFullYear();
      const currentMonth = today.getMonth() + 1;

      if (planYear < currentYear || (planYear === currentYear && planMonth < currentMonth)) {
        return false;
      }

      if (planYear > currentYear || (planYear === currentYear && planMonth > currentMonth)) {
        return true;
      }

      return dayKey >= getTodayDateKey();
    },
    [getTodayDateKey, normalizePlanDate, planMonth, planYear],
  );

  const editableDayIndexes = useMemo(
    () => rosterDays.map((day) => isDayEditable(day)),
    [isDayEditable, rosterDays],
  );

  const isDayIndexEditable = useCallback(
    (index: number) => Boolean(editableDayIndexes[index]),
    [editableDayIndexes],
  );

  const canEditRow = useCallback(() => editableDayIndexes.some(Boolean), [editableDayIndexes]);

  const onFilterMonthChange = useCallback(
    (value: string) => {
      setFilterMonthValue(value);
      if (!value) {
        return;
      }

      const [yearText, monthText] = value.split('-');
      const year = Number(yearText);
      const month = Number(monthText);

      if (!year || !month) {
        return;
      }

      setPlanYear(year);
      setPlanMonth(month);

      if (year !== loadedPlanRef.current.year || month !== loadedPlanRef.current.month) {
        cancelInlineEdit();
        void (async () => {
          setLoading(true);
          try {
            const response = await crewPlannerService.getCrewPlan({ year, month });
            setPlanYear(response.year);
            setPlanMonth(response.month);
            loadedPlanRef.current = { year: response.year, month: response.month };
            setFilterMonthValueFromParts(response.year, response.month);

            const days = response.days ?? [];
            setRosterDays(days);
            setRosterWeekGroups(buildRosterWeekGroups(days));

            const registry = codeRegistryRef.current;
      const rows = (response.employees ?? []).map((employee) => {
        const row = mapEmployeeToRow(employee);
        return {
          ...row,
          assignments: row.plans.map((plan) => resolvePlanDisplayCode(plan, registry)),
        };
      });
            setPlanRows(rows);
            refreshFilterOptions();
            applyClientFilters(rows);
          } catch (error) {
            showApiError(error, 'Failed to load crew plan.');
          } finally {
            setLoading(false);
          }
        })();
      }
    },
    [
      applyClientFilters,
      cancelInlineEdit,
      mapEmployeeToRow,
      refreshFilterOptions,
      setFilterMonthValueFromParts,
      showApiError,
    ],
  );

  const onFilterDropdownChange = useCallback(() => {
    cancelInlineEdit();
    refreshFilterOptions();
    applyClientFilters(planRows);
  }, [applyClientFilters, cancelInlineEdit, planRows, refreshFilterOptions]);

  const resetFilters = useCallback(() => {
    const current = new Date();
    const year = current.getFullYear();
    const month = current.getMonth() + 1;
    setPlanYear(year);
    setPlanMonth(month);
    setFilterMonthValueFromParts(year, month);
    setSelectedDepartment(FILTER_ALL_DEPARTMENTS);
    setSelectedArea(FILTER_ALL_AREAS);
    setSelectedEmployee(FILTER_ALL_EMPLOYEES);
    setCrewPlanSearch('');
    cancelInlineEdit();
    refreshFilterOptions();

    void (async () => {
      setLoading(true);
      try {
        const response = await crewPlannerService.getCrewPlan({ year, month });
        setPlanYear(response.year);
        setPlanMonth(response.month);
        loadedPlanRef.current = { year: response.year, month: response.month };
        setFilterMonthValueFromParts(response.year, response.month);

        const days = response.days ?? [];
        setRosterDays(days);
        setRosterWeekGroups(buildRosterWeekGroups(days));

        const registry = codeRegistryRef.current;
      const rows = (response.employees ?? []).map((employee) => {
        const row = mapEmployeeToRow(employee);
        return {
          ...row,
          assignments: row.plans.map((plan) => resolvePlanDisplayCode(plan, registry)),
        };
      });
        setPlanRows(rows);
        refreshFilterOptions();
        applyClientFilters(rows);
      } catch (error) {
        showApiError(error, 'Failed to load crew plan.');
      } finally {
        setLoading(false);
      }
    })();
  }, [
    applyClientFilters,
    cancelInlineEdit,
    mapEmployeeToRow,
    refreshFilterOptions,
    setFilterMonthValueFromParts,
    showApiError,
  ]);

  useEffect(() => {
    cancelInlineEdit();
    refreshFilterOptions();
  }, [selectedArea, selectedDepartment, selectedEmployee, cancelInlineEdit, refreshFilterOptions]);

  useEffect(() => {
    applyClientFilters(planRows);
  }, [applyClientFilters, crewPlanSearch, selectedArea, selectedDepartment, selectedEmployee]);

  const isEditing = useCallback(
    (row: CrewPlanRow) => editingEmployeeId === row.employeeId,
    [editingEmployeeId],
  );

  const startInlineEdit = useCallback(
    (row: CrewPlanRow) => {
      if (!canEditRow() || saving) {
        return;
      }

      setEditingEmployeeId(row.employeeId);
      setEditDraft({
        employeeId: row.employeeId,
        assignments: [...row.assignments],
        plans: row.plans.map((plan) => ({ ...plan })),
      });
    },
    [canEditRow, saving],
  );

  const patchEmployeePlanRow = useCallback((employeeId: string, assignments: string[], plans: CrewPlanRow['plans']) => {
    const patchRow = (item: CrewPlanRow) =>
      item.employeeId === employeeId
        ? {
            ...item,
            assignments,
            plans,
          }
        : item;

    setPlanRows((current) => current.map(patchRow));
    setFilteredPlanRows((current) => current.map(patchRow));
  }, []);

  const saveInlineEdit = useCallback(async () => {
    if (!editDraft || !editingEmployeeId || saving) {
      return;
    }

    const row = planRows.find((item) => item.employeeId === editingEmployeeId);
    if (!row) {
      return;
    }

    const savedAssignments = [...editDraft.assignments];
    const savedPlans = editDraft.plans.map((plan, index) => ({
      ...plan,
      ...toPlanFields(editDraft.assignments[index]),
    }));
    const updatedPlans = savedPlans.filter((_, index) => isDayIndexEditable(index));

    if (!updatedPlans.length) {
      showToast.show({
        severity: 'warn',
        summary: 'Save',
        detail: 'No editable dates from today onward for this month.',
      });
      return;
    }

    setSaving(true);
    try {
      await crewPlannerService.updateCrewPlan({
        employeeId: row.employeeId,
        year: planYear,
        month: planMonth,
        plans: updatedPlans,
      });
      patchEmployeePlanRow(row.employeeId, savedAssignments, savedPlans);
      cancelInlineEdit();
      showToast.success(`Crew plan updated for ${row.name}.`, 'Saved');
    } catch (error) {
      showApiError(error, 'Failed to save crew plan.');
    } finally {
      setSaving(false);
    }
  }, [
    cancelInlineEdit,
    editDraft,
    editingEmployeeId,
    isDayIndexEditable,
    patchEmployeePlanRow,
    planMonth,
    planRows,
    planYear,
    saving,
    showApiError,
    showToast,
    toPlanFields,
  ]);

  const nextEditCode = useCallback(
    (current: string) => {
      const normalized = normalizeCode(current);
      const cycle = codeRegistry.editCycle;
      const index = cycle.indexOf(normalized);
      const nextIndex = index === -1 ? 0 : (index + 1) % cycle.length;
      return cycle[nextIndex];
    },
    [codeRegistry.editCycle, normalizeCode],
  );

  const setAssignmentCode = useCallback(
    (row: CrewPlanRow, index: number, code: string) => {
      if (!isEditing(row) || !isDayIndexEditable(index)) {
        return;
      }

      const nextCode = normalizeCode(code);
      if (!codeRegistry.byCode.has(nextCode)) {
        return;
      }

      const mapped = toPlanFields(nextCode);
      setEditDraft((current) => {
        if (!current || current.employeeId !== row.employeeId) {
          return current;
        }

        const assignments = [...current.assignments];
        assignments[index] = nextCode;

        const plans = [...current.plans];
        const currentPlan = plans[index];
        if (currentPlan) {
          plans[index] = {
            ...currentPlan,
            code: mapped.code,
            statusCode: mapped.statusCode,
            status: mapped.status,
            shiftName: mapped.shiftName,
            shiftId: mapped.shiftId,
          };
        }

        return {
          ...current,
          assignments,
          plans,
        };
      });
    },
    [codeRegistry.byCode, isDayIndexEditable, isEditing, normalizeCode, toPlanFields],
  );

  const toggleAssignment = useCallback(
    (row: CrewPlanRow, index: number) => {
      if (!isEditing(row) || !editDraft || !isDayIndexEditable(index)) {
        return;
      }

      setAssignmentCode(row, index, nextEditCode(editDraft.assignments[index]));
    },
    [editDraft, isDayIndexEditable, isEditing, nextEditCode, setAssignmentCode],
  );

  const countRow = useCallback(
    (row: CrewPlanRow, codes: readonly string[]) => {
      return row.assignments.filter((code) => codes.includes(normalizeCode(code))).length;
    },
    [normalizeCode],
  );

  const countDraftRow = useCallback(
    (codes: readonly string[]) => {
      if (!editDraft) {
        return 0;
      }

      return editDraft.assignments.filter((code) => codes.includes(normalizeCode(code))).length;
    },
    [editDraft, normalizeCode],
  );

  const submitDeletePlanRow = useCallback(
    async (row: CrewPlanRow) => {
      try {
        await crewPlannerService.deleteCrewPlan({
          employeeId: row.employeeId,
          year: planYear,
          month: planMonth,
        });
        await loadCrewPlan();
        showToast.success(`Crew plan deleted for ${row.name}.`, 'Deleted');
      } catch (error) {
        showApiError(error, 'Failed to delete crew plan.');
      }
    },
    [loadCrewPlan, planMonth, planYear, showApiError, showToast],
  );

  const resetUploadState = useCallback(() => {
    setSelectedUploadFileName('');
    setSelectedUploadFile(null);
    setUploading(false);
    setUploadErrorMessage('');
    setUploadWarnings([]);

    if (uploadFileInputRef.current) {
      uploadFileInputRef.current.value = '';
    }
  }, []);

  const openBulkUploadDialog = useCallback(() => {
    resetUploadState();
    setUploadDialogVisible(true);
  }, [resetUploadState]);

  const onUploadDialogShow = useCallback(() => {
    resetUploadState();
  }, [resetUploadState]);

  const onUploadDialogHide = useCallback(() => {
    resetUploadState();
  }, [resetUploadState]);

  const downloadBulkUploadTemplate = useCallback(() => {
    if (!rosterDays.length) {
      showToast.show({
        severity: 'warn',
        summary: 'Download',
        detail: 'Load crew plan for a month before downloading the template.',
      });
      return;
    }

    downloadCrewPlanUploadTemplate(
      rosterDays,
      planYear,
      planMonth,
      shiftLegend.map((item) => item.code),
    );

    showToast.success('Crew plan upload template downloaded.', 'Download');
  }, [planMonth, planYear, rosterDays, shiftLegend, showToast]);

  const exportCrewPlan = useCallback(() => {
    if (!filteredPlanRows.length) {
      showToast.show({
        severity: 'warn',
        summary: 'Export',
        detail: 'No crew plan data available to export.',
      });
      return;
    }

    exportCrewPlanToExcel(filteredPlanRows, rosterDays, planYear, planMonth, summaryColumns);
    showToast.success('Crew plan exported successfully.', 'Export');
  }, [filteredPlanRows, planMonth, planYear, rosterDays, showToast, summaryColumns]);

  const handleUploadChange = useCallback((file: File | null) => {
    setSelectedUploadFile(file);
    setSelectedUploadFileName(file?.name ?? '');
    setUploadErrorMessage('');
    setUploadWarnings([]);
  }, []);

  const importUploadFile = useCallback(async () => {
    if (!selectedUploadFile || uploading) {
      return;
    }

    setUploading(true);
    setUploadErrorMessage('');
    setUploadWarnings([]);

    try {
      await crewPlannerService.bulkUploadCrewPlan(selectedUploadFile, planYear, planMonth);
      setUploading(false);
      setUploadDialogVisible(false);
      resetUploadState();
      await loadCrewPlan();
      showToast.success('Crew plan uploaded successfully.', 'Upload');
    } catch (error) {
      setUploading(false);
      const message = getApiErrorMessage(error, 'Failed to upload crew plan.');
      const warnings = getApiWarnings(error);
      setUploadErrorMessage(message);
      setUploadWarnings(warnings);

      showToast.show({
        severity: warnings.length ? 'warn' : 'error',
        summary: warnings.length ? 'Upload validation' : 'Upload failed',
        detail: message,
      });
    }
  }, [
    loadCrewPlan,
    planMonth,
    planYear,
    resetUploadState,
    selectedUploadFile,
    showToast,
    uploading,
  ]);

  const openCopyPlanDialog = useCallback((row: CrewPlanRow) => {
    setCopySourceRow(row);
    setCopyTargetEmployeeId('');
    setCopyDialogVisible(true);
  }, []);

  const saveCopiedPlan = useCallback(() => {
    showToast.show({
      severity: 'info',
      summary: 'Copy',
      detail: 'Copy crew plan will be connected to API.',
    });
    setCopyDialogVisible(false);
  }, [showToast]);

  const openEmployeeDetailDialog = useCallback((row: CrewPlanRow) => {
    setSelectedEmployeeDetail(row);
    setEmployeeDetailDialogVisible(true);
  }, []);

  const closeEmployeeDetailDialog = useCallback(() => {
    setEmployeeDetailDialogVisible(false);
    setSelectedEmployeeDetail(null);
  }, []);

  const displayDetailValue = useCallback((value: unknown) => {
    if (value === null || value === undefined || value === '') {
      return '-';
    }
    return String(value);
  }, []);

  const displayShiftCode = useCallback(
    (code: string) => normalizeCode(code),
    [normalizeCode],
  );

  const getChipStyle = useCallback(
    (code: string): CrewPlanCodeStyle => {
      const displayCode = normalizeCode(code);
      const definition = codeRegistry.byCode.get(displayCode);

      if (!definition) {
        return {
          background: '#f8fafc',
          color: '#94a3b8',
          borderColor: '#e2e8f0',
        };
      }

      return definition.style;
    },
    [codeRegistry.byCode, normalizeCode],
  );

  const availableCopyTargets = useMemo(() => {
    if (!copySourceRow) {
      return [];
    }

    return planRows.filter((row) => row.employeeId !== copySourceRow.employeeId);
  }, [copySourceRow, planRows]);

  const dateRangeLabel = useMemo(() => {
    if (!filterMonthValue) {
      return '';
    }

    const [yearText, monthText] = filterMonthValue.split('-');
    const year = Number(yearText);
    const month = Number(monthText);

    if (!year || !month) {
      return '';
    }

    const start = new Date(year, month - 1, 1);
    const end = new Date(year, month, 0);
    const formatDisplayDate = (date: Date) =>
      date.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });

    return `${formatDisplayDate(start)} - ${formatDisplayDate(end)}`;
  }, [filterMonthValue]);

  const tableMinWidthRem = rosterDays.length * 3.25 + 28;

  const displayPlanRows = useMemo(() => {
    const pageRows = filteredPlanRows.slice(tableFirst, tableFirst + ROSTER_PAGE_SIZE);
    if (!editingEmployeeId || !editDraft) {
      return pageRows;
    }

    return pageRows.map((row) => {
      if (row.employeeId !== editingEmployeeId) {
        return row;
      }

      return {
        ...row,
        assignments: editDraft.assignments,
        plans: editDraft.plans,
      };
    });
  }, [editDraft, editingEmployeeId, filteredPlanRows, tableFirst]);

  return {
    uploadFileInputRef,
    rosterDays,
    rosterWeekGroups,
    filteredPlanRows,
    displayPlanRows,
    tableFirst,
    setTableFirst,
    loading,
    saving,
    rosterPageSize: ROSTER_PAGE_SIZE,
    filterMonthValue,
    onFilterMonthChange,
    selectedDepartment,
    setSelectedDepartment,
    selectedArea,
    setSelectedArea,
    selectedEmployee,
    setSelectedEmployee,
    crewPlanSearch,
    setCrewPlanSearch,
    departmentOptions,
    areaOptions,
    employeeOptions,
    onFilterDropdownChange,
    resetFilters,
    dateRangeLabel,
    editingEmployeeId,
    editDraft,
    isEditing,
    startInlineEdit,
    cancelInlineEdit,
    saveInlineEdit,
    toggleAssignment,
    setAssignmentCode,
    countRow,
    countDraftRow,
    submitDeletePlanRow,
    uploadDialogVisible,
    setUploadDialogVisible,
    copyDialogVisible,
    setCopyDialogVisible,
    employeeDetailDialogVisible,
    selectedEmployeeDetail,
    selectedUploadFileName,
    selectedUploadFile,
    uploading,
    uploadErrorMessage,
    uploadWarnings,
    copySourceRow,
    copyTargetEmployeeId,
    setCopyTargetEmployeeId,
    shiftLegend,
    summaryColumns,
    openBulkUploadDialog,
    onUploadDialogShow,
    onUploadDialogHide,
    downloadBulkUploadTemplate,
    exportCrewPlan,
    handleUploadChange,
    importUploadFile,
    openCopyPlanDialog,
    saveCopiedPlan,
    openEmployeeDetailDialog,
    closeEmployeeDetailDialog,
    displayDetailValue,
    displayShiftCode,
    canEditRow,
    isDayEditable,
    getChipStyle,
    availableCopyTargets,
    tableMinWidthRem,
  };
}
