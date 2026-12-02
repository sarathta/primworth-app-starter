import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { ColumnGroup } from 'primereact/columngroup';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { DataTable } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Dropdown, type DropdownChangeEvent } from 'primereact/dropdown';
import { Row } from 'primereact/row';
import { CONFIRM_MESSAGES } from '@/constants/confirmation-messages.constant';
import { useAppToast } from '@/hooks/useAppToast';
import type { CrewPlanDayColumn, CrewPlanRow, RosterWeekGroup } from '@/types/crewPlanner.types';
import { matchCrewPlanCodes } from '@/utils/crewPlanner/crewPlannerCode.util';
import { useCrewPlanner } from './useCrewPlanner';

interface DayCodeSearch {
  employeeId: string;
  dayIndex: number;
  query: string;
  highlight: number;
}

function getDayWeekContext(
  rosterWeekGroups: RosterWeekGroup[],
  dayIndex: number,
): { week: RosterWeekGroup; dayOffset: number; day: CrewPlanDayColumn } | null {
  for (const week of rosterWeekGroups) {
    if (dayIndex >= week.startIndex && dayIndex < week.startIndex + week.days.length) {
      const dayOffset = dayIndex - week.startIndex;
      return { week, dayOffset, day: week.days[dayOffset] };
    }
  }

  return null;
}

export default function CrewPlanner() {
  const toast = useAppToast();
  const {
    uploadFileInputRef,
    rosterDays,
    rosterWeekGroups,
    filteredPlanRows,
    displayPlanRows,
    tableFirst,
    setTableFirst,
    loading,
    saving,
    rosterPageSize,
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
    resetFilters,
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
  } = useCrewPlanner(toast);

  const [legendExpanded, setLegendExpanded] = useState(true);
  const [dayCodeSearch, setDayCodeSearch] = useState<DayCodeSearch | null>(null);
  const activeChipRef = useRef<HTMLButtonElement | null>(null);
  const [codeMenuPosition, setCodeMenuPosition] = useState<{
    top: number;
    left: number;
    maxHeight: number;
  } | null>(null);

  const codeMatches = useMemo(
    () => (dayCodeSearch?.query ? matchCrewPlanCodes(dayCodeSearch.query, shiftLegend) : []),
    [dayCodeSearch?.query, shiftLegend],
  );
  const rosterRows = useMemo(() => {
    if (!dayCodeSearch?.query) {
      return displayPlanRows;
    }

    return displayPlanRows.map((row) =>
      row.employeeId === dayCodeSearch.employeeId
        ? {
            ...row,
            codeSearch: `${dayCodeSearch.dayIndex}:${dayCodeSearch.query}:${dayCodeSearch.highlight}`,
          }
        : row,
    );
  }, [dayCodeSearch, displayPlanRows]);
  const activeMatchIndex = dayCodeSearch
    ? Math.min(dayCodeSearch.highlight, Math.max(codeMatches.length - 1, 0))
    : 0;

  useEffect(() => {
    setDayCodeSearch(null);
  }, [editingEmployeeId]);

  useEffect(() => {
    if (!dayCodeSearch?.query) {
      setCodeMenuPosition(null);
      return;
    }

    const updatePosition = () => {
      const chip = activeChipRef.current;
      if (!chip) {
        return;
      }

      const rect = chip.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const openAbove = spaceBelow < 180 && rect.top > spaceBelow;
      const maxHeight = Math.max(120, Math.min(280, openAbove ? rect.top - 12 : spaceBelow - 12));
      setCodeMenuPosition({
        top: openAbove ? Math.max(8, rect.top - maxHeight - 6) : rect.bottom + 6,
        left: Math.min(Math.max(8, rect.left), window.innerWidth - 236),
        maxHeight,
      });
    };

    updatePosition();
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);
    return () => {
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [dayCodeSearch?.employeeId, dayCodeSearch?.dayIndex, dayCodeSearch?.query]);

  useEffect(() => {
    if (!dayCodeSearch?.query) {
      return;
    }

    document.getElementById(`day-code-option-${activeMatchIndex}`)?.scrollIntoView({ block: 'nearest' });
  }, [activeMatchIndex, dayCodeSearch?.query]);

  const applySearchedCode = (row: CrewPlanRow, dayIndex: number, code: string) => {
    setAssignmentCode(row, dayIndex, code);
    setDayCodeSearch((current) =>
      current && current.employeeId === row.employeeId && current.dayIndex === dayIndex
        ? { ...current, query: '', highlight: 0 }
        : current,
    );
  };

  const headerColumnGroup = useMemo(
    () => (
      <ColumnGroup>
        <Row>
          <Column
            header="Employee ID"
            rowSpan={2}
            headerClassName="sticky-col employee-id-col"
          />
          <Column
            header="Employee Name"
            rowSpan={2}
            headerClassName="sticky-col employee-name-col"
          />
          {rosterWeekGroups.map((week) => (
            <Column
              key={`week-${week.weekNo}`}
              header={<span className="week-group-label">{week.label}</span>}
              colSpan={week.days.length}
              headerClassName={`week-group-header${week.isCurrentWeek ? ' current-week' : ''}`}
            />
          ))}
          {summaryColumns.map((summary, index) => (
            <Column
              key={summary.key}
              header={summary.key}
              rowSpan={2}
              headerClassName={`summary-col sticky-col sticky-right${index === 0 ? ' summary-edge' : ''}`}
              style={{
                right: `${6.5 + (summaryColumns.length - 1 - index) * 2.5}rem`,
              }}
            />
          ))}
          <Column
            header="Actions"
            rowSpan={2}
            headerClassName="actions-col sticky-col sticky-right"
          />
        </Row>
        <Row>
          {rosterWeekGroups.flatMap((week) =>
            week.days.map((day, dayOffset) => (
              <Column
                key={day.date}
                header={
                  <>
                    <span>{day.dayName}</span>
                    <small>{String(day.day).padStart(2, '0')}</small>
                  </>
                }
                headerClassName={`day-header${week.isCurrentWeek ? ' current-week' : ''}${
                  dayOffset === week.days.length - 1 ? ' week-end-col' : ''
                }`}
              />
            )),
          )}
        </Row>
      </ColumnGroup>
    ),
    [rosterWeekGroups, summaryColumns],
  );

  const deletePlanRow = (row: CrewPlanRow) => {
    confirmDialog({
      header: 'Delete Confirmation',
      message: CONFIRM_MESSAGES.deleteItem(`${row.employeeId} - ${row.name} crew plan`),
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Delete',
      rejectLabel: 'Cancel',
      acceptClassName: 'p-button-danger',
      accept: () => {
        void submitDeletePlanRow(row);
      },
    });
  };

  const getPlanCellClassName = (row: CrewPlanRow, dayIndex: number) => {
    const context = getDayWeekContext(rosterWeekGroups, dayIndex);
    const day = rosterDays[dayIndex];
    const editing = isEditing(row);

    return [
      'plan-cell',
      context?.week.weekNo && context.week.weekNo % 2 === 0 ? 'week-band' : '',
      context?.week.isCurrentWeek ? 'current-week' : '',
      context && context.dayOffset === context.week.days.length - 1 ? 'week-end-col' : '',
      editing && day && !isDayEditable(day) ? 'locked-day' : '',
    ]
      .filter(Boolean)
      .join(' ');
  };

  const renderPlanCell = (row: CrewPlanRow, dayIndex: number) => {
    const day = rosterDays[dayIndex];
    const assignmentCode =
      isEditing(row) && editDraft ? editDraft.assignments[dayIndex] : row.assignments[dayIndex];
    const chipStyle = getChipStyle(assignmentCode);
    const editing = isEditing(row);
    const editable = editing && day ? isDayEditable(day) : false;
    const isSearchTarget =
      dayCodeSearch?.employeeId === row.employeeId && dayCodeSearch.dayIndex === dayIndex;
    const typedQuery = isSearchTarget ? dayCodeSearch.query : '';

    const onChipKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
      if (!editable) {
        return;
      }

      activeChipRef.current = event.currentTarget;

      if (event.key === 'Escape') {
        if (typedQuery) {
          event.preventDefault();
          setDayCodeSearch((current) => (current ? { ...current, query: '', highlight: 0 } : current));
        }
        return;
      }

      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        if (!typedQuery || codeMatches.length === 0) {
          return;
        }

        event.preventDefault();
        const nextIndex =
          event.key === 'ArrowDown'
            ? Math.min(activeMatchIndex + 1, codeMatches.length - 1)
            : Math.max(activeMatchIndex - 1, 0);
        setDayCodeSearch((current) => (current ? { ...current, highlight: nextIndex } : current));
        return;
      }

      if (event.key === 'Enter') {
        event.preventDefault();
        const selected = typedQuery ? codeMatches[activeMatchIndex] : undefined;
        if (selected) {
          applySearchedCode(row, dayIndex, selected.code);
        }
        return;
      }

      if (event.key === 'Backspace') {
        if (!typedQuery) {
          return;
        }

        event.preventDefault();
        setDayCodeSearch((current) =>
          current ? { ...current, query: current.query.slice(0, -1), highlight: 0 } : current,
        );
        return;
      }

      if (event.key === ' ' && typedQuery) {
        event.preventDefault();
        return;
      }

      if (/^[A-Za-z0-9_-]$/.test(event.key)) {
        event.preventDefault();
        const typedKey = event.key.toUpperCase();
        setDayCodeSearch((current) => {
          const sameCell = current?.employeeId === row.employeeId && current.dayIndex === dayIndex;
          const nextQuery = `${sameCell ? current.query : ''}${typedKey}`.slice(0, 16);
          return {
            employeeId: row.employeeId,
            dayIndex,
            query: nextQuery,
            highlight: 0,
          };
        });
      }
    };

    return (
      <button
        ref={isSearchTarget ? activeChipRef : undefined}
        type="button"
        className={[
          'shift-chip',
          editable ? 'editable' : '',
          editing && !editable ? 'locked' : '',
          typedQuery ? 'searching' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        style={
          {
            background: chipStyle.background,
            color: chipStyle.color,
            borderColor: chipStyle.borderColor,
          } as CSSProperties
        }
        tabIndex={editable ? 0 : -1}
        aria-expanded={Boolean(typedQuery)}
        aria-activedescendant={typedQuery ? `day-code-option-${activeMatchIndex}` : undefined}
        onFocus={(event) => {
          if (!editable) {
            return;
          }

          activeChipRef.current = event.currentTarget;
          setDayCodeSearch((current) =>
            current?.employeeId === row.employeeId && current.dayIndex === dayIndex
              ? current
              : { employeeId: row.employeeId, dayIndex, query: '', highlight: 0 },
          );
        }}
        onBlur={() => {
          window.setTimeout(() => {
            if (document.activeElement === activeChipRef.current) {
              return;
            }

            setDayCodeSearch((current) =>
              current?.employeeId === row.employeeId && current.dayIndex === dayIndex ? null : current,
            );
          }, 0);
        }}
        onKeyDown={onChipKeyDown}
        onClick={() => {
          if (typedQuery) {
            setDayCodeSearch((current) => (current ? { ...current, query: '', highlight: 0 } : current));
            return;
          }

          toggleAssignment(row, dayIndex);
        }}
        title={
          editing && !editable
            ? 'Past dates cannot be edited'
            : editing
              ? 'Click to cycle. Type a shift or status code, then press Enter.'
              : 'Click edit to change shift'
        }
      >
        {typedQuery || displayShiftCode(assignmentCode)}
      </button>
    );
  };

  return (
    <>
      <ConfirmDialog />
      {dayCodeSearch?.query && codeMenuPosition
        ? createPortal(
            <div
              className="day-code-menu"
              role="listbox"
              aria-label="Matching shifts and statuses"
              style={{
                top: codeMenuPosition.top,
                left: codeMenuPosition.left,
                maxHeight: codeMenuPosition.maxHeight,
              }}
            >
              <div className="day-code-menu__query">{dayCodeSearch.query}</div>
              {codeMatches.length === 0 ? (
                <p className="day-code-menu__empty">No matching shift or status</p>
              ) : (
                codeMatches.map((item, index) => (
                  <button
                    key={`${item.kind}-${item.code}`}
                    id={`day-code-option-${index}`}
                    type="button"
                    role="option"
                    aria-selected={index === activeMatchIndex}
                    className={index === activeMatchIndex ? 'is-active' : ''}
                    onMouseDown={(event) => {
                      event.preventDefault();
                      const row = filteredPlanRows.find(
                        (planRow) => planRow.employeeId === dayCodeSearch.employeeId,
                      );
                      if (row) {
                        applySearchedCode(row, dayCodeSearch.dayIndex, item.code);
                      }
                    }}
                  >
                    <b
                      style={{
                        background: item.style.background,
                        color: item.style.color,
                        borderColor: item.style.borderColor,
                      }}
                    >
                      {item.code}
                    </b>
                    <span>{item.label}</span>
                    <small>{item.kind === 'shift' ? 'Shift' : 'Status'}</small>
                  </button>
                ))
              )}
            </div>,
            document.body,
          )
        : null}

      <section className="planner-screen">
        <header className="page-header">
          <div className="page-header__icon">
            <i className="pi pi-calendar-plus" />
          </div>
          <div className="page-header__text">
            <h1>Crew Planner</h1>
            <p>Plan crew assignments by month, department, area, and employee.</p>
          </div>
          <div className="page-header__actions">
            <div
              className="emp-count-tab"
              title="Employees currently loaded in the crew plan after filters"
            >
              <span className="emp-count-tab__icon">
                <i className="pi pi-users" />
              </span>
              <div className="emp-count-tab__meta">
                <span className="emp-count-tab__label">Employees</span>
                <strong className="emp-count-tab__value">
                  {loading ? '…' : filteredPlanRows.length.toLocaleString()}
                </strong>
              </div>
            </div>
          </div>
        </header>

        <section className="panel filters-panel">
          <div className="panel-header">
            <h2>
              <i className="pi pi-filter" />
              Filters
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
            <label>
              <span>Select Month</span>
              <div className="icon-field">
                <span className="icon-field__icon">
                  <i className="pi pi-calendar" />
                </span>
                <input
                  type="month"
                  value={filterMonthValue}
                  onChange={(event) => onFilterMonthChange(event.target.value)}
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
                  value={selectedDepartment}
                  onChange={(event: DropdownChangeEvent) => setSelectedDepartment(event.value as string)}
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
                  value={selectedArea}
                  onChange={(event: DropdownChangeEvent) => setSelectedArea(event.value as string)}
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
                  value={selectedEmployee}
                  onChange={(event: DropdownChangeEvent) => setSelectedEmployee(event.value as string)}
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

        <section className="panel roster-panel">
          <div className="panel-header">
            <div className="panel-title">
              <h2>Crew Plan (Employee wise)</h2>
              <span className="search-box">
                <i className="pi pi-search" />
                <input
                  type="text"
                  placeholder="Search employee..."
                  value={crewPlanSearch}
                  onChange={(event) => setCrewPlanSearch(event.target.value)}
                />
              </span>
            </div>
            <div className="toolbar-actions">
              <Button
                className="toolbar-icon"
                icon="pi pi-download"
                severity="secondary"
                outlined
                size="small"
                aria-label="Download template"
                tooltip="Download template"
                tooltipOptions={{ position: 'top', appendTo: document.body }}
                onClick={downloadBulkUploadTemplate}
              />
              <Button
                className="toolbar-icon"
                icon="pi pi-upload"
                severity="secondary"
                outlined
                size="small"
                aria-label="Bulk upload"
                tooltip="Bulk upload"
                tooltipOptions={{ position: 'top', appendTo: document.body }}
                onClick={openBulkUploadDialog}
              />
              <Button
                className="toolbar-icon"
                icon="pi pi-file-excel"
                severity="secondary"
                outlined
                size="small"
                aria-label="Export"
                tooltip="Export"
                tooltipOptions={{ position: 'top', appendTo: document.body }}
                onClick={exportCrewPlan}
              />
            </div>
          </div>

          <div className="roster-table-wrap">
            <DataTable
              value={rosterRows}
              className="roster-table"
              headerColumnGroup={headerColumnGroup}
              lazy
              paginator={filteredPlanRows.length > rosterPageSize}
              first={tableFirst}
              onPage={(event) => setTableFirst(event.first ?? 0)}
              rows={rosterPageSize}
              totalRecords={filteredPlanRows.length}
              loading={loading}
              tableStyle={{ minWidth: `${tableMinWidthRem}rem` }}
              showGridlines
              emptyMessage="No crew plan data found."
              dataKey="employeeId"
            >
              <Column
                className="sticky-col employee-id-col"
                body={(row: CrewPlanRow) => (
                  <button
                    type="button"
                    className="employee-id-link"
                    onClick={() => openEmployeeDetailDialog(row)}
                    title={`View ${row.name} details`}
                  >
                    {row.employeeId}
                  </button>
                )}
              />
              <Column
                field="name"
                className="sticky-col employee-name-col"
                body={(row: CrewPlanRow) => row.name}
              />
              {rosterDays.map((day, dayIndex) => (
                <Column
                  key={day.date}
                  body={(row: CrewPlanRow) => renderPlanCell(row, dayIndex)}
                  bodyClassName={(row: CrewPlanRow) => getPlanCellClassName(row, dayIndex)}
                />
              ))}
              {summaryColumns.map((summary, index) => (
                <Column
                  key={summary.key}
                  className={`summary-col sticky-col sticky-right${index === 0 ? ' summary-edge' : ''}`}
                  style={{
                    right: `${6.5 + (summaryColumns.length - 1 - index) * 2.5}rem`,
                  }}
                  body={(row: CrewPlanRow) =>
                    isEditing(row) ? countDraftRow(summary.codes) : countRow(row, summary.codes)
                  }
                />
              ))}
              <Column
                className="actions actions-col sticky-col sticky-right"
                body={(row: CrewPlanRow) =>
                  isEditing(row) ? (
                    <>
                      <button
                        type="button"
                        className="icon-action save"
                        disabled={saving}
                        onClick={() => void saveInlineEdit()}
                      >
                        <i className={saving ? 'pi pi-spin pi-spinner' : 'pi pi-check'} />
                      </button>
                      <button
                        type="button"
                        className="icon-action cancel"
                        disabled={saving}
                        onClick={cancelInlineEdit}
                      >
                        <i className="pi pi-times" />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className={`icon-action edit${canEditRow() ? '' : ' disabled'}`}
                        disabled={!canEditRow() || saving}
                        title={
                          canEditRow()
                            ? 'Edit crew plan'
                            : 'Editing is only allowed from today onward'
                        }
                        onClick={() => startInlineEdit(row)}
                      >
                        <i className="pi pi-pen-to-square" />
                      </button>
                      <button
                        type="button"
                        className="icon-action delete"
                        onClick={() => deletePlanRow(row)}
                      >
                        <i className="pi pi-trash" />
                      </button>
                    </>
                  )
                }
              />
            </DataTable>
          </div>

          <div className={`legend${legendExpanded ? '' : ' is-collapsed'}`}>
            <button
              type="button"
              className="legend-toggle"
              aria-expanded={legendExpanded}
              onClick={() => setLegendExpanded((current) => !current)}
            >
              <i className={`pi ${legendExpanded ? 'pi-chevron-down' : 'pi-chevron-right'}`} />
              <span>Shifts and status</span>
              <small>{legendExpanded ? 'Collapse' : 'Expand'}</small>
            </button>
            {legendExpanded ? (
              <>
            {editingEmployeeId ? (
              <p className="legend-hint">
                Click a day to cycle the code. Focus a day and type a shift or status, then press Enter.
              </p>
            ) : null}
            <div className="legend-group">
              <span className="legend-group__label">Shifts</span>
              <div className="legend-group__items">
                {shiftLegend
                  .filter((item) => item.kind === 'shift')
                  .map((item) => (
                    <span key={item.code} className="legend-item" title={item.label}>
                      <b
                        style={{
                          background: item.style.background,
                          color: item.style.color,
                          borderColor: item.style.borderColor,
                        }}
                      >
                        {item.code}
                      </b>
                      {item.label}
                    </span>
                  ))}
              </div>
            </div>
            <div className="legend-group">
              <span className="legend-group__label">Status</span>
              <div className="legend-group__items">
                {shiftLegend
                  .filter((item) => item.kind === 'status')
                  .map((item) => (
                    <span key={item.code} className="legend-item" title={item.label}>
                      <b
                        style={{
                          background: item.style.background,
                          color: item.style.color,
                          borderColor: item.style.borderColor,
                        }}
                      >
                        {item.code}
                      </b>
                      {item.label}
                    </span>
                  ))}
              </div>
            </div>
              </>
            ) : null}
          </div>
        </section>

        <Dialog
          visible={uploadDialogVisible}
          modal
          draggable={false}
          style={{ width: '460px' }}
          className="app-dialog"
          header="Bulk Upload Crew Plan"
          onShow={onUploadDialogShow}
          onHide={onUploadDialogHide}
          footer={
            <>
              <Button
                label="Cancel"
                severity="secondary"
                outlined
                onClick={() => setUploadDialogVisible(false)}
              />
              <Button
                label="Upload"
                icon="pi pi-upload"
                severity="success"
                loading={uploading}
                disabled={!selectedUploadFile || uploading}
                onClick={() => void importUploadFile()}
              />
            </>
          }
        >
          <div className="upload-box">
            <i className="pi pi-file-excel" />
            <h3>Upload Excel File</h3>
            <p>Select an Excel file with employee-wise crew plan data.</p>
            {uploadDialogVisible ? (
              <label className="file-picker">
                <input
                  ref={uploadFileInputRef}
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={(event) => handleUploadChange(event.target.files?.[0] ?? null)}
                />
                <span>{selectedUploadFileName || 'Choose Excel File'}</span>
              </label>
            ) : null}
          </div>

          {uploadErrorMessage || uploadWarnings.length ? (
            <div className="upload-warning-box" role="alert">
              {uploadErrorMessage ? <p className="upload-warning-title">{uploadErrorMessage}</p> : null}
              {uploadWarnings.length ? (
                <ul>
                  {uploadWarnings.map((warning, index) => (
                    <li key={`${warning}-${index}`}>{warning}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </Dialog>

        <Dialog
          visible={copyDialogVisible}
          modal
          draggable={false}
          style={{ width: '560px' }}
          className="app-dialog"
          header="Copy Crew Plan"
          onHide={() => setCopyDialogVisible(false)}
          footer={
            <>
              <Button
                label="Cancel"
                severity="secondary"
                outlined
                onClick={() => setCopyDialogVisible(false)}
              />
              <Button
                label="Create Copied Plan"
                icon="pi pi-copy"
                severity="success"
                disabled={!copyTargetEmployeeId}
                onClick={saveCopiedPlan}
              />
            </>
          }
        >
          <div className="dialog-form copy-form">
            <div className="copy-summary">
              <span>Reference Employee</span>
              <strong>
                {copySourceRow?.employeeId} - {copySourceRow?.name}
              </strong>
              <small>Selected row plan will be copied for the chosen target employee.</small>
            </div>

            <label>
              <span>Target Employee</span>
              <div className="icon-field">
                <span className="icon-field__icon">
                  <i className="pi pi-user-plus" />
                </span>
                <Dropdown
                  options={availableCopyTargets}
                  optionLabel="name"
                  optionValue="employeeId"
                  placeholder="Select target employee"
                  value={copyTargetEmployeeId}
                  onChange={(event: DropdownChangeEvent) =>
                    setCopyTargetEmployeeId(event.value as string)
                  }
                  appendTo={document.body}
                />
              </div>
            </label>

            <p className="copy-note">
              Copy crew plan API will be connected when the backend endpoint is available.
            </p>
          </div>
        </Dialog>

        <Dialog
          visible={employeeDetailDialogVisible}
          modal
          draggable={false}
          closable
          style={{ width: '480px' }}
          className="app-dialog"
          header="Employee Details"
          onHide={closeEmployeeDetailDialog}
          footer={
            <Button label="Close" severity="secondary" outlined onClick={closeEmployeeDetailDialog} />
          }
        >
          {selectedEmployeeDetail ? (
            <dl className="employee-detail-list">
              <div className="employee-detail-row">
                <dt>Employee ID</dt>
                <dd>{displayDetailValue(selectedEmployeeDetail.employeeId)}</dd>
              </div>
              <div className="employee-detail-row">
                <dt>Employee Name</dt>
                <dd>{displayDetailValue(selectedEmployeeDetail.name)}</dd>
              </div>
              <div className="employee-detail-row">
                <dt>Department</dt>
                <dd>{displayDetailValue(selectedEmployeeDetail.department)}</dd>
              </div>
              <div className="employee-detail-row">
                <dt>Area</dt>
                <dd>{displayDetailValue(selectedEmployeeDetail.area)}</dd>
              </div>
              <div className="employee-detail-row">
                <dt>Designation</dt>
                <dd>{displayDetailValue(selectedEmployeeDetail.designation)}</dd>
              </div>
              <div className="employee-detail-row">
                <dt>Mobile Number</dt>
                <dd>{displayDetailValue(selectedEmployeeDetail.mobileNo)}</dd>
              </div>
            </dl>
          ) : null}
        </Dialog>
      </section>
    </>
  );
}
