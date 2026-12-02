import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { ConfirmDialog } from 'primereact/confirmdialog';
import { DataTable } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Dropdown, type DropdownChangeEvent } from 'primereact/dropdown';
import { InputText } from 'primereact/inputtext';
import { Tag } from 'primereact/tag';
import { CONFIRM_MESSAGES } from '@/constants/confirmation-messages.constant';
import type { EmployeePayload, MasterFormField, MasterPanel } from '@/types/crewPlanner.types';
import {
  CREW_MASTER_TABLE_PAGINATOR_TEMPLATE,
  CREW_MASTER_TABLE_ROWS,
  CREW_MASTER_TABLE_ROWS_OPTIONS,
  filterMasterTableRows,
  formatCellValue,
  getCellValue,
  getMasterNameField,
  statusSeverity,
} from '@/utils/crewPlanner/masterdataUtils';
import { useMasterData } from '@/pages/CrewPlanner/MasterData/useMasterData';

function renderMasterFieldInput(
  field: MasterFormField,
  value: string,
  onChange: (field: string, value: string) => void,
  isInvalid: boolean,
  lookupOptions: { label: string; value: string }[],
  booleanOptions: readonly { label: string; value: string }[],
  getFieldOptions: (field: MasterFormField) => { label: string; value: string }[],
  isTime: (field: MasterFormField) => boolean,
  isLookup: (field: MasterFormField) => boolean,
  isSelect: (field: MasterFormField) => boolean,
  isBoolean: (field: MasterFormField) => boolean,
  focusField = false,
) {
  const fieldKey = field.field;
  const label = field.label;
  const requiredMark = !isBoolean(field) ? <span className="span_req">*</span> : null;
  const error = isInvalid ? (
    <small className="p-error">{label} is required</small>
  ) : null;

  if (isTime(field)) {
    return (
      <label key={fieldKey}>
        <span>
          {label} {requiredMark}
        </span>
        <div className="icon-field">
          <span className="icon-field__icon">
            <i className="pi pi-clock" />
          </span>
          <InputText
            type="time"
            value={value}
            onChange={(event) => onChange(fieldKey, event.target.value)}
          />
        </div>
        {error}
      </label>
    );
  }

  if (isLookup(field)) {
    return (
      <label key={fieldKey}>
        <span>
          {label} {requiredMark}
        </span>
        <div className="icon-field">
          <span className="icon-field__icon">
            <i className="pi pi-list" />
          </span>
          <Dropdown
            options={lookupOptions}
            optionLabel="label"
            optionValue="value"
            value={value}
            onChange={(event: DropdownChangeEvent) => onChange(fieldKey, event.value as string)}
            appendTo={document.body}
          />
        </div>
        {error}
      </label>
    );
  }

  if (isSelect(field)) {
    return (
      <label key={fieldKey}>
        <span>
          {label} {requiredMark}
        </span>
        <div className="icon-field">
          <span className="icon-field__icon">
            <i className="pi pi-list-check" />
          </span>
          <Dropdown
            options={getFieldOptions(field)}
            optionLabel="label"
            optionValue="value"
            value={value}
            onChange={(event: DropdownChangeEvent) => onChange(fieldKey, event.value as string)}
            appendTo={document.body}
          />
        </div>
        {error}
      </label>
    );
  }

  if (isBoolean(field)) {
    return (
      <label key={fieldKey}>
        <span>{label}</span>
        <div className="icon-field">
          <span className="icon-field__icon">
            <i className="pi pi-check-circle" />
          </span>
          <Dropdown
            options={[...booleanOptions]}
            optionLabel="label"
            optionValue="value"
            value={value}
            onChange={(event: DropdownChangeEvent) => onChange(fieldKey, event.value as string)}
            appendTo={document.body}
          />
        </div>
      </label>
    );
  }

  return (
    <label key={fieldKey}>
      <span>
        {label} {requiredMark}
      </span>
      <div className="icon-field">
        <span className="icon-field__icon">
          <i className="pi pi-pencil" />
        </span>
        <InputText
          autoFocus={focusField}
          placeholder="Enter name"
          type="text"
          value={value}
          onChange={(event) => onChange(fieldKey, event.target.value)}
        />
      </div>
      {error}
    </label>
  );
}

export default function MasterData() {
  const {
    masters,
    activeMaster,
    filteredEmployees,
    employeeSearch,
    setEmployeeSearch,
    employeeTableFirst,
    setEmployeeTableFirst,
    employeeTableRows,
    setEmployeeTableRows,
    employeeTableRowsPerPageOptions,
    departmentOptions,
    designationOptions,
    areaOptions,
    employeeStatuses,
    booleanOptions,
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
  } = useMasterData();

  const employeeUploadInputRef = useRef<HTMLInputElement>(null);
  const masterUploadInputRef = useRef<HTMLInputElement>(null);
  const [masterSearch, setMasterSearch] = useState('');
  const [masterTableFirst, setMasterTableFirst] = useState(0);
  const [masterTableRows, setMasterTableRows] = useState(CREW_MASTER_TABLE_ROWS);

  const displayedMasterItems = useMemo(
    () => filterMasterTableRows(activeMaster?.items ?? [], masterSearch),
    [activeMaster?.items, masterSearch],
  );

  useEffect(() => {
    setMasterSearch('');
    setMasterTableFirst(0);
  }, [activeMaster?.key]);

  useEffect(() => {
    setMasterTableFirst(0);
  }, [masterSearch]);

  const renderMasterActions = (row: Record<string, unknown>, master: MasterPanel) => (
    <div className="actions">
      <button type="button" className="icon-action edit" onClick={() => openMasterDialog(master, row)}>
        <i className="pi pi-pen-to-square" />
      </button>
      <button type="button" className="icon-action delete" onClick={() => deleteMasterItem(master, row)}>
        <i className="pi pi-trash" />
      </button>
    </div>
  );

  return (
    <>
      <ConfirmDialog />

      <section className="crew-master-data-root master-screen">
        <header className="page-header">
          <div className="page-header__icon">
            <i className="pi pi-cog" />
          </div>
          <div className="page-header__text">
            <h1>Crew Masterdata</h1>
            <p>Maintain crew masters and employee records.</p>
          </div>
        </header>

        <section className="masters-section panel">
          <div className="tab-header-scroll">
            {masters.map((master) => (
              <button
                key={master.key}
                type="button"
                className={`master-tab${isActiveMasterTab(master.key) ? ' active' : ''}`}
                onClick={() => selectMasterTab(master.key)}
              >
                {master.title}
              </button>
            ))}
          </div>

          {activeMaster ? (
            <div className="tab-panel">
              <div className="master-table-block">
                <div className="panel-header">
                  <div className="panel-title">
                    <h2>{activeMaster.title}</h2>
                    <span className="search-box">
                      <i className="pi pi-search" />
                      <input
                        type="text"
                        placeholder="Search..."
                        value={masterSearch}
                        onChange={(event) => setMasterSearch(event.target.value)}
                      />
                    </span>
                  </div>
                  <div className="toolbar-actions">
                    <input
                      ref={masterUploadInputRef}
                      type="file"
                      accept=".xlsx,.xls"
                      hidden
                      onChange={(event: ChangeEvent<HTMLInputElement>) => {
                        const file = event.target.files?.[0];
                        event.target.value = '';
                        if (file) {
                          uploadMasterFile(activeMaster, file);
                        }
                      }}
                    />
                    <Button
                      className="toolbar-icon"
                      icon="pi pi-download"
                      severity="secondary"
                      outlined
                      size="small"
                      aria-label="Download template"
                      tooltip="Download template"
                      tooltipOptions={{ position: 'top', appendTo: document.body }}
                      onClick={downloadMasterTemplate}
                    />
                    <Button
                      className="toolbar-icon"
                      icon="pi pi-upload"
                      severity="secondary"
                      outlined
                      size="small"
                      aria-label="Upload"
                      tooltip="Upload"
                      tooltipOptions={{ position: 'top', appendTo: document.body }}
                      loading={masterUploadBusy}
                      disabled={masterUploadBusy}
                      onClick={() => masterUploadInputRef.current?.click()}
                    />
                    <Button
                      label="Add"
                      icon="pi pi-plus"
                      severity="secondary"
                      outlined
                      size="small"
                      onClick={() => openMasterDialog(activeMaster)}
                    />
                  </div>
                </div>

                <div className="panel-table-wrap">
                  <DataTable
                    value={displayedMasterItems}
                    className="compact-table"
                    dataKey="id"
                    paginator
                    first={masterTableFirst}
                    rows={masterTableRows}
                    rowsPerPageOptions={CREW_MASTER_TABLE_ROWS_OPTIONS}
                    paginatorTemplate={CREW_MASTER_TABLE_PAGINATOR_TEMPLATE}
                    currentPageReportTemplate="Showing {first} to {last} of {totalRecords} entries"
                    onPage={(event) => {
                      setMasterTableFirst(event.first ?? 0);
                      setMasterTableRows(event.rows ?? CREW_MASTER_TABLE_ROWS);
                    }}
                    showGridlines
                    scrollable
                    scrollHeight="flex"
                    emptyMessage="No records found."
                  >
                    <Column
                      header="#"
                      style={{ width: '3rem' }}
                      body={(_, options) => (options.rowIndex ?? 0) + 1}
                    />
                    {getMasterColumns(activeMaster).map((column) => (
                      <Column
                        key={column.field}
                        header={column.header}
                        body={(row: Record<string, unknown>) =>
                          formatCellValue(getCellValue(row, column.field))
                        }
                      />
                    ))}
                    <Column
                      header="Actions"
                      headerClassName="actions-col"
                      bodyClassName="actions"
                      body={(row: Record<string, unknown>) => renderMasterActions(row, activeMaster)}
                    />
                  </DataTable>
                </div>

                <p className="table-note">
                  {displayedMasterItems.length === activeMaster.items.length
                    ? `${activeMaster.items.length} entries`
                    : `${displayedMasterItems.length} of ${activeMaster.items.length} entries match search`}
                </p>
              </div>
            </div>
          ) : (
            <div className="tab-panel empty-state">No master data available.</div>
          )}
        </section>

        <section className="panel employee-panel">
          <div className="panel-header">
            <div className="panel-title">
              <h2>Employee List</h2>
              <span className="search-box">
                <i className="pi pi-search" />
                <input
                  type="text"
                  placeholder="Search employee..."
                  value={employeeSearch}
                  onChange={(event) => {
                    setEmployeeSearch(event.target.value);
                    setEmployeeTableFirst(0);
                  }}
                />
              </span>
            </div>

            <div className="toolbar-actions">
              <input
                ref={employeeUploadInputRef}
                type="file"
                accept=".xlsx,.xls"
                hidden
                onChange={(event: ChangeEvent<HTMLInputElement>) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) {
                    uploadEmployeeFile(file);
                  }
                }}
              />
              <Button
                className="toolbar-icon"
                icon="pi pi-download"
                size="small"
                severity="secondary"
                aria-label="Download template"
                tooltip="Download template"
                tooltipOptions={{ position: 'top', appendTo: document.body }}
                onClick={downloadEmployeeTemplate}
              />
              <Button
                className="toolbar-icon"
                icon="pi pi-upload"
                size="small"
                severity="secondary"
                aria-label="Upload employees"
                tooltip="Upload employees"
                tooltipOptions={{ position: 'top', appendTo: document.body }}
                loading={employeeUploadBusy}
                disabled={employeeUploadBusy}
                onClick={() => employeeUploadInputRef.current?.click()}
              />
              <Button
                className="toolbar-icon"
                icon="pi pi-file-excel"
                size="small"
                severity="secondary"
                aria-label="Export"
                tooltip="Export"
                tooltipOptions={{ position: 'top', appendTo: document.body }}
                onClick={exportEmployees}
              />
              <Button
                label="Bulk delete"
                icon="pi pi-trash"
                size="small"
                severity="danger"
                outlined
                disabled={selectedEmployees.length === 0 || bulkDeleteBusy}
                loading={bulkDeleteBusy}
                tooltip="Delete selected employees and their crew plans"
                tooltipOptions={{ position: 'top', appendTo: document.body }}
                onClick={openBulkEmployeeDelete}
              />
              <Button
                label="Add Employee"
                icon="pi pi-plus"
                size="small"
                severity="secondary"
                onClick={() => openEmployeeDialog()}
              />
            </div>
          </div>

          <div className="employee-table-wrap">
            <DataTable
              value={filteredEmployees}
              dataKey="employeeId"
              selection={selectedEmployees}
              selectionMode="checkbox"
              selectionPageOnly={false}
              onSelectionChange={(event) => setSelectedEmployees(event.value ?? [])}
              className="data-table"
              paginator={filteredEmployees.length > employeeTableRows}
              first={employeeTableFirst}
              onPage={(event) => {
                setEmployeeTableFirst(event.first ?? 0);
                if (event.rows != null) {
                  setEmployeeTableRows(event.rows);
                }
              }}
              rows={employeeTableRows}
              rowsPerPageOptions={employeeTableRowsPerPageOptions}
              tableStyle={{ minWidth: '64rem' }}
              showGridlines
              emptyMessage="No employees found."
            >
              <Column
                selectionMode="multiple"
                headerClassName="p-selection-column"
                className="p-selection-column"
                headerStyle={{ width: '2.5rem' }}
                style={{ width: '2.5rem' }}
              />
              <Column
                header="#"
                headerClassName="row-index-col"
                className="row-index-col"
                headerStyle={{ width: '3rem' }}
                style={{ width: '3rem' }}
                body={(_, options) => (options.rowIndex ?? 0) + 1}
              />
              <Column field="employeeId" header="Employee ID" />
              <Column field="name" header="Employee Name" />
              <Column field="department" header="Department" />
              <Column field="designation" header="Designation" />
              <Column field="area" header="Area" />
              <Column
                header="Mobile Number"
                body={(employee) => employee.mobile || '-'}
              />
              <Column
                header="Status"
                body={(employee) => (
                  <Tag value={employee.status} severity={statusSeverity(employee.status)} />
                )}
              />
              <Column field="createdOn" header="Created On" />
              <Column
                header="Actions"
                body={(employee) => (
                  <div className="actions">
                    <button
                      type="button"
                      className="icon-action edit"
                      onClick={() => openEmployeeDialog(employee)}
                    >
                      <i className="pi pi-pen-to-square" />
                    </button>
                    <button
                      type="button"
                      className="icon-action delete"
                      onClick={() => deleteEmployee(employee)}
                    >
                      <i className="pi pi-trash" />
                    </button>
                  </div>
                )}
              />
            </DataTable>
          </div>
        </section>

        <Dialog
          visible={masterDialogVisible}
          modal
          draggable={true}
          focusOnShow={false}
          style={{ width: '430px' }}
          className="app-dialog"
          header={masterDialogTitle}
          onHide={() => {
            hideMasterDialog();
            onMasterDialogHide();
          }}
          footer={
            <>
              <Button label="Cancel" severity="secondary" outlined onClick={hideMasterDialog} />
              <Button
                label={isMasterEditMode ? 'Update' : 'Save'}
                icon="pi pi-check"
                onClick={saveMasterForm}
              />
            </>
          }
        >
          <div className="dialog-form">
            {currentMaster
              ? getMasterDialogFields(currentMaster).map((field) =>
                  renderMasterFieldInput(
                    field,
                    masterForm[field.field] ?? '',
                    updateMasterFormField,
                    isMasterFieldInvalid(field.field),
                    getLookupOptionsForField(field.field),
                    booleanOptions,
                    getMasterFieldOptions,
                    isTimeField,
                    isLookupField,
                    isSelectField,
                    isBooleanField,
                    !isMasterEditMode && field.field === getMasterNameField(currentMaster),
                  ),
                )
              : null}
          </div>
        </Dialog>

        <Dialog
          visible={employeeDialogVisible}
          modal
          draggable={false}
          focusOnShow={false}
          style={{ width: '620px' }}
          className="app-dialog"
          header={employeeDialogTitle}
          onHide={hideEmployeeDialog}
          footer={
            <>
              <Button label="Cancel" severity="secondary" outlined onClick={hideEmployeeDialog} />
              <Button
                label={isEmployeeEditMode ? 'Update' : 'Save'}
                icon="pi pi-check"
                onClick={saveEmployeeForm}
              />
            </>
          }
        >
          <div className="dialog-form employee-form">
            <label>
              <span>
                Employee ID <span className="span_req">*</span>
              </span>
              <div className="icon-field">
                <span className="icon-field__icon">
                  <i className="pi pi-id-card" />
                </span>
                <InputText
                  autoFocus={!isEmployeeEditMode}
                  value={employeeForm.employeeId}
                  placeholder="Enter Employee ID Eg:EMP001"
                  readOnly={isEmployeeEditMode}
                  onChange={(event) =>
                    setEmployeeForm((current) => ({ ...current, employeeId: event.target.value }))
                  }
                />
              </div>
              {isEmployeeFieldInvalid('employeeId') ? (
                <small className="p-error">Employee ID is required</small>
              ) : null}
            </label>

            <label>
              <span>
                Employee Name <span className="span_req">*</span>
              </span>
              <div className="icon-field">
                <span className="icon-field__icon">
                  <i className="pi pi-user" />
                </span>
                <InputText
                  value={employeeForm.name}
                  placeholder="Enter Employee Name"
                  onChange={(event) =>
                    setEmployeeForm((current) => ({ ...current, name: event.target.value }))
                  }
                />
              </div>
              {isEmployeeFieldInvalid('name') ? (
                <small className="p-error">Employee Name is required</small>
              ) : null}
            </label>

            <label>
              <span>
                Department <span className="span_req">*</span>
              </span>
              <div className="icon-field">
                <span className="icon-field__icon">
                  <i className="pi pi-building" />
                </span>
                <Dropdown
                  options={departmentOptions}
                  value={employeeForm.department}
                  placeholder="Select department"
                  onChange={(event: DropdownChangeEvent) =>
                    setEmployeeForm((current) => ({
                      ...current,
                      department: event.value as string,
                    }))
                  }
                  appendTo={document.body}
                />
              </div>
              {isEmployeeFieldInvalid('department') ? (
                <small className="p-error">Department is required</small>
              ) : null}
            </label>

            <label>
              <span>
                Designation <span className="span_req">*</span>
              </span>
              <div className="icon-field">
                <span className="icon-field__icon">
                  <i className="pi pi-briefcase" />
                </span>
                <Dropdown
                  options={designationOptions}
                  value={employeeForm.designation}
                  placeholder="Select designation"
                  onChange={(event: DropdownChangeEvent) =>
                    setEmployeeForm((current) => ({
                      ...current,
                      designation: event.value as string,
                    }))
                  }
                  appendTo={document.body}
                />
              </div>
              {isEmployeeFieldInvalid('designation') ? (
                <small className="p-error">Designation is required</small>
              ) : null}
            </label>

            <label>
              <span>
                Area <span className="span_req">*</span>
              </span>
              <div className="icon-field">
                <span className="icon-field__icon">
                  <i className="pi pi-map-marker" />
                </span>
                <Dropdown
                  options={areaOptions}
                  value={employeeForm.area}
                  placeholder="Select area"
                  onChange={(event: DropdownChangeEvent) =>
                    setEmployeeForm((current) => ({ ...current, area: event.value as string }))
                  }
                  appendTo={document.body}
                />
              </div>
              {isEmployeeFieldInvalid('area') ? (
                <small className="p-error">Area is required</small>
              ) : null}
            </label>

            <label>
              <span>Mobile Number</span>
              <div className="icon-field">
                <span className="icon-field__icon">
                  <i className="pi pi-phone" />
                </span>
                <InputText
                  value={employeeForm.mobile}
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="Enter Mobile Number"
                  onChange={(event) => onMobileNumberInput(event.target.value)}
                />
              </div>
            </label>

            {isEmployeeEditMode ? (
              <label>
                <span>Status</span>
                <div className="icon-field">
                  <span className="icon-field__icon">
                    <i className="pi pi-toggle-on" />
                  </span>
                  <Dropdown
                    options={[...employeeStatuses]}
                    value={employeeForm.status}
                    onChange={(event: DropdownChangeEvent) =>
                      setEmployeeForm((current) => ({
                        ...current,
                        status: event.value as EmployeePayload['status'],
                      }))
                    }
                    appendTo={document.body}
                  />
                </div>
              </label>
            ) : null}
          </div>
        </Dialog>

        <Dialog
          visible={masterImportDialogVisible}
          modal
          draggable={false}
          style={{ width: '760px' }}
          className="app-dialog"
          header={`${masterImportTitle || 'Master'} Upload Validation`}
          onHide={closeMasterImportDialog}
          footer={
            <Button label="Close" severity="secondary" outlined onClick={closeMasterImportDialog} />
          }
        >
          <p className="import-error-intro">
            No {masterImportTitle || 'master'} records were uploaded. Correct the rows below and upload
            the file again.
          </p>
          <DataTable
            value={masterImportIssues}
            className="data-table"
            scrollable
            scrollHeight="320px"
            showGridlines
            emptyMessage="No validation issues."
          >
            <Column field="rowNumber" header="Row" style={{ width: '5rem' }} />
            <Column field="recordName" header="Name" style={{ width: '12rem' }} />
            <Column
              field="message"
              header="Message"
              bodyClassName="import-error-message"
              style={{ minWidth: '18rem' }}
            />
          </DataTable>
        </Dialog>

        <Dialog
          visible={employeeImportDialogVisible}
          modal
          draggable={false}
          style={{ width: '760px' }}
          className="app-dialog"
          header="Employee Upload Validation"
          onHide={closeEmployeeImportDialog}
          footer={
            <Button label="Close" severity="secondary" outlined onClick={closeEmployeeImportDialog} />
          }
        >
          <p className="import-error-intro">
            No employees were uploaded. Correct the rows below and upload the file again. Department,
            Designation, and Area must match master data, and Employee ID must be unique.
          </p>
          <DataTable
            value={employeeImportIssues}
            className="data-table"
            scrollable
            scrollHeight="320px"
            showGridlines
            emptyMessage="No validation issues."
          >
            <Column field="rowNumber" header="Row" style={{ width: '5rem' }} />
            <Column field="employeeId" header="Employee ID" style={{ width: '9rem' }} />
            <Column field="employeeName" header="Employee Name" style={{ width: '12rem' }} />
            <Column
              field="message"
              header="Message"
              bodyClassName="import-error-message"
              style={{ minWidth: '18rem' }}
            />
          </DataTable>
        </Dialog>

        <Dialog
          visible={employeeDeleteDialogVisible}
          modal
          draggable={false}
          closable
          style={{ width: '520px' }}
          className="app-dialog"
          header={employeeDeleteStep === 1 ? 'Delete Employee' : 'Final Confirmation'}
          onHide={closeEmployeeDeleteDialog}
          footer={
            employeeDeleteStep === 1 ? (
              <>
                <Button
                  label="Cancel"
                  severity="secondary"
                  outlined
                  onClick={closeEmployeeDeleteDialog}
                />
                <Button
                  label="Make Inactive"
                  icon="pi pi-ban"
                  severity="warning"
                  disabled={employeeDeleteTarget?.status === 'Inactive'}
                  onClick={() => void makeEmployeeInactive()}
                />
                <Button
                  label="Continue Delete"
                  icon="pi pi-arrow-right"
                  severity="danger"
                  onClick={proceedEmployeeDelete}
                />
              </>
            ) : (
              <>
                <Button
                  label="Go Back"
                  severity="secondary"
                  outlined
                  onClick={backEmployeeDeleteStep}
                />
                <Button
                  label="Delete Permanently"
                  icon="pi pi-trash"
                  severity="danger"
                  onClick={confirmEmployeeDelete}
                />
              </>
            )
          }
        >
          {employeeDeleteTarget ? (
            <div className="delete-confirm-box">
              {employeeDeleteStep === 1 ? (
                <>
                  <p className="delete-warning-text">
                    {CONFIRM_MESSAGES.employeeDeleteWarning(employeeDeleteTarget.name)}
                  </p>
                  <p className="delete-hint-text">{CONFIRM_MESSAGES.employeeDeleteInactiveHint}</p>
                </>
              ) : (
                <p className="delete-warning-text delete-warning-final">
                  {CONFIRM_MESSAGES.employeeDeleteFinal(employeeDeleteTarget.name)}
                </p>
              )}
            </div>
          ) : null}
        </Dialog>

        <Dialog
          visible={bulkDeleteDialogVisible}
          modal
          draggable={false}
          closable={!bulkDeleteBusy}
          style={{ width: '520px' }}
          className="app-dialog"
          header={bulkDeleteStep === 1 ? 'Bulk Delete Employees' : 'Final Confirmation'}
          onHide={closeBulkEmployeeDeleteDialog}
          footer={
            bulkDeleteStep === 1 ? (
              <>
                <Button
                  label="Cancel"
                  severity="secondary"
                  outlined
                  disabled={bulkDeleteBusy}
                  onClick={closeBulkEmployeeDeleteDialog}
                />
                <Button
                  label="Continue Delete"
                  icon="pi pi-arrow-right"
                  severity="danger"
                  disabled={bulkDeleteBusy}
                  onClick={proceedBulkEmployeeDelete}
                />
              </>
            ) : (
              <>
                <Button
                  label="Go Back"
                  severity="secondary"
                  outlined
                  disabled={bulkDeleteBusy}
                  onClick={backBulkEmployeeDeleteStep}
                />
                <Button
                  label="Delete Permanently"
                  icon="pi pi-trash"
                  severity="danger"
                  loading={bulkDeleteBusy}
                  onClick={confirmBulkEmployeeDelete}
                />
              </>
            )
          }
        >
          {bulkDeleteTargets.length ? (
            <div className="delete-confirm-box">
              {bulkDeleteStep === 1 ? (
                <p className="delete-warning-text">
                  {CONFIRM_MESSAGES.employeeBulkDeleteWarning(bulkDeleteTargets.length)}
                </p>
              ) : (
                <p className="delete-warning-text delete-warning-final">
                  {CONFIRM_MESSAGES.employeeBulkDeleteFinal(bulkDeleteTargets.length)}
                </p>
              )}
            </div>
          ) : null}
        </Dialog>
      </section>
    </>
  );
}
