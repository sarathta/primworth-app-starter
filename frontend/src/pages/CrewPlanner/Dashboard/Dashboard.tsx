import { useEffect, useRef, useState } from 'react';
import { Button } from 'primereact/button';
import { Calendar } from 'primereact/calendar';
import { Column } from 'primereact/column';
import { DataTable } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Dropdown, type DropdownChangeEvent } from 'primereact/dropdown';
import type { DashboardActiveShift, DashboardStatusCount } from '@/types/crewPlanner.types';
import { useCrewDashboard } from './useCrewDashboard';

export default function Dashboard() {
  const {
    loading,
    detailLoading,
    summary,
    employeeDetails,
    detailsFirst,
    setDetailsFirst,
    currentTimeLabel,
    dateRange,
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
    globalFilterFields,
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
  } = useCrewDashboard();
  const shiftsScrollRef = useRef<HTMLDivElement>(null);
  const [shiftsOpen, setShiftsOpen] = useState(false);
  const [canScrollShiftsLeft, setCanScrollShiftsLeft] = useState(false);
  const [canScrollShiftsRight, setCanScrollShiftsRight] = useState(false);

  useEffect(() => {
    const scroller = shiftsScrollRef.current;
    if (!scroller) {
      return;
    }

    const updateScroll = () => {
      setCanScrollShiftsLeft(scroller.scrollLeft > 4);
      setCanScrollShiftsRight(scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 4);
    };

    updateScroll();
    scroller.addEventListener('scroll', updateScroll, { passive: true });
    const observer = new ResizeObserver(updateScroll);
    observer.observe(scroller);
    return () => {
      scroller.removeEventListener('scroll', updateScroll);
      observer.disconnect();
    };
  }, [activeShifts]);

  const scrollShifts = (direction: -1 | 1) => {
    shiftsScrollRef.current?.scrollBy({ left: direction * 196, behavior: 'smooth' });
  };

  const renderShiftChip = (shift: DashboardActiveShift, index: number, detailed = false) => (
    <div
      key={shift.shiftId}
      className={`on-duty-shift${detailed ? ' on-duty-shift--detail' : ''}`}
      style={shiftChipStyle(shift, index)}
      title={`${shift.shiftName} · ${formatShiftTimeRange(shift)}`}
    >
      <span className="on-duty-shift-badge">{shift.shiftCode}</span>
      <span className="on-duty-shift-info">
        <span className="on-duty-shift-name">{shift.shiftName}</span>
        <span className="on-duty-shift-time">{formatShiftTimeRange(shift)}</span>
      </span>
      <span className="on-duty-shift-count">
        <strong>{shift.onDutyCount}</strong>
        <small>on duty</small>
      </span>
    </div>
  );

  return (
    <section className="dashboard-screen">
      <header className="page-header">
        <div className="page-header__icon">
          <i className="pi pi-chart-bar" />
        </div>
        <div className="page-header__text">
          <h1>Crew Dashboard</h1>
          <p>Track crew availability, shift status, and employee coverage.</p>
        </div>
        {onDuty ? (
          <div className="page-header__actions dashboard-duty-actions">
            <div className="on-duty-banner on-duty-banner--header">
              <div className="on-duty-meta">
                <span className="on-duty-title">
                  <i className="pi pi-clock" />
                  On Duty Now
                </span>
                <span className="on-duty-datetime">{currentTimeLabel}</span>
              </div>

              <div className="on-duty-shifts">
                {activeShifts.length ? (
                  <>
                    {canScrollShiftsLeft || canScrollShiftsRight ? (
                      <button
                        type="button"
                        className="on-duty-scroll"
                        aria-label="Scroll shifts left"
                        disabled={!canScrollShiftsLeft}
                        onClick={() => scrollShifts(-1)}
                      >
                        <i className="pi pi-chevron-left" />
                      </button>
                    ) : null}
                    <div
                      ref={shiftsScrollRef}
                      className="on-duty-shifts-scroll"
                      role="region"
                      aria-label="Current shifts"
                    >
                      {activeShifts.map((shift, index) => renderShiftChip(shift, index))}
                    </div>
                    {canScrollShiftsLeft || canScrollShiftsRight ? (
                      <button
                        type="button"
                        className="on-duty-scroll"
                        aria-label="Scroll shifts right"
                        disabled={!canScrollShiftsRight}
                        onClick={() => scrollShifts(1)}
                      >
                        <i className="pi pi-chevron-right" />
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="on-duty-view-all"
                      title="View all current shifts"
                      aria-label={`View all ${activeShifts.length} current shifts`}
                      onClick={() => setShiftsOpen(true)}
                    >
                      <i className="pi pi-eye" />
                    </button>
                  </>
                ) : (
                  <span className="on-duty-empty">No active shifts right now.</span>
                )}
              </div>

              <div className="on-duty-total">
                <span className="on-duty-total-count">{onDuty.totalOnDutyCount}</span>
                <span className="on-duty-total-label">Total On Duty</span>
              </div>
            </div>
          </div>
        ) : null}
      </header>

      <Dialog
        visible={shiftsOpen}
        onHide={() => setShiftsOpen(false)}
        modal
        draggable={false}
        dismissableMask
        className="app-dialog on-duty-shifts-dialog"
        header={
          <div className="on-duty-dialog-heading">
            <span>Current on duty shifts</span>
            <small>{currentTimeLabel}</small>
          </div>
        }
        style={{ width: 'min(52rem, 94vw)' }}
      >
        <div className="on-duty-dialog-summary">
          <span>
            {activeShifts.length} active {activeShifts.length === 1 ? 'shift' : 'shifts'}
          </span>
          <strong>{onDuty?.totalOnDutyCount ?? 0} on duty</strong>
        </div>
        <div className="on-duty-dialog-grid">
          {activeShifts.map((shift, index) => renderShiftChip(shift, index, true))}
        </div>
      </Dialog>

      <section className="panel filters-panel">
        <div className="panel-header">
          <h2>
            <i className="pi pi-filter" />
            Dashboard Filters
          </h2>
          <Button
            label="Reset"
            icon="pi pi-refresh"
            severity="secondary"
            outlined
            size="small"
            onClick={resetFilters}
          />
        </div>

        <div className="filters-grid app-icon-fields">
          <label className="date-range-field">
            <span>
              Date Range <span className="req">*</span>
            </span>
            <div className="icon-field">
              <span className="icon-field__icon">
                <i className="pi pi-calendar" />
              </span>
              <Calendar
                value={dateRange}
                onChange={(event) => onDateRangeChange(event.value ?? null)}
                selectionMode="range"
                readOnlyInput
                dateFormat="dd M yy"
                appendTo={document.body}
                placeholder="Select date range"
              />
            </div>
          </label>

          <label>
            <span>Shift</span>
            <div className="icon-field">
              <span className="icon-field__icon">
                <i className="pi pi-clock" />
              </span>
              <Dropdown
                options={shiftOptions}
                optionLabel="label"
                optionValue="value"
                value={selectedShiftId}
                onChange={(event: DropdownChangeEvent) => {
                  const next = event.value as number | null;
                  setSelectedShiftId(next);
                  onFilterDropdownChange({ shiftId: next });
                }}
                filter
                filterBy="label"
                resetFilterOnHide
                filterPlaceholder="Search shift..."
                appendTo={document.body}
              />
            </div>
          </label>

          <label>
            <span>Department</span>
            <div className="icon-field">
              <span className="icon-field__icon">
                <i className="pi pi-building" />
              </span>
              <Dropdown
                options={departmentOptions}
                optionLabel="label"
                optionValue="value"
                value={selectedDepartmentId}
                onChange={(event: DropdownChangeEvent) => {
                  const next = event.value as number | null;
                  setSelectedDepartmentId(next);
                  onFilterDropdownChange({ departmentId: next });
                }}
                filter
                filterBy="label"
                resetFilterOnHide
                filterPlaceholder="Search department..."
                appendTo={document.body}
              />
            </div>
          </label>

          <label>
            <span>Area</span>
            <div className="icon-field">
              <span className="icon-field__icon">
                <i className="pi pi-map-marker" />
              </span>
              <Dropdown
                options={areaOptions}
                optionLabel="label"
                optionValue="value"
                value={selectedAreaId}
                onChange={(event: DropdownChangeEvent) => {
                  const next = event.value as number | null;
                  setSelectedAreaId(next);
                  onFilterDropdownChange({ areaId: next });
                }}
                filter
                filterBy="label"
                resetFilterOnHide
                filterPlaceholder="Search area..."
                appendTo={document.body}
              />
            </div>
          </label>

          <label>
            <span>Employee</span>
            <div className="icon-field">
              <span className="icon-field__icon">
                <i className="pi pi-user" />
              </span>
              <Dropdown
                options={employeeOptions}
                optionLabel="label"
                optionValue="value"
                value={selectedEmployeeId}
                onChange={(event: DropdownChangeEvent) => {
                  const next = (event.value as string) ?? '';
                  setSelectedEmployeeId(next);
                  onFilterDropdownChange({ employeeId: next || null });
                }}
                placeholder="All Employees"
                filter
                filterBy="label"
                resetFilterOnHide
                filterPlaceholder="Search employee..."
                appendTo={document.body}
              />
            </div>
          </label>
        </div>
      </section>

      <section className={`summary-section${loading ? ' loading' : ''}`}>
        {loading && !summary ? (
          <div className="summary-loading">Loading dashboard summary...</div>
        ) : statusCards.length ? (
          <div className="summary-grid">
            {statusCards.map((status: DashboardStatusCount, index: number) => (
              <button
                key={status.code}
                type="button"
                className={`summary-card status-card${isStatusCardSelected(status) ? ' selected' : ''}`}
                style={statusRingStyle(status, index)}
                onClick={() => onStatusCardClick(status)}
                title={`View ${status.name} employee details`}
              >
                <div className="status-ring" style={statusGraphStyle(status, index)}>
                  <div className="status-ring-inner">
                    <span>{status.code}</span>
                  </div>
                </div>
                <div className="summary-content">
                  <span className="summary-label">
                    {status.code} - {status.name}
                  </span>
                  <strong className="summary-count">{status.count}</strong>
                  <span className="summary-percent">
                    {status.percentage.toLocaleString(undefined, {
                      minimumFractionDigits: 0,
                      maximumFractionDigits: 1,
                    })}
                    %
                  </span>
                </div>
              </button>
            ))}

            <button
              type="button"
              className={`summary-card employees-card${isTotalEmployeesSelected() ? ' selected' : ''}`}
              onClick={onTotalEmployeesClick}
              title="View total employee details"
            >
              <div className="employees-icon">
                <i className="pi pi-users" />
              </div>
              <div className="summary-content">
                <span className="summary-label">Total Employees</span>
                <strong className="summary-count">{totalEmployees}</strong>
                <div className="employees-progress">
                  <span style={{ width: `${employeeProgress}%` }} />
                </div>
              </div>
            </button>
          </div>
        ) : (
          <div className="summary-empty">No dashboard data found for the selected filters.</div>
        )}
      </section>

      {hasEmployeeDetails ? (
        <section className="panel details-panel">
          <div className="panel-header">
            <div className="panel-title">
              <h2>Employee Details - {detailTitle}</h2>
              <span className="search-box">
                <i className="pi pi-search" />
                <input
                  type="text"
                  placeholder="Search employee..."
                  value={employeeDetailsSearch}
                  onChange={(event) => setEmployeeDetailsSearch(event.target.value)}
                />
              </span>
            </div>
            <div className="toolbar-actions">
              <Button
                className="toolbar-icon"
                icon="pi pi-file-excel"
                severity="secondary"
                outlined
                size="small"
                aria-label="Export"
                tooltip="Export"
                tooltipOptions={{ position: 'top', appendTo: document.body }}
                disabled={!employeeDetails.length || detailLoading}
                onClick={exportEmployeeDetails}
              />
            </div>
          </div>

          <div className="details-table-wrap">
            <DataTable
              value={employeeDetails}
              globalFilter={employeeDetailsSearch}
              globalFilterFields={[...globalFilterFields]}
              className="details-table"
              loading={detailLoading}
              paginator={employeeDetails.length > 10}
              first={detailsFirst}
              onPage={(event) => setDetailsFirst(event.first ?? 0)}
              rows={10}
              scrollable
              scrollHeight="flex"
              tableStyle={{ minWidth: '64rem' }}
              showGridlines
              emptyMessage="No employee details found for the selected tab."
            >
              <Column
                header="#"
                body={(_, options) => (options.rowIndex ?? 0) + 1}
                style={{ width: '3rem' }}
              />
              <Column
                field="employeeId"
                header="Employee ID"
                body={(row) => displayDetailValue(row.employeeId)}
              />
              <Column
                field="employeeName"
                header="Employee Name"
                body={(row) => displayDetailValue(row.employeeName)}
              />
              <Column
                field="department"
                header="Department"
                body={(row) => displayDetailValue(row.department)}
              />
              <Column field="area" header="Area" body={(row) => displayDetailValue(row.area)} />
              <Column
                field="designation"
                header="Designation"
                body={(row) => displayDetailValue(row.designation)}
              />
              <Column
                field="mobileNo"
                header="Mobile Number"
                body={(row) => displayDetailValue(row.mobileNo)}
              />
              <Column
                field="planDate"
                header="Plan Date"
                body={(row) => displayDetailValue(row.planDate)}
              />
              <Column
                header="Status"
                body={(row) => displayDetailValue(row.statusName || row.statusCode)}
              />
              <Column
                field="shiftName"
                header="Shift"
                body={(row) => displayDetailValue(row.shiftName)}
              />
            </DataTable>
          </div>
        </section>
      ) : null}
    </section>
  );
}
