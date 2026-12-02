import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { MmsMasterExcelActions } from '@/components/mms/MmsMasterExcelActions';
import { Button } from 'primereact/button';
import { Checkbox } from 'primereact/checkbox';
import { Column } from 'primereact/column';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { DataTable } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Dropdown } from 'primereact/dropdown';
import { InputText } from 'primereact/inputtext';
import { Tag } from 'primereact/tag';
import { useAppToast } from '@/hooks/useAppToast';
import { mmsMasterdataService } from '@/services/mmsMasterdataService';
import type {
  IdLabelOption,
  MmsDeleteWarning,
  MmsFacility,
  MmsMasterInfo,
  MmsProjectDialogContext,
  MmsProjectHierarchy,
  MmsProjectLevelKey,
  MmsProjectTableRow,
} from '@/types/mms.types';
import { getApiMessage, getHttpErrorMessage, isApiSuccess } from '@/utils/kms/kmsHelpers';
import {
  describeMmsImport,
  downloadMmsConfigurationExport,
  downloadMmsConfigurationTemplate,
} from '@/utils/mms/mmsMasterExcel';
import {
  buildFacilityOptions,
  buildProjectDeleteWarning,
  buildProjectEquipmentOptions,
  buildProjectFacilityOptions,
  buildProjectOptions,
  countProjectSubsystemsCreated,
  countProjectSubsystemsPropagated,
  getAvailableProjectNames,
  getDefaultProjectNameMode,
  getHierarchyMasterLabel,
  getProjectDuplicateNameMessage,
  isProjectLevelReadOnly,
  MMS_DEFAULT_CONFIG_NAV_KEY,
  MMS_NAV_PATH_NOTES,
  MMS_CONFIG_NAV_GROUPS,
  MMS_MASTER_TABLE_PAGINATOR_TEMPLATE,
  MMS_MASTER_TABLE_ROWS,
  MMS_MASTER_TABLE_ROWS_OPTIONS,
  filterMasterTableRows,
  findMmsNavItem,
  MMS_PROJECT_LEVELS,
  MMS_PROJECT_TABLE_KEYS,
  needsProject,
  needsProjectFacility,
  newProjectDialog,
  refreshProjectDialogAfterParentChange,
  refreshProjectRows,
  supportsLinkExistingProjectName,
  validateProjectDialog,
} from '@/utils/mms/masterdataUtils';
import './Configurations.scss';

function TypeLinkBadge({ label }: { label?: string }) {
  if (!label) return <>—</>;
  return <Tag value={label} severity="success" rounded className="type-link-badge" />;
}

function MmsDeleteWarningMessage({ warning }: { warning: MmsDeleteWarning }) {
  return (
    <div className="delete-warning">
      <p className="delete-warning__lead">
        Delete <span className="delete-warning__type">{warning.levelLabel}</span>{' '}
        <span className="delete-warning__name">&quot;{warning.name}&quot;</span>?
      </p>

      {warning.hasLinkedRecords ? (
        <>
          <p className="delete-warning__impact-title">Linked records</p>
          <div className="delete-warning__impacts">
            {warning.impacts.map((impact) => (
              <span key={impact.label} className="delete-warning__impact">
                {impact.count > 0 ? (
                  <>
                    <strong>{impact.count}</strong> {impact.label}
                  </>
                ) : (
                  impact.label
                )}
              </span>
            ))}
          </div>
          <p className="delete-warning__note">This will remove all related linked records.</p>
        </>
      ) : (
        <p className="delete-warning__note">No linked records are under this item.</p>
      )}

      <p className="delete-warning__note">
        <span className="delete-warning__danger">This cannot be undone.</span>
      </p>
    </div>
  );
}

function DialogIconField({
  icon,
  invalid = false,
  textarea = false,
  children,
}: {
  icon: string;
  invalid?: boolean;
  textarea?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={`icon-field${textarea ? ' icon-field--textarea' : ''}${invalid ? ' icon-field--invalid' : ''}`}
    >
      <span className="icon-field__icon">
        <i className={icon} />
      </span>
      {children}
    </div>
  );
}

export default function Configurations() {
  const toast = useAppToast();
  const navGroups = MMS_CONFIG_NAV_GROUPS;
  const navItems = useMemo(() => navGroups.flatMap((group) => group.items), [navGroups]);
  const defaultNavKey = MMS_DEFAULT_CONFIG_NAV_KEY;

  const [activeNavKey, setActiveNavKey] = useState(defaultNavKey);
  const [projectLevel, setProjectLevel] = useState<MmsProjectLevelKey>('project');

  const [projectLoading, setProjectLoading] = useState(true);
  const [importing, setImporting] = useState(false);

  const [facilities, setFacilities] = useState<MmsFacility[]>([]);
  const [projectMasters, setProjectMasters] = useState<MmsMasterInfo[]>([]);
  const [projects, setProjects] = useState<MmsProjectHierarchy[]>([]);


  const [filterProjectId, setFilterProjectId] = useState<number | null>(null);
  const [filterProjectFacilityId, setFilterProjectFacilityId] = useState<number | null>(null);
  const [filterProjectEquipmentId, setFilterProjectEquipmentId] = useState<number | null>(null);
  const [tableSearch, setTableSearch] = useState('');
  const [tableFirst, setTableFirst] = useState(0);
  const [tableRows, setTableRows] = useState(MMS_MASTER_TABLE_ROWS);



  const [projectDialogVisible, setProjectDialogVisible] = useState(false);
  const [projectDialogSubmitted, setProjectDialogSubmitted] = useState(false);
  const [projectSaving, setProjectSaving] = useState(false);
  const [projectDialog, setProjectDialog] = useState<MmsProjectDialogContext>(
    newProjectDialog('add', 'project'),
  );

  const activeNavItem = useMemo(
    () => navItems.find((item) => item.key === activeNavKey) ?? navItems[0],
    [activeNavKey, navItems],
  );

  const activeNavPathNote = activeNavItem ? MMS_NAV_PATH_NOTES[activeNavItem.key] ?? '' : '';



  const projectRows = useMemo(
    () =>
      refreshProjectRows(
        projects,
        projectLevel,
        filterProjectId,
        filterProjectFacilityId,
        filterProjectEquipmentId,
      ),
    [filterProjectEquipmentId, filterProjectFacilityId, filterProjectId, projectLevel, projects],
  );

  const displayedProjectRows = useMemo(
    () => filterMasterTableRows(projectRows, tableSearch),
    [projectRows, tableSearch],
  );

  const facilityOptions = useMemo(() => buildFacilityOptions(facilities), [facilities]);








  const projectOptions = useMemo(() => buildProjectOptions(projects), [projects]);
  const projectFacilityOptions = useMemo(
    () => buildProjectFacilityOptions(projects, filterProjectId),
    [filterProjectId, projects],
  );
  const projectEquipmentOptions = useMemo(
    () => buildProjectEquipmentOptions(projects, filterProjectId, filterProjectFacilityId),
    [filterProjectFacilityId, filterProjectId, projects],
  );

  const dialogProjectFacilityOptions = useMemo(
    () => buildProjectFacilityOptions(projects, projectDialog.projectId),
    [projectDialog.projectId, projects],
  );

  const dialogEquipmentTypeOptions = useMemo(() => {
    if (projectDialog.projectFacilityId == null) {
      return [] as IdLabelOption[];
    }

    for (const project of projects) {
      const facility = project.facilities.find((item) => item.id === projectDialog.projectFacilityId);
      if (!facility) {
        continue;
      }

      const masterFacility = facilities.find((item) => item.id === facility.facilityTypeId);
      return (masterFacility?.equipments ?? []).map((equipment) => ({
        label: equipment.name,
        value: equipment.id,
      }));
    }

    return [] as IdLabelOption[];
  }, [facilities, projectDialog.projectFacilityId, projects]);



  const projectNameOptions = useMemo(
    () => getAvailableProjectNames(projects, projectDialog),
    [projects, projectDialog],
  );

  const showProjectNameModeToggle =
    projectDialog.mode === 'add' && supportsLinkExistingProjectName(projectDialog.level);

  const projectDuplicateNameMessage = useMemo(
    () => getProjectDuplicateNameMessage(projects, projectDialog),
    [projects, projectDialog],
  );


  const currentProjectLabel = useMemo(
    () =>
      MMS_PROJECT_LEVELS.find((level) => level.key === projectLevel)?.label ??
      getHierarchyMasterLabel(projectMasters, 'projects', 'Project'),
    [projectLevel, projectMasters],
  );

  const projectReadOnly = isProjectLevelReadOnly(projectLevel);

  const loadFacilities = useCallback(async () => {
    try {
      const response = await mmsMasterdataService.getHierarchyMasters();
      setFacilities(response.facilities ?? []);
    } catch (error) {
      toast.error(getHttpErrorMessage(error, 'Failed to load facility types.'), 'Load failed');
      setFacilities([]);
    }
  }, [toast]);


  const loadProjectMasters = useCallback(async () => {
    setProjectLoading(true);
    try {
      const response = await mmsMasterdataService.getProjectMasters();
      setProjectMasters(response.masters ?? []);
      setProjects(response.projects ?? []);
    } catch (error) {
      toast.error(getHttpErrorMessage(error, 'Failed to load project masters.'), 'Load failed');
      setProjectMasters([]);
      setProjects([]);
    } finally {
      setProjectLoading(false);
    }
  }, [toast]);

  const uploadConfigurationFile = async (file: File) => {
    setImporting(true);
    try {
      const response = await mmsMasterdataService.importConfigurationMasters(file);
      if (!isApiSuccess(response)) {
        toast.error(getApiMessage(response, 'Configuration import failed.'), 'Import failed');
        return;
      }
      const result = describeMmsImport(response);
      if (result.failed > 0) toast.warn(result.message, 'Import finished');
      else toast.success(result.message, 'Import finished');
      await loadProjectMasters();
    } catch (error) {
      toast.error(getHttpErrorMessage(error, 'Configuration import failed.'), 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  useEffect(() => {
    void Promise.all([loadFacilities(), loadProjectMasters()]);
  }, [loadFacilities, loadProjectMasters]);

  useEffect(() => {
    setTableFirst(0);
  }, [
    tableSearch,
    filterProjectId,
    filterProjectFacilityId,
    filterProjectEquipmentId,
    projectLevel,
  ]);

  const showApiMessage = useCallback(
    (
      response: { message?: string } | null | undefined,
      severity: 'success' | 'error' | 'warn',
      summary: string,
      fallback: string,
    ) => {
      const detail = getApiMessage(response, fallback);
      if (severity === 'success') toast.success(detail, summary);
      else if (severity === 'warn') toast.warn(detail, summary);
      else toast.error(detail, summary);
    },
    [toast],
  );

  const selectNavItem = useCallback((navKey: string) => {
    const item = findMmsNavItem(navKey);
    if (!item) {
      return;
    }

    setActiveNavKey(navKey);
    setTableSearch('');
    setTableFirst(0);

    if (item.viewKind === 'configuration' && item.projectLevel) {
      const level = item.projectLevel;
      setProjectLevel(level);
      if (level === 'project') {
        setFilterProjectId(null);
        setFilterProjectFacilityId(null);
        setFilterProjectEquipmentId(null);
      } else if (level === 'projectFacility') {
        setFilterProjectFacilityId(null);
        setFilterProjectEquipmentId(null);
      } else if (level === 'projectEquipment') {
        setFilterProjectEquipmentId(null);
      }
    }
  }, []);
;

  const clearProjectFilters = () => {
    setFilterProjectId(null);
    setFilterProjectFacilityId(null);
    setFilterProjectEquipmentId(null);
    setTableSearch('');
    setTableFirst(0);
  };
;
;
;
;
;
;
;
;
;

  const openProjectAddDialog = () => {
    if (projectLevel === 'projectSubsystem') {
      return;
    }

    const defaultProjectId =
      filterProjectId ?? (projects.length === 1 ? projects[0].projectId : null);

    setProjectDialogSubmitted(false);
    const dialog = {
      ...newProjectDialog('add', projectLevel),
      projectId: defaultProjectId,
      projectFacilityId: filterProjectFacilityId,
    };
    dialog.nameMode = getDefaultProjectNameMode(projects, dialog);
    setProjectDialog(dialog);
    setProjectDialogVisible(true);
  };

  const openProjectEditDialog = (row: MmsProjectTableRow) => {
    if (row.readOnly || row.level === 'projectSubsystem') {
      return;
    }

    setProjectDialogSubmitted(false);
    setProjectDialog({
      mode: 'edit',
      level: row.level,
      levelLabel: row.levelLabel,
      itemId: row.id,
      tableKey: MMS_PROJECT_TABLE_KEYS[row.level],
      nameMode: 'existing',
      name: row.name,
      description: '',
      isActive: true,
      projectId: row.projectId ?? null,
      facilityTypeId: row.facilityTypeId ?? null,
      projectFacilityId: row.projectFacilityId ?? null,
      equipmentTypeId: row.equipmentTypeId ?? null,
    });
    setProjectDialogVisible(true);
  };

  const setProjectNameMode = (mode: 'existing' | 'new') => {
    setProjectDialog((prev) => ({ ...prev, nameMode: mode, name: '' }));
  };

  const saveProjectDialog = async () => {
    setProjectDialogSubmitted(true);
    if (!validateProjectDialog(projects, projectDialog)) {
      toast.warn(projectDuplicateNameMessage ?? 'Please fill all mandatory fields.', 'Validation');
      return;
    }

    const dialog = projectDialog;
    const payload = {
      tableKey: dialog.tableKey,
      name: dialog.name.trim(),
      description: dialog.description.trim() || undefined,
      isActive: dialog.isActive,
      projectId: dialog.projectId,
      facilityId: dialog.facilityTypeId,
      projectFacilityId: dialog.projectFacilityId,
      equipmentId: dialog.equipmentTypeId,
    };

    setProjectSaving(true);
    try {
      const response =
        dialog.mode === 'add'
          ? await mmsMasterdataService.saveProjectMaster(payload)
          : await mmsMasterdataService.updateProjectMaster(dialog.itemId!, {
              ...payload,
              id: dialog.itemId ?? undefined,
            });

      if (!isApiSuccess(response)) {
        showApiMessage(response, 'error', 'Save failed', 'Failed to save record.');
        return;
      }

      let message = getApiMessage(
        response,
        dialog.mode === 'add' ? 'Record added successfully.' : 'Record updated successfully.',
      );

      if (dialog.level === 'projectEquipment') {
        if (dialog.mode === 'add') {
          const count = countProjectSubsystemsCreated(response.data);
          message =
            count != null
              ? `Equipment saved. ${count} subsystems auto-created.`
              : getApiMessage(response, 'Equipment saved. Subsystems auto-created.');
        } else {
          const propagated = countProjectSubsystemsPropagated(response.data);
          if (propagated != null && propagated > 0) {
            message = `Equipment updated. ${propagated} inherited subsystem(s) synced.`;
          }
        }
      }

      toast.success(message, 'Success');
      setProjectDialogVisible(false);
      await loadProjectMasters();
    } catch (error) {
      toast.error(getHttpErrorMessage(error, 'Failed to save record.'), 'Error');
    } finally {
      setProjectSaving(false);
    }
  };

  const deleteProjectRow = (row: MmsProjectTableRow) => {
    if (row.readOnly || row.level === 'projectSubsystem') {
      toast.warn('Project subsystems are auto-created and cannot be deleted directly.', 'Notice');
      return;
    }

    const warning = buildProjectDeleteWarning(projects, row);

    confirmDialog({
      group: 'mms-masterdata-delete',
      header: 'Delete Confirmation',
      message: <MmsDeleteWarningMessage warning={warning} />,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Delete',
      rejectLabel: 'Cancel',
      acceptClassName: 'p-button-danger',
      accept: async () => {
        try {
          const response = await mmsMasterdataService.deleteProjectMaster(
            MMS_PROJECT_TABLE_KEYS[row.level as keyof typeof MMS_PROJECT_TABLE_KEYS],
            row.id,
          );
          if (!isApiSuccess(response)) {
            showApiMessage(response, 'error', 'Delete failed', 'Failed to delete record.');
            return;
          }

          showApiMessage(response, 'success', 'Success', 'Record deleted successfully.');
          await loadProjectMasters();
        } catch (error) {
          toast.error(getHttpErrorMessage(error, 'Failed to delete record.'), 'Error');
        }
      },
    });
  };

  const projectActionsBody = (row: MmsProjectTableRow) =>
    row.readOnly ? null : (
      <>
        <button type="button" className="icon-action edit" onClick={() => openProjectEditDialog(row)}>
          <i className="pi pi-pen-to-square" />
        </button>
        <button type="button" className="icon-action delete" onClick={() => deleteProjectRow(row)}>
          <i className="pi pi-trash" />
        </button>
      </>
    );

  return (
    <div className="mms-master-data-root">
      <ConfirmDialog group="mms-masterdata-delete" draggable={false} className="mms-delete-confirm" />

      <section className="master-screen">
        <div className="page-shell">
          <header className="page-header">
            <div className="page-header__icon">
              <i className="pi pi-sliders-h" />
            </div>
            <div className="page-header__text">
              <h1>Configurations</h1>
              <p>
                Configure project instances — facilities and equipment that inherit subsystems from global masters.
              </p>
            </div>
          </header>

          <section className="masters-section panel">
            <div className="masters-layout">
              <nav
                className="masters-nav masters-nav--tabs"
                aria-label="Configurations navigation"
              >
                {navGroups.map((group) => (
                  <div key={group.key} className="masters-nav__section">
                    {group.variant === 'sub' ? (
                      <h3 className="masters-nav__group-title">{group.title}</h3>
                    ) : (
                      <h2 className="masters-nav__section-title">{group.title}</h2>
                    )}
                    <ul className="masters-nav__list">
                      {group.items.map((item) => (
                        <li key={item.key}>
                          <button
                            type="button"
                            className={`masters-nav__item${activeNavKey === item.key ? ' active' : ''}`}
                            onClick={() => selectNavItem(item.key)}
                          >
                            <i className={`pi ${item.icon}`} />
                            <span>{item.label}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </nav>

              <div className="masters-content">
            {activeNavItem?.viewKind === 'configuration' ? (
              <div className="tab-panel">
                <p className="path-note">{activeNavPathNote}</p>
                <div className="tab-panel__toolbar">
                  {needsProject(projectLevel) ? (
                    <div className="filter-row-fields">
                      <div className="icon-field icon-field--filter">
                        <span className="icon-field__icon">
                          <i className="pi pi-briefcase" />
                        </span>
                        <Dropdown
                          value={filterProjectId}
                          options={projectOptions}
                          onChange={(event) => {
                            setFilterProjectId(event.value ?? null);
                            setFilterProjectFacilityId(null);
                            setFilterProjectEquipmentId(null);
                          }}
                          optionLabel="label"
                          optionValue="value"
                          placeholder="All projects"
                          filter
                          showClear
                          appendTo={document.body}
                          className="filter-select w-full"
                        />
                      </div>

                      {needsProjectFacility(projectLevel) || projectLevel === 'projectSubsystem' ? (
                        <div className="icon-field icon-field--filter">
                          <span className="icon-field__icon">
                            <i className="pi pi-building" />
                          </span>
                          <Dropdown
                            value={filterProjectFacilityId}
                            options={projectFacilityOptions}
                            onChange={(event) => {
                              setFilterProjectFacilityId(event.value ?? null);
                              setFilterProjectEquipmentId(null);
                            }}
                            optionLabel="label"
                            optionValue="value"
                            placeholder="All facility instances"
                            filter
                            showClear
                            disabled={filterProjectId == null}
                            appendTo={document.body}
                            className="filter-select w-full"
                          />
                        </div>
                      ) : null}

                      {projectLevel === 'projectSubsystem' ? (
                        <div className="icon-field icon-field--filter">
                          <span className="icon-field__icon">
                            <i className="pi pi-cog" />
                          </span>
                          <Dropdown
                            value={filterProjectEquipmentId}
                            options={projectEquipmentOptions}
                            onChange={(event) => setFilterProjectEquipmentId(event.value ?? null)}
                            optionLabel="label"
                            optionValue="value"
                            placeholder="All equipment instances"
                            filter
                            showClear
                            disabled={filterProjectFacilityId == null}
                            appendTo={document.body}
                            className="filter-select w-full"
                          />
                        </div>
                      ) : null}

                      <Button
                        label="Clear filters"
                        icon="pi pi-filter-slash"
                        size="small"
                        severity="secondary"
                        outlined
                        onClick={clearProjectFilters}
                      />
                    </div>
                  ) : null}
                </div>

                <div className="master-table-block">
                  <div className="panel-header">
                    <div className="panel-title">
                      <h2>{activeNavItem?.label ?? currentProjectLabel}</h2>
                      <span className="search-box">
                        <i className="pi pi-search" />
                        <input
                          type="text"
                          placeholder="Search..."
                          value={tableSearch}
                          onChange={(event) => setTableSearch(event.target.value)}
                        />
                      </span>
                    </div>
                    <div className="panel-header__actions">
                      <MmsMasterExcelActions
                        importing={importing}
                        onTemplate={downloadMmsConfigurationTemplate}
                        onExport={() => {
                          if (!projects.length) {
                            toast.warn('No records found.', 'Export');
                            return;
                          }
                          downloadMmsConfigurationExport(projects);
                        }}
                        onFile={(file) => void uploadConfigurationFile(file)}
                      />
                      {!projectReadOnly ? (
                        <Button label="Add" icon="pi pi-plus" size="small" severity="secondary" onClick={openProjectAddDialog} />
                      ) : (
                        <span className="panel-header__note">
                          <i className="pi pi-info-circle" /> Inherited subsystems are auto-created from the equipment type.
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="panel-table-wrap">
                    <DataTable
                      value={displayedProjectRows}
                      loading={projectLoading}
                      className="compact-table master-data-table"
                      dataKey="id"
                      paginator
                      first={tableFirst}
                      rows={tableRows}
                      rowsPerPageOptions={MMS_MASTER_TABLE_ROWS_OPTIONS}
                      paginatorTemplate={MMS_MASTER_TABLE_PAGINATOR_TEMPLATE}
                      currentPageReportTemplate="Showing {first} to {last} of {totalRecords} entries"
                      onPage={(event) => {
                        setTableFirst(event.first ?? 0);
                        setTableRows(event.rows ?? MMS_MASTER_TABLE_ROWS);
                      }}
                      scrollable
                      scrollHeight="flex"
                      showGridlines
                      emptyMessage="No records found."
                    >
                      <Column
                        header="#"
                        headerClassName="col-index"
                        bodyClassName="col-index"
                        body={(_, options) => (options.rowIndex ?? 0) + 1}
                      />
                      {projectLevel === 'projectFacility' ? (
                        <Column field="projectName" header="Project" headerClassName="col-path" bodyClassName="path-cell" />
                      ) : null}
                      {projectLevel === 'projectFacility' ? (
                        <Column
                          header="Facility Type"
                          headerClassName="col-path"
                          body={(row: MmsProjectTableRow) => <TypeLinkBadge label={row.facilityTypeName} />}
                        />
                      ) : null}
                      {projectLevel === 'projectFacility' ? (
                        <Column field="facilityInstanceName" header="Instance Name" headerClassName="col-name" bodyClassName="name-cell" />
                      ) : null}
                      {projectLevel === 'projectEquipment' ? (
                        <Column field="facilityInstanceName" header="Facility Instance" headerClassName="col-path" bodyClassName="path-cell" />
                      ) : null}
                      {projectLevel === 'projectEquipment' ? (
                        <Column
                          header="Equipment Type"
                          headerClassName="col-path"
                          body={(row: MmsProjectTableRow) => <TypeLinkBadge label={row.equipmentTypeName} />}
                        />
                      ) : null}
                      {projectLevel === 'projectEquipment' ? (
                        <Column field="equipmentInstanceName" header="Instance Name" headerClassName="col-name" bodyClassName="name-cell" />
                      ) : null}
                      {projectLevel === 'projectEquipment' ? (
                        <Column
                          header="Inherited Subsystems"
                          headerClassName="col-code"
                          body={(row: MmsProjectTableRow) => (
                            <Tag
                              value={`${row.inheritedSubsystemCount ?? 0} auto-created`}
                              severity="success"
                              rounded
                              className="type-link-badge"
                            />
                          )}
                        />
                      ) : null}
                      {projectLevel === 'projectSubsystem' ? (
                        <Column field="facilityInstanceName" header="Facility Instance" headerClassName="col-path" bodyClassName="path-cell" />
                      ) : null}
                      {projectLevel === 'projectSubsystem' ? (
                        <Column field="equipmentInstanceName" header="Equipment Instance" headerClassName="col-path" bodyClassName="path-cell" />
                      ) : null}
                      {projectLevel === 'projectSubsystem' ? (
                        <Column field="masterSubsystemName" header="Subsystem" headerClassName="col-name" bodyClassName="name-cell" />
                      ) : null}
                      {projectLevel === 'projectSubsystem' ? (
                        <Column field="disciplineName" header="Discipline" headerClassName="col-path" bodyClassName="path-cell" />
                      ) : null}
                      {projectLevel === 'projectSubsystem' ? (
                        <Column
                          header="Source"
                          headerClassName="col-path"
                          body={(row: MmsProjectTableRow) => <TypeLinkBadge label={row.sourceLabel} />}
                        />
                      ) : null}
                      {projectLevel === 'project' ? (
                        <Column field="name" header="Name" headerClassName="col-name" bodyClassName="name-cell" />
                      ) : null}
                      {!projectReadOnly ? (
                        <Column header="Actions" headerClassName="col-actions" bodyClassName="actions" body={projectActionsBody} />
                      ) : null}
                    </DataTable>
                  </div>

                  <p className="table-note">
                    {displayedProjectRows.length === projectRows.length
                      ? `${projectRows.length} entries`
                      : `${displayedProjectRows.length} of ${projectRows.length} entries match search`}
                    {projectReadOnly ? ' — Inherited subsystems are auto-created from the equipment type.' : ''}
                  </p>
                </div>
              </div>
            ) : null}

              </div>
            </div>
          </section>
        </div>
      </section>

      <Dialog
        header={`${projectDialog.mode === 'add' ? 'Add' : 'Edit'} ${projectDialog.levelLabel}`}
        visible={projectDialogVisible}
        onHide={() => setProjectDialogVisible(false)}
        modal
        draggable={false}
        style={{ width: '36rem' }}
        contentStyle={{ overflow: 'visible' }}
        className="master-dialog"
        footer={
          <div>
            <Button label="Cancel" severity="secondary" outlined disabled={projectSaving} onClick={() => setProjectDialogVisible(false)} />
            <Button label="Save" severity="success" loading={projectSaving} onClick={() => void saveProjectDialog()} />
          </div>
        }
      >
        <div className="dialog-form">
          {projectDialog.level === 'projectFacility' ? (
            <>
              <div className="field">
                <label>Project <span className="required">*</span></label>
                <DialogIconField icon="pi pi-briefcase">
                  <Dropdown
                    value={projectDialog.projectId}
                    options={projectOptions}
                    onChange={(event) =>
                      setProjectDialog((prev) =>
                        refreshProjectDialogAfterParentChange(projects, prev, {
                          projectId: event.value ?? null,
                          facilityTypeId: null,
                        }),
                      )
                    }
                    optionLabel="label"
                    optionValue="value"
                    placeholder="Select project"
                    filter
                    appendTo={document.body}
                    className="w-full"
                  />
                </DialogIconField>
              </div>
              <div className="field">
                <label>Facility Type <span className="required">*</span></label>
                <DialogIconField icon="pi pi-building">
                  <Dropdown
                    value={projectDialog.facilityTypeId}
                    options={facilityOptions}
                    onChange={(event) =>
                      setProjectDialog((prev) =>
                        refreshProjectDialogAfterParentChange(projects, prev, {
                          facilityTypeId: event.value ?? null,
                        }),
                      )
                    }
                    optionLabel="label"
                    optionValue="value"
                    placeholder="Select facility type"
                    filter
                    appendTo={document.body}
                    className="w-full"
                  />
                </DialogIconField>
              </div>
            </>
          ) : null}

          {projectDialog.level === 'projectEquipment' ? (
            <>
              <div className="field">
                <label>Project <span className="required">*</span></label>
                <DialogIconField icon="pi pi-briefcase">
                  <Dropdown
                    value={projectDialog.projectId}
                    options={projectOptions}
                    onChange={(event) =>
                      setProjectDialog((prev) =>
                        refreshProjectDialogAfterParentChange(projects, prev, {
                          projectId: event.value ?? null,
                          projectFacilityId: null,
                          equipmentTypeId: null,
                        }),
                      )
                    }
                    optionLabel="label"
                    optionValue="value"
                    placeholder="Select project"
                    filter
                    appendTo={document.body}
                    className="w-full"
                  />
                </DialogIconField>
              </div>
              <div className="field">
                <label>Facility Instance <span className="required">*</span></label>
                <DialogIconField icon="pi pi-building">
                  <Dropdown
                    value={projectDialog.projectFacilityId}
                    options={dialogProjectFacilityOptions}
                    onChange={(event) =>
                      setProjectDialog((prev) =>
                        refreshProjectDialogAfterParentChange(projects, prev, {
                          projectFacilityId: event.value ?? null,
                          equipmentTypeId: null,
                        }),
                      )
                    }
                    optionLabel="label"
                    optionValue="value"
                    placeholder="Select facility instance"
                    filter
                    disabled={projectDialog.projectId == null}
                    appendTo={document.body}
                    className="w-full"
                  />
                </DialogIconField>
              </div>
              <div className="field">
                <label>Equipment Type <span className="required">*</span></label>
                <DialogIconField icon="pi pi-cog">
                  <Dropdown
                    value={projectDialog.equipmentTypeId}
                    options={dialogEquipmentTypeOptions}
                    onChange={(event) =>
                      setProjectDialog((prev) =>
                        refreshProjectDialogAfterParentChange(projects, prev, {
                          equipmentTypeId: event.value ?? null,
                        }),
                      )
                    }
                    optionLabel="label"
                    optionValue="value"
                    placeholder="Select equipment type"
                    filter
                    disabled={projectDialog.projectFacilityId == null}
                    appendTo={document.body}
                    className="w-full"
                  />
                </DialogIconField>
              </div>
            </>
          ) : null}

          <div className="field">
            <label>
              {projectDialog.level === 'project'
                ? 'Name'
                : projectDialog.level === 'projectFacility'
                  ? 'Instance Name'
                  : 'Instance Name'}{' '}
              <span className="required">*</span>
            </label>

            {projectDialog.mode === 'edit' ? (
              <DialogIconField icon="pi pi-pencil" invalid={projectDialogSubmitted && !projectDialog.name.trim()}>
                <InputText
                  value={projectDialog.name}
                  onChange={(event) => setProjectDialog((prev) => ({ ...prev, name: event.target.value }))}
                  placeholder="Enter name"
                  className="w-full"
                />
              </DialogIconField>
            ) : (
              <>
                {showProjectNameModeToggle ? (
                  <div className="name-mode-buttons">
                    <button
                      type="button"
                      className={`name-mode-btn${projectDialog.nameMode === 'existing' ? ' active' : ''}`}
                      onClick={() => setProjectNameMode('existing')}
                    >
                      Link existing
                    </button>
                    <button
                      type="button"
                      className={`name-mode-btn${projectDialog.nameMode === 'new' ? ' active' : ''}`}
                      onClick={() => setProjectNameMode('new')}
                    >
                      Create new
                    </button>
                  </div>
                ) : null}

                {projectDialog.nameMode === 'existing' && showProjectNameModeToggle ? (
                  <>
                    <DialogIconField icon="pi pi-link" invalid={projectDialogSubmitted && !projectDialog.name.trim()}>
                      <Dropdown
                        value={projectDialog.name}
                        options={projectNameOptions.map((name) => ({ label: name, value: name }))}
                        onChange={(event) => setProjectDialog((prev) => ({ ...prev, name: event.value ?? '' }))}
                        optionLabel="label"
                        optionValue="value"
                        placeholder="Select existing name"
                        filter
                        appendTo={document.body}
                        className="w-full"
                      />
                    </DialogIconField>
                    {projectNameOptions.length === 0 ? (
                      <small className="field-hint">
                        No unused names found for this combination. Switch to Create new to enter a name.
                      </small>
                    ) : (
                      <small className="field-hint">
                        Reuse a name from another project or facility instance.
                      </small>
                    )}
                  </>
                ) : (
                  <DialogIconField icon="pi pi-pencil" invalid={projectDialogSubmitted && !projectDialog.name.trim()}>
                    <InputText
                      value={projectDialog.name}
                      onChange={(event) => setProjectDialog((prev) => ({ ...prev, name: event.target.value }))}
                      placeholder="Enter name"
                      className="w-full"
                    />
                  </DialogIconField>
                )}
              </>
            )}

            {projectDialogSubmitted && !projectDialog.name.trim() ? (
              <small className="field-error">Name is required.</small>
            ) : null}
            {projectDuplicateNameMessage ? <small className="field-error">{projectDuplicateNameMessage}</small> : null}
          </div>

          <div className="field field--checkbox">
            <Checkbox inputId="project-active" checked={projectDialog.isActive} onChange={(event) => setProjectDialog((prev) => ({ ...prev, isActive: !!event.checked }))} />
            <label htmlFor="project-active">Active</label>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
