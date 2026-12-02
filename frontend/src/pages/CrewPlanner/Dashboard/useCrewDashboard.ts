import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useAppToast } from '@/hooks/useAppToast';
import { crewPlannerService } from '@/services/crewPlannerService';
import type {
  ApiEmployeeRow,
  ApiMasterNode,
  DashboardActiveShift,
  DashboardDetailSelection,
  DashboardEmployeeDetailRow,
  DashboardEmployeeMasterRecord,
  DashboardFilterParams,
  DashboardStatusCount,
  DashboardSummaryResponse,
  EmployeeFilterOption,
  IdFilterOption,
} from '@/types/crewPlanner.types';
import { readApiErrorMessage } from '@/services/api';
import { exportDashboardEmployeeDetails } from '@/utils/crewPlanner/dashboardExport.util';
import {
  buildCrewPlanCodeRegistryFromMasters,
  getDefaultCrewPlanCodeRegistry,
  resolveStatusCardTheme,
  type CrewPlanCodeRegistry,
  type StatusCardTheme,
} from '@/utils/crewPlanner/crewPlannerCode.util';

const GLOBAL_FILTER_FIELDS = [
  'employeeId',
  'employeeName',
  'department',
  'area',
  'designation',
  'mobileNo',
  'planDate',
  'statusCode',
  'statusName',
  'shiftName',
] as const;

function toDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseDateValue(value: string): Date {
  return new Date(`${value.slice(0, 10)}T00:00:00`);
}

function unwrapMasterNodes(response: unknown): ApiMasterNode[] {
  if (Array.isArray(response)) {
    return response as ApiMasterNode[];
  }

  if (!response || typeof response !== 'object') {
    return [];
  }

  const wrapped = response as Record<string, unknown>;
  for (const key of ['data', 'result', 'items']) {
    const candidate = wrapped[key];
    if (Array.isArray(candidate)) {
      return candidate as ApiMasterNode[];
    }
  }

  return [];
}

function unwrapDetailRows(response: unknown): Record<string, unknown>[] {
  if (Array.isArray(response)) {
    return response as Record<string, unknown>[];
  }

  if (!response || typeof response !== 'object') {
    return [];
  }

  const wrapped = response as Record<string, unknown>;
  for (const key of ['employees', 'items', 'data', 'result']) {
    const candidate = wrapped[key];
    if (Array.isArray(candidate)) {
      return candidate as Record<string, unknown>[];
    }
  }

  return [];
}

function readOptionalField(row: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = row[key];
    if (value !== null && value !== undefined && String(value).trim() !== '') {
      return String(value).trim();
    }
  }

  return null;
}

function readField(row: Record<string, unknown>, keys: string[]): string {
  return readOptionalField(row, keys) ?? '';
}

function normalizeEmployeeDetails(response: unknown): DashboardEmployeeDetailRow[] {
  const rows = unwrapDetailRows(response);

  return rows.map((row) => ({
    employeeId: readField(row, ['employeeId']),
    employeeName: readField(row, ['employeeName']),
    department: readOptionalField(row, ['department']),
    area: readOptionalField(row, ['area']),
    designation: readOptionalField(row, ['designation']),
    mobileNo: readOptionalField(row, ['mobileNo']),
    planDate: readOptionalField(row, ['planDate']),
    statusCode: readOptionalField(row, ['statusCode']),
    statusName: readOptionalField(row, ['status']),
    shiftName: readOptionalField(row, ['shift']),
  }));
}

function mapIdOptions(master: ApiMasterNode | undefined): IdFilterOption[] {
  if (!master?.children?.length) {
    return [];
  }

  const options: IdFilterOption[] = [];

  for (const child of master.children) {
    const item = child as Record<string, unknown>;
    const id = item['id'];
    const label = String(item['name'] ?? item['code'] ?? '').trim();

    if (id === null || id === undefined || id === '' || !label) {
      continue;
    }

    const numericId = Number(id);
    if (Number.isNaN(numericId)) {
      continue;
    }

    options.push({ label, value: numericId });
  }

  return options.sort((a, b) => a.label.localeCompare(b.label));
}

function formatTimeLabel(value: string | null | undefined): string {
  const text = String(value ?? '').trim();
  if (!text) {
    return '';
  }

  const [hourText, minuteText] = text.split(':');
  const hour = Number(hourText);
  const minute = Number(minuteText);

  if (Number.isNaN(hour) || Number.isNaN(minute)) {
    return text;
  }

  const period = hour >= 12 ? 'PM' : 'AM';
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  return `${displayHour}:${String(minute).padStart(2, '0')} ${period}`;
}

export function useCrewDashboard() {
  const toast = useAppToast();

  const [loading, setLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [summary, setSummary] = useState<DashboardSummaryResponse | null>(null);
  const [employeeDetails, setEmployeeDetails] = useState<DashboardEmployeeDetailRow[]>([]);
  const [detailsFirst, setDetailsFirst] = useState(0);
  const [selectedDetail, setSelectedDetail] = useState<DashboardDetailSelection | null>(null);
  const [currentTimeLabel, setCurrentTimeLabel] = useState('');

  const [dateRange, setDateRange] = useState<(Date | null)[] | null>(() => {
    const today = new Date();
    return [today, today];
  });
  const [fromDate, setFromDate] = useState(() => toDateInputValue(new Date()));
  const [toDate, setToDate] = useState(() => toDateInputValue(new Date()));

  const [selectedDepartmentId, setSelectedDepartmentId] = useState<number | null>(null);
  const [selectedAreaId, setSelectedAreaId] = useState<number | null>(null);
  const [selectedShiftId, setSelectedShiftId] = useState<number | null>(null);
  const [selectedStatusId] = useState<number | null>(null);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [employeeDetailsSearch, setEmployeeDetailsSearch] = useState('');

  const [departmentOptions, setDepartmentOptions] = useState<IdFilterOption[]>([
    { label: 'All Departments', value: null },
  ]);
  const [areaOptions, setAreaOptions] = useState<IdFilterOption[]>([{ label: 'All Areas', value: null }]);
  const [shiftOptions, setShiftOptions] = useState<IdFilterOption[]>([{ label: 'All Shifts', value: null }]);
  const [employeeOptions, setEmployeeOptions] = useState<EmployeeFilterOption[]>([
    { label: 'All Employees', value: '' },
  ]);

  const [codeRegistry, setCodeRegistry] = useState<CrewPlanCodeRegistry>(getDefaultCrewPlanCodeRegistry());

  const employeeMasterRecordsRef = useRef<DashboardEmployeeMasterRecord[]>([]);
  const departmentNameToIdRef = useRef(new Map<string, number>());
  const areaNameToIdRef = useRef(new Map<string, number>());
  const statusIdByCodeRef = useRef(new Map<string, number>());
  const selectedDetailRef = useRef<DashboardDetailSelection | null>(null);
  const summaryRequestIdRef = useRef(0);
  const detailRequestIdRef = useRef(0);
  const filtersRef = useRef({
    fromDate,
    toDate,
    departmentId: selectedDepartmentId,
    areaId: selectedAreaId,
    shiftId: selectedShiftId,
    statusId: selectedStatusId,
    employeeId: selectedEmployeeId,
  });

  useEffect(() => {
    selectedDetailRef.current = selectedDetail;
  }, [selectedDetail]);

  const patchFilters = useCallback(
    (
      patch: Partial<{
        fromDate: string;
        toDate: string;
        departmentId: number | null;
        areaId: number | null;
        shiftId: number | null;
        statusId: number | null;
        employeeId: string;
      }>,
    ) => {
      filtersRef.current = { ...filtersRef.current, ...patch };
    },
    [],
  );

  const buildApiParams = useCallback((overrides: Partial<DashboardFilterParams> = {}): DashboardFilterParams => {
    const current = filtersRef.current;
    return {
      fromDate: current.fromDate || undefined,
      toDate: current.toDate || undefined,
      departmentId: current.departmentId,
      areaId: current.areaId,
      shiftId: current.shiftId,
      statusId: current.statusId,
      employeeId: current.employeeId || null,
      ...overrides,
    };
  }, []);

  const syncDateRangeFromResponse = useCallback((response: DashboardSummaryResponse) => {
    if (!response.fromDate || !response.toDate) {
      return;
    }

    const nextFrom = response.fromDate.slice(0, 10);
    const nextTo = response.toDate.slice(0, 10);
    patchFilters({ fromDate: nextFrom, toDate: nextTo });
    setFromDate(nextFrom);
    setToDate(nextTo);
    setDateRange([parseDateValue(nextFrom), parseDateValue(nextTo)]);
  }, [patchFilters]);

  const showApiError = useCallback(
    async (error: unknown, fallback: string) => {
      const detail = await readApiErrorMessage(error, fallback);
      toast.error(detail, 'Error');
    },
    [toast],
  );

  const getStatusIdByCode = useCallback((code: string): number | null => {
    return statusIdByCodeRef.current.get(code.trim().toUpperCase()) ?? null;
  }, []);

  const refreshEmployeeOptions = useCallback(() => {
    const records = employeeMasterRecordsRef.current;
    const nextOptions: EmployeeFilterOption[] = [
      { label: 'All Employees', value: '' },
      ...records.map((record) => ({
        label: `${record.employeeId} - ${record.name}`,
        value: record.employeeId,
      })),
    ];
    setEmployeeOptions(nextOptions);

    if (selectedEmployeeId && !records.some((record) => record.employeeId === selectedEmployeeId)) {
      setSelectedEmployeeId('');
    }
  }, [selectedEmployeeId]);

  const buildStatusIdMap = useCallback((master: ApiMasterNode | undefined) => {
    statusIdByCodeRef.current.clear();

    for (const child of master?.children ?? []) {
      const item = child as Record<string, unknown>;
      const id = Number(item['id']);
      const code = String(item['code'] ?? '').trim().toUpperCase();

      if (!Number.isNaN(id) && code) {
        statusIdByCodeRef.current.set(code, id);
      }
    }
  }, []);

  const buildDepartmentAreaMaps = useCallback((nodes: ApiMasterNode[]) => {
    departmentNameToIdRef.current.clear();
    areaNameToIdRef.current.clear();

    const departmentMaster = nodes.find((node) => node.key === 'department_master');
    const areaMaster = nodes.find((node) => node.key === 'area_master');

    for (const child of departmentMaster?.children ?? []) {
      const item = child as Record<string, unknown>;
      const id = Number(item['id']);
      const name = String(item['name'] ?? '').trim();
      if (!Number.isNaN(id) && name) {
        departmentNameToIdRef.current.set(name, id);
      }
    }

    for (const child of areaMaster?.children ?? []) {
      const item = child as Record<string, unknown>;
      const id = Number(item['id']);
      const name = String(item['name'] ?? '').trim();
      if (!Number.isNaN(id) && name) {
        areaNameToIdRef.current.set(name, id);
      }
    }
  }, []);

  const mapEmployeeMasterOptions = useCallback(
    (rows: ApiEmployeeRow[]) => {
      employeeMasterRecordsRef.current = (rows ?? []).map((row) => ({
        employeeId: row.empid,
        name: row.empname,
        departmentId: departmentNameToIdRef.current.get(row.Department ?? '') ?? null,
        areaId: areaNameToIdRef.current.get(row.Area ?? row.area ?? '') ?? null,
      }));

      refreshEmployeeOptions();
    },
    [refreshEmployeeOptions],
  );

  const mapMasterFilterOptions = useCallback(
    (response: unknown) => {
      const nodes = unwrapMasterNodes(response);
      setCodeRegistry(buildCrewPlanCodeRegistryFromMasters(nodes));

      setDepartmentOptions([
        { label: 'All Departments', value: null },
        ...mapIdOptions(nodes.find((node) => node.key === 'department_master')),
      ]);
      setAreaOptions([
        { label: 'All Areas', value: null },
        ...mapIdOptions(nodes.find((node) => node.key === 'area_master')),
      ]);
      setShiftOptions([
        { label: 'All Shifts', value: null },
        ...mapIdOptions(nodes.find((node) => node.key === 'shift_master')),
      ]);

      buildStatusIdMap(nodes.find((node) => node.key === 'plan_status_master'));
      buildDepartmentAreaMaps(nodes);
      refreshEmployeeOptions();
    },
    [buildDepartmentAreaMaps, buildStatusIdMap, refreshEmployeeOptions],
  );

  const loadEmployeeDetails = useCallback(
    async (detailOverrides: Partial<DashboardFilterParams> = {}) => {
      setEmployeeDetailsSearch('');
      setDetailsFirst(0);
      setDetailLoading(true);

      const requestId = ++detailRequestIdRef.current;

      try {
        const response = await crewPlannerService.getDashboardEmployeeDetails(
          buildApiParams(detailOverrides),
        );

        if (requestId !== detailRequestIdRef.current || !selectedDetailRef.current) {
          return;
        }

        setEmployeeDetails(normalizeEmployeeDetails(response));
      } catch (error) {
        if (requestId !== detailRequestIdRef.current || !selectedDetailRef.current) {
          return;
        }

        setEmployeeDetails([]);
        await showApiError(error, 'Failed to load employee details.');
      } finally {
        if (requestId === detailRequestIdRef.current) {
          setDetailLoading(false);
        }
      }
    },
    [buildApiParams, showApiError],
  );

  const clearEmployeeDetails = useCallback(() => {
    detailRequestIdRef.current += 1;
    setSelectedDetail(null);
    setEmployeeDetails([]);
    setEmployeeDetailsSearch('');
    setDetailLoading(false);
  }, []);

  const reloadSelectedDetails = useCallback((paramOverrides: Partial<DashboardFilterParams> = {}) => {
    const detail = selectedDetailRef.current;
    if (!detail) {
      return;
    }

    if (detail.kind === 'total') {
      void loadEmployeeDetails({ detailType: 'total', ...paramOverrides });
      return;
    }

    void loadEmployeeDetails({
      detailType: 'status',
      statusId: getStatusIdByCode(detail.code),
      statusCode: detail.code,
      ...paramOverrides,
    });
  }, [getStatusIdByCode, loadEmployeeDetails]);

  const loadDashboardSummary = useCallback(async (paramOverrides: Partial<DashboardFilterParams> = {}) => {
    const requestId = ++summaryRequestIdRef.current;
    setLoading(true);

    try {
      const response = await crewPlannerService.getDashboardSummary(buildApiParams(paramOverrides));
      if (requestId !== summaryRequestIdRef.current) {
        return;
      }

      setSummary(response);
      syncDateRangeFromResponse(response);
    } catch (error) {
      if (requestId !== summaryRequestIdRef.current) {
        return;
      }

      setSummary(null);
      await showApiError(error, 'Failed to load dashboard summary.');
    } finally {
      if (requestId === summaryRequestIdRef.current) {
        setLoading(false);
      }
    }
  }, [buildApiParams, showApiError, syncDateRangeFromResponse]);

  const loadFilterDropdowns = useCallback(async () => {
    try {
      const masterResponse = await crewPlannerService.getMasterTree();
      mapMasterFilterOptions(masterResponse);
    } catch {
      toast.warn('Failed to load dashboard filter options.', 'Filters');
    }

    try {
      const employees = await crewPlannerService.getEmployees();
      mapEmployeeMasterOptions(employees);
    } catch {
      toast.warn('Failed to load employee filter list.', 'Filters');
    }
  }, [mapEmployeeMasterOptions, mapMasterFilterOptions, toast]);

  useEffect(() => {
    void loadFilterDropdowns();
    void loadDashboardSummary();
    // Initial load only — filter changes call applyFilters explicitly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const updateCurrentTimeLabel = () => {
      const now = new Date();
      const datePart = now.toLocaleDateString('en-GB', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
      const timePart = now.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      });

      setCurrentTimeLabel(`${datePart} · ${timePart}`);
    };

    updateCurrentTimeLabel();
    const now = new Date();
    const msUntilNextMinute = (60 - now.getSeconds()) * 1000 - now.getMilliseconds();
    let minuteTimer = 0;
    const startTimer = window.setTimeout(() => {
      updateCurrentTimeLabel();
      minuteTimer = window.setInterval(updateCurrentTimeLabel, 60_000);
    }, msUntilNextMinute);

    return () => {
      window.clearTimeout(startTimer);
      window.clearInterval(minuteTimer);
    };
  }, []);

  const statusCards = useMemo(() => summary?.statusCounts ?? [], [summary]);
  const onDuty = useMemo(() => summary?.onDuty ?? null, [summary]);
  const activeShifts = useMemo(() => onDuty?.activeShifts ?? [], [onDuty]);
  const totalEmployees = summary?.totalEmployees ?? 0;

  const employeeProgress = useMemo(() => {
    const totalPlans = summary?.totalPlans ?? 0;
    if (!totalPlans) {
      return 0;
    }

    return Math.min(100, Math.round((totalEmployees / totalPlans) * 100));
  }, [summary?.totalPlans, totalEmployees]);

  const detailTitle = selectedDetail?.label ?? 'Employee Details';
  const hasEmployeeDetails = selectedDetail !== null;

  const applyFilters = useCallback((overrides: Partial<DashboardFilterParams> = {}) => {
    const nextFrom = overrides.fromDate ?? filtersRef.current.fromDate;
    const nextTo = overrides.toDate ?? filtersRef.current.toDate;
    if (!nextFrom || !nextTo || nextTo < nextFrom) {
      toast.warn('To date must be on or after from date.', 'Filters');
      return;
    }

    void loadDashboardSummary(overrides);
    reloadSelectedDetails(overrides);
  }, [loadDashboardSummary, reloadSelectedDetails, toast]);

  const resetFilters = useCallback(() => {
    const today = new Date();
    const todayValue = toDateInputValue(today);
    const cleared = {
      fromDate: todayValue,
      toDate: todayValue,
      departmentId: null as number | null,
      areaId: null as number | null,
      shiftId: null as number | null,
      employeeId: '',
    };

    patchFilters(cleared);
    setFromDate(todayValue);
    setToDate(todayValue);
    setDateRange([today, today]);
    setSelectedDepartmentId(null);
    setSelectedAreaId(null);
    setSelectedShiftId(null);
    setSelectedEmployeeId('');
    clearEmployeeDetails();
    refreshEmployeeOptions();
    void loadDashboardSummary({
      fromDate: todayValue,
      toDate: todayValue,
      departmentId: null,
      areaId: null,
      shiftId: null,
      employeeId: null,
    });
  }, [clearEmployeeDetails, loadDashboardSummary, patchFilters, refreshEmployeeOptions]);

  const onFilterDropdownChange = useCallback(
    (overrides: Partial<DashboardFilterParams> = {}) => {
      patchFilters({
        departmentId:
          overrides.departmentId !== undefined ? overrides.departmentId : filtersRef.current.departmentId,
        areaId: overrides.areaId !== undefined ? overrides.areaId : filtersRef.current.areaId,
        shiftId: overrides.shiftId !== undefined ? overrides.shiftId : filtersRef.current.shiftId,
        employeeId:
          overrides.employeeId !== undefined ? overrides.employeeId ?? '' : filtersRef.current.employeeId,
      });
      refreshEmployeeOptions();
      applyFilters(overrides);
    },
    [applyFilters, patchFilters, refreshEmployeeOptions],
  );

  const onDateRangeChange = useCallback(
    (value: Date | (Date | null)[] | null | undefined) => {
      if (!value) {
        setDateRange(null);
        return;
      }

      const range: (Date | null)[] = Array.isArray(value) ? value : [value, value];
      setDateRange(range);

      const start = range[0];
      const end = range[1];
      if (!start || !end) {
        return;
      }

      const nextFrom = toDateInputValue(start);
      const nextTo = toDateInputValue(end);
      patchFilters({ fromDate: nextFrom, toDate: nextTo });
      setFromDate(nextFrom);
      setToDate(nextTo);

      if (nextTo < nextFrom) {
        toast.warn('To date must be on or after from date.', 'Filters');
        return;
      }

      const dateParams: Pick<DashboardFilterParams, 'fromDate' | 'toDate'> = {
        fromDate: nextFrom,
        toDate: nextTo,
      };

      void loadDashboardSummary(dateParams);
      reloadSelectedDetails(dateParams);
    },
    [loadDashboardSummary, patchFilters, reloadSelectedDetails, toast],
  );

  const onStatusCardClick = useCallback(
    (status: DashboardStatusCount) => {
      const isSelected =
        selectedDetail?.kind === 'status' &&
        selectedDetail.code.toUpperCase() === status.code.toUpperCase();

      if (isSelected) {
        clearEmployeeDetails();
        return;
      }

      const nextDetail: DashboardDetailSelection = {
        kind: 'status',
        code: status.code,
        label: `${status.code} - ${status.name}`,
      };
      setSelectedDetail(nextDetail);
      selectedDetailRef.current = nextDetail;

      void loadEmployeeDetails({
        detailType: 'status',
        statusId: getStatusIdByCode(status.code),
        statusCode: status.code,
      });
    },
    [clearEmployeeDetails, getStatusIdByCode, loadEmployeeDetails, selectedDetail],
  );

  const onTotalEmployeesClick = useCallback(() => {
    if (selectedDetail?.kind === 'total') {
      clearEmployeeDetails();
      return;
    }

    const nextDetail: DashboardDetailSelection = {
      kind: 'total',
      label: 'Total Employees',
    };
    setSelectedDetail(nextDetail);
    selectedDetailRef.current = nextDetail;
    void loadEmployeeDetails({ detailType: 'total' });
  }, [clearEmployeeDetails, loadEmployeeDetails, selectedDetail]);

  const isStatusCardSelected = useCallback(
    (status: DashboardStatusCount) =>
      selectedDetail?.kind === 'status' &&
      selectedDetail.code.toUpperCase() === status.code.toUpperCase(),
    [selectedDetail],
  );

  const isTotalEmployeesSelected = useCallback(
    () => selectedDetail?.kind === 'total',
    [selectedDetail],
  );

  const exportEmployeeDetails = useCallback(() => {
    if (!employeeDetails.length) {
      toast.warn('No employee details available to export.', 'Export');
      return;
    }

    exportDashboardEmployeeDetails(employeeDetails, detailTitle, fromDate, toDate);
    toast.success('Employee details exported successfully.', 'Export');
  }, [detailTitle, employeeDetails, fromDate, toDate, toast]);

  const displayDetailValue = useCallback((value: unknown): string => {
    if (value === null || value === undefined || value === '') {
      return '-';
    }

    return String(value);
  }, []);

  const statusCardTheme = useCallback(
    (status: DashboardStatusCount, index: number): StatusCardTheme =>
      resolveStatusCardTheme(status.code, index, codeRegistry),
    [codeRegistry],
  );

  const statusRingStyle = useCallback(
    (status: DashboardStatusCount, index: number): CSSProperties => {
      const theme = statusCardTheme(status, index);

      return {
        ['--ring-color' as string]: theme.ring,
        ['--track-color' as string]: theme.track,
        ['--text-color' as string]: theme.text,
      };
    },
    [statusCardTheme],
  );

  const statusGraphStyle = useCallback(
    (status: DashboardStatusCount, index: number): CSSProperties => {
      const theme = statusCardTheme(status, index);
      const percentage = Math.max(0, Math.min(100, Number(status.percentage) || 0));

      return {
        background: `conic-gradient(${theme.text} ${percentage}%, #e7edf4 0)`,
      };
    },
    [statusCardTheme],
  );

  const shiftChipStyle = useCallback(
    (shift: DashboardActiveShift, index: number): CSSProperties => {
      const theme = resolveStatusCardTheme(shift.shiftCode, index, codeRegistry);

      return {
        ['--shift-color' as string]: theme.ring,
        ['--shift-track' as string]: theme.track,
        ['--shift-text' as string]: theme.text,
      };
    },
    [codeRegistry],
  );

  const formatShiftTimeRange = useCallback((shift: DashboardActiveShift): string => {
    const start = formatTimeLabel(shift.shiftStartTime);
    const end = formatTimeLabel(shift.shiftEndTime);

    if (start && end) {
      return `${start} - ${end}`;
    }

    return start || end || '';
  }, []);

  return {
    loading,
    detailLoading,
    summary,
    employeeDetails,
    detailsFirst,
    setDetailsFirst,
    selectedDetail,
    currentTimeLabel,
    dateRange,
    fromDate,
    toDate,
    selectedDepartmentId,
    setSelectedDepartmentId,
    selectedAreaId,
    setSelectedAreaId,
    selectedShiftId,
    setSelectedShiftId,
    selectedEmployeeId,
    setSelectedEmployeeId,
    employeeDetailsSearch,
    setEmployeeDetailsSearch,
    globalFilterFields: GLOBAL_FILTER_FIELDS,
    departmentOptions,
    areaOptions,
    shiftOptions,
    employeeOptions,
    statusCards,
    onDuty,
    activeShifts,
    totalEmployees,
    employeeProgress,
    detailTitle,
    hasEmployeeDetails,
    applyFilters,
    resetFilters,
    onFilterDropdownChange,
    onDateRangeChange,
    onStatusCardClick,
    onTotalEmployeesClick,
    isStatusCardSelected,
    isTotalEmployeesSelected,
    exportEmployeeDetails,
    displayDetailValue,
    statusRingStyle,
    statusGraphStyle,
    shiftChipStyle,
    formatShiftTimeRange,
  };
}
