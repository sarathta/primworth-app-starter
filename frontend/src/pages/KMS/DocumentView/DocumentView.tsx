import { useCallback, useRef } from 'react';
import type { TreeNode } from 'primereact/treenode';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { DataTable, type DataTableSortEvent } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Dropdown, type DropdownChangeEvent } from 'primereact/dropdown';
import { InputText } from 'primereact/inputtext';
import { InputTextarea } from 'primereact/inputtextarea';
import { MultiSelect, type MultiSelectChangeEvent } from 'primereact/multiselect';
import { Tag } from 'primereact/tag';
import { Tree } from 'primereact/tree';
import { useAppToast } from '@/hooks/useAppToast';
import type {
  EditMetaField,
  KmsHierarchyDocument,
  KmsHierarchyDocumentCount,
  MetaFilterField,
} from '@/types/kms.types';
import { chipValues } from '@/utils/kms/kmsHelpers';
import {
  classificationPath,
  filterTagValues,
  formatDocumentFileSize,
  hasFilterValue,
  previewFileIcon,
  previewFileLabel,
  resolveFileExtension,
} from '@/utils/kms/documentViewUtils';
import { useDocumentView } from './useDocumentView';
import './DocumentView.scss';

function TreeNodeTemplate({ node }: { node: TreeNode }) {
  const data = node.data as KmsHierarchyDocumentCount | undefined;
  const hasChildren = !!node.children?.length;
  const isExpanded = !!node.expanded;

  return (
    <span className={`tree-node${!hasChildren ? ' tree-node--leaf' : ''}`}>
      <span
        className={[
          'tree-node__icon-wrap',
          hasChildren && isExpanded ? 'tree-node__icon-wrap--open' : '',
          hasChildren ? 'tree-node__icon-wrap--folder' : 'tree-node__icon-wrap--leaf',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <i
          className={[
            'pi tree-node__icon',
            hasChildren && isExpanded ? 'pi-folder-open' : '',
            hasChildren && !isExpanded ? 'pi-folder' : '',
            !hasChildren ? 'pi-file' : '',
          ]
            .filter(Boolean)
            .join(' ')}
        />
      </span>
      <span className="tree-node__label" title={data?.name || node.label}>
        {data?.name || node.label}
      </span>
      <span className="tree-node__count">{data?.documentCount ?? 0}</span>
    </span>
  );
}

export default function DocumentView() {
  const toast = useAppToast();
  const importInputRef = useRef<HTMLInputElement>(null);

  const onWarn = useCallback((detail: string) => toast.warn(detail, 'Notice'), [toast]);
  const onSuccess = useCallback(
    (detail: string, summary?: string) => toast.success(detail, summary),
    [toast],
  );
  const onError = useCallback(
    (detail: string, summary?: string) => toast.error(detail, summary),
    [toast],
  );

  const view = useDocumentView({ onWarn, onSuccess, onError });

  const nodeTemplate = useCallback((node: TreeNode) => <TreeNodeTemplate node={node} />, []);

  const confirmDeleteDocument = useCallback(
    (event: React.MouseEvent, doc: KmsHierarchyDocument) => {
      event.stopPropagation();
      const title = doc.title || doc.fileName || 'this document';
      confirmDialog({
        header: 'Delete Confirmation',
        message: `Are you sure you want to delete "${title}"? This cannot be undone.`,
        icon: 'pi pi-exclamation-triangle',
        acceptClassName: 'p-button-danger',
        acceptLabel: 'Delete',
        rejectLabel: 'Cancel',
        accept: () => void view.deleteDocument(doc),
      });
    },
    [view],
  );

  const renderFilterField = (field: MetaFilterField) => {
    const active = hasFilterValue(field);

    return (
      <div key={field.id} className={`filter-field${active ? ' filter-field--active' : ''}`}>
        <label>{field.displayName}</label>

        {field.control === 'dropdown' ? (
          <div className={`icon-field${active ? ' icon-field--active' : ''}`}>
            <span className="icon-field__icon">
              <i className="pi pi-list" />
            </span>
            <Dropdown
              value={field.value}
              options={field.options}
              optionLabel="label"
              optionValue="value"
              placeholder={`Select ${field.displayName}`}
              filter
              showClear
              appendTo={document.body}
              className="filter-control"
              onChange={(event: DropdownChangeEvent) =>
                view.updateFilterField(field.id, (current) => ({
                  ...current,
                  value: event.value as number | null,
                }))
              }
            />
          </div>
        ) : field.control === 'multiselect' ? (
          <div className={`icon-field${active ? ' icon-field--active' : ''}`}>
            <span className="icon-field__icon">
              <i className="pi pi-tags" />
            </span>
            <MultiSelect
              value={field.value}
              options={field.options}
              optionLabel="label"
              optionValue="value"
              placeholder={`Select ${field.displayName}`}
              filter
              display="chip"
              appendTo={document.body}
              className="filter-control"
              onChange={(event: MultiSelectChangeEvent) =>
                view.updateFilterField(field.id, (current) => ({
                  ...current,
                  value: (event.value as number[]) ?? [],
                }))
              }
            />
          </div>
        ) : field.control === 'tags' ? (
          <>
            <div className={`icon-field${active ? ' icon-field--active' : ''}`}>
              <span className="icon-field__icon">
                <i className="pi pi-tags" />
              </span>
              <InputText
                value={field.draft}
                placeholder="Type tag and press Enter"
                onChange={(event) =>
                  view.updateFilterField(field.id, (current) => ({
                    ...current,
                    draft: event.target.value,
                  }))
                }
                onKeyDown={(event) => view.addFilterTag(event, field)}
                onBlur={() => view.onFilterTagBlur(field)}
              />
            </div>
            {filterTagValues(field).length > 0 ? (
              <div className="meta-chips">
                {filterTagValues(field).map((tag) => (
                  <span key={tag} className="meta-chip meta-chip--base">
                    {tag}
                    <button
                      type="button"
                      className="meta-chip__remove"
                      onClick={() => view.removeFilterTag(field, tag)}
                      aria-label={`Remove ${tag}`}
                    >
                      <i className="pi pi-times" />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}
          </>
        ) : (
          <div className={`icon-field${active ? ' icon-field--active' : ''}`}>
            <span className="icon-field__icon">
              <i className="pi pi-pencil" />
            </span>
            <InputText
              value={String(field.value ?? '')}
              placeholder={`Enter ${field.displayName}`}
              onChange={(event) =>
                view.updateFilterField(field.id, (current) => ({
                  ...current,
                  value: event.target.value,
                }))
              }
            />
          </div>
        )}
      </div>
    );
  };

  const renderEditMetaField = (field: EditMetaField) => {
    const invalid = view.isEditMetaInvalid(field);

    return (
      <div key={field.id} className="field">
        <label>
          {field.displayName}
          {field.required ? <span className="required"> *</span> : null}
        </label>

        {field.control === 'dropdown' ? (
          <div className={`icon-field${invalid ? ' icon-field--invalid' : ''}`}>
            <span className="icon-field__icon">
              <i className="pi pi-list" />
            </span>
            <Dropdown
              value={field.value}
              options={field.options}
              optionLabel="label"
              optionValue="value"
              placeholder={`Select ${field.displayName}`}
              filter
              showClear={!field.required}
              appendTo={document.body}
              className="w-full"
              onChange={(event: DropdownChangeEvent) =>
                view.updateEditMetaField(field.id, (current) => ({
                  ...current,
                  value: event.value as number | null,
                }))
              }
            />
          </div>
        ) : field.control === 'multiselect' ? (
          <div className={`icon-field${invalid ? ' icon-field--invalid' : ''}`}>
            <span className="icon-field__icon">
              <i className="pi pi-tags" />
            </span>
            <MultiSelect
              value={field.value}
              options={field.options}
              optionLabel="label"
              optionValue="value"
              placeholder={`Select ${field.displayName}`}
              filter
              display="chip"
              showClear={!field.required}
              appendTo={document.body}
              className="w-full"
              onChange={(event: MultiSelectChangeEvent) =>
                view.updateEditMetaField(field.id, (current) => ({
                  ...current,
                  value: (event.value as number[]) ?? [],
                }))
              }
            />
          </div>
        ) : field.control === 'tags' ? (
          <>
            <div className={`icon-field${invalid ? ' icon-field--invalid' : ''}`}>
              <span className="icon-field__icon">
                <i className="pi pi-tags" />
              </span>
              <InputText
                value={field.draft}
                placeholder="Type keyword and press Enter"
                onChange={(event) =>
                  view.updateEditMetaField(field.id, (current) => ({
                    ...current,
                    draft: event.target.value,
                  }))
                }
                onKeyDown={(event) => view.addEditTag(event, field)}
                onBlur={() => view.onEditTagBlur(field)}
              />
            </div>
            {filterTagValues(field).length > 0 ? (
              <div className="meta-chips">
                {filterTagValues(field).map((tag) => (
                  <span key={tag} className="meta-chip">
                    {tag}
                    <button
                      type="button"
                      className="meta-chip__remove"
                      onClick={() => view.removeEditTag(field, tag)}
                      aria-label={`Remove ${tag}`}
                    >
                      <i className="pi pi-times" />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}
          </>
        ) : (
          <div className={`icon-field${invalid ? ' icon-field--invalid' : ''}`}>
            <span className="icon-field__icon">
              <i className="pi pi-pencil" />
            </span>
            <InputText
              value={String(field.value ?? '')}
              placeholder={`Enter ${field.displayName}`}
              onChange={(event) =>
                view.updateEditMetaField(field.id, (current) => ({
                  ...current,
                  value: event.target.value,
                }))
              }
            />
          </div>
        )}

        {invalid ? <small className="field-error">{field.displayName} is required.</small> : null}
      </div>
    );
  };

  const actionsBody = (doc: KmsHierarchyDocument) => (
    <div className="row-actions" onClick={(event) => event.stopPropagation()}>
      <button
        type="button"
        className="action-btn view"
        title="View"
        aria-label={`View ${doc.title || 'document'}`}
        onClick={() => void view.viewDocument(doc)}
      >
        <i className="pi pi-eye" />
      </button>
      <button
        type="button"
        className="action-btn edit"
        title="Edit"
        aria-label={`Edit ${doc.title || 'document'}`}
        onClick={(event) => {
          event.stopPropagation();
          view.openEditDocument(doc);
        }}
      >
        <i className="pi pi-pen-to-square" />
      </button>
      <button
        type="button"
        className="action-btn download"
        title="Download"
        aria-label={`Download ${doc.title || 'document'}`}
        disabled={view.downloadingDocumentId === doc.documentId}
        onClick={() => void view.downloadDocument(doc)}
      >
        <i
          className={`pi ${
            view.downloadingDocumentId === doc.documentId ? 'pi-spin pi-spinner' : 'pi-download'
          }`}
        />
      </button>
      <button
        type="button"
        className="action-btn delete"
        title="Delete"
        aria-label={`Delete ${doc.title || 'document'}`}
        disabled={view.deletingDocumentId === doc.documentId}
        onClick={(event) => confirmDeleteDocument(event, doc)}
      >
        <i
          className={`pi ${
            view.deletingDocumentId === doc.documentId ? 'pi-spin pi-spinner' : 'pi-trash'
          }`}
        />
      </button>
    </div>
  );

  const doc = view.detailsDoc;

  return (
    <>
      <ConfirmDialog />
      <section className={`document-view-root doc-view-screen${view.loading ? ' loading' : ''}`}>
        <div className="page-shell">
          <header className="page-header">
            <div className="page-header__icon">
              <i className="pi pi-folder-open" />
            </div>
            <div className="page-header__text">
              <h1>Document View</h1>
              <p>Browse documents by classification, filter metadata, and manage records.</p>
            </div>
            <div className="page-header__actions">
              <div className="doc-count-tab" title="Total documents in repository">
                <span className="doc-count-tab__icon">
                  <i className="pi pi-file" />
                </span>
                <div className="doc-count-tab__meta">
                  <span className="doc-count-tab__label">Total Documents</span>
                  <strong className="doc-count-tab__value">{view.totalDocumentCount}</strong>
                </div>
              </div>
            </div>
          </header>

          <div className={`view-layout${doc ? ' view-layout--details' : ''}`}>
            <aside className="classification-panel">
              <div className="panel-title">
                <i className="pi pi-sitemap" />
                <span>Classification (Hierarchy)</span>
              </div>

              <div className="tree-wrap">
                <Tree
                  value={view.treeNodes}
                  loading={view.hierarchyLoading}
                  selectionMode="single"
                  selectionKeys={view.selectedNodeKey}
                  onSelectionChange={(event) =>
                    view.setSelectedNodeKey(
                      event.value != null && event.value !== '' ? String(event.value) : null,
                    )
                  }
                  filter
                  filterPlaceholder="Search classification..."
                  nodeTemplate={nodeTemplate}
                  onSelect={(event) => view.onTreeSelect(event.node)}
                  onUnselect={() => view.onTreeUnselect()}
                  className="classification-tree"
                />
              </div>
            </aside>

            <div className="content-panel">
              <section className="filters-card">
                <div className="filters-card__header">
                  <div className="filters-card__title">
                    <span className="filters-card__icon">
                      <i className="pi pi-sliders-h" />
                    </span>
                    <div className="filters-card__heading">
                      <h2>Metadata Filters</h2>
                      <p>Refine results by metadata filters.</p>
                    </div>
                  </div>

                  <div className="filters-card__actions">
                    {view.activeFilterCount > 0 ? (
                      <>
                        <span className="filters-card__badge">{view.activeFilterCount} active</span>
                        <button type="button" className="filters-clear-btn" onClick={view.clearMetadataFilters}>
                          <i className="pi pi-times" />
                          Clear
                        </button>
                      </>
                    ) : null}
                  </div>
                </div>

                {view.filterFields.length ? (
                  <div className="filters-card__body">
                    <div className="filters-grid">{view.filterFields.map(renderFilterField)}</div>
                  </div>
                ) : (
                  <div className="filters-card__empty">
                    <i className="pi pi-info-circle" />
                    <span>No metadata fields configured.</span>
                  </div>
                )}
              </section>

              <section className="results-card">
                <div className="results-toolbar">
                  <div className="results-summary">
                    <h2>Search Results</h2>
                    {view.selectedHierarchy ? (
                      <span className="results-selection">
                        · {view.selectedHierarchy.name} ({view.selectedHierarchy.documentCount} documents)
                      </span>
                    ) : (
                      <span className="results-selection">· All documents</span>
                    )}
                  </div>

                  <div className="results-search">
                    <div className="icon-field icon-field--search">
                      <span className="icon-field__icon">
                        <i className="pi pi-search" />
                      </span>
                      <InputText
                        value={view.tableSearch}
                        placeholder="Search title, metadata..."
                        onChange={(event) => view.setTableSearch(event.target.value)}
                      />
                    </div>
                  </div>

                  <div className="results-actions">
                    <Button
                      icon="pi pi-file-excel"
                      severity="secondary"
                      outlined
                      size="small"
                      className="toolbar-icon docview-export-btn"
                      aria-label="Export"
                      tooltip="Export"
                      tooltipOptions={{ position: 'top', appendTo: document.body }}
                      disabled={!view.documents.length}
                      onClick={view.exportDocumentsCsv}
                    />
                    <Button
                      icon="pi pi-upload"
                      severity="secondary"
                      outlined
                      size="small"
                      className="toolbar-icon docview-export-btn"
                      aria-label="Import"
                      tooltip="Import"
                      tooltipOptions={{ position: 'top', appendTo: document.body }}
                      loading={view.documentImporting}
                      disabled={view.documentImporting}
                      onClick={() => importInputRef.current?.click()}
                    />
                    <Button
                      label="Reset All"
                      icon="pi pi-refresh"
                      severity="secondary"
                      outlined
                      size="small"
                      onClick={view.resetAllFilters}
                    />
                    <input
                      ref={importInputRef}
                      type="file"
                      accept=".xlsx,.xls"
                      className="hidden-file-input"
                      onChange={view.onDocumentFileSelected}
                    />
                  </div>
                </div>

                <div className="table-wrap">
                  <DataTable
                    value={view.filteredDocuments}
                    loading={view.documentsLoading}
                    dataKey="documentId"
                    selectionMode="single"
                    metaKeySelection={false}
                    selection={view.detailsDoc}
                    onSelectionChange={(event) => {
                      const doc = event.value as KmsHierarchyDocument | null;
                      if (doc?.documentId) {
                        view.openDocumentDetails(doc);
                        return;
                      }
                      view.closeDocumentDetails();
                    }}
                    paginator
                    rows={view.rowsPerPage}
                    rowsPerPageOptions={[10, 20, 50]}
                    paginatorTemplate="CurrentPageReport FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown"
                    currentPageReportTemplate="Showing {first} to {last} of {totalRecords} documents"
                    scrollable
                    scrollHeight="flex"
                    sortField="uploadedOn"
                    sortOrder={-1}
                    onSort={(event: DataTableSortEvent) => view.onDocumentSort(event)}
                    className="doc-results-table"
                    showGridlines
                    tableStyle={{ minWidth: '72rem' }}
                    emptyMessage={
                      view.selectedHierarchy
                        ? 'No documents found for the selected classification.'
                        : 'Select a classification node to load documents.'
                    }
                    rowClassName={(rowData) =>
                      view.selectedDocumentId === (rowData as KmsHierarchyDocument).documentId
                        ? 'row-selected'
                        : ''
                    }
                  >
                    <Column
                      header="#"
                      style={{ width: '3rem' }}
                      body={(_, options) => (options.rowIndex ?? 0) + 1}
                      bodyClassName="col-index"
                    />
                    <Column
                      header="Title"
                      body={(row: KmsHierarchyDocument) => (
                        <span className="title-cell">
                          <i className="pi pi-file title-cell__icon" />
                          <span className="title-cell__text">{row.title || '—'}</span>
                        </span>
                      )}
                    />
                    <Column
                      field="documentType"
                      header="Document Type"
                      body={(row: KmsHierarchyDocument) => row.documentType || '—'}
                    />
                    <Column
                      header="Area"
                      body={(row: KmsHierarchyDocument) =>
                        chipValues(row.area).length ? (
                          <div className="flex flex-wrap gap-1">
                            {chipValues(row.area).map((chip) => (
                              <Tag key={chip} value={chip} rounded className="type-link-badge" />
                            ))}
                          </div>
                        ) : (
                          '—'
                        )
                      }
                    />
                    <Column
                      header="Version"
                      style={{ width: '5.5rem' }}
                      body={(row: KmsHierarchyDocument) =>
                        row.version ? <Tag value={row.version} severity="info" rounded /> : '—'
                      }
                    />
                    <Column
                      field="uploadedOn"
                      header="Updated On"
                      sortable
                      style={{ width: '7.5rem' }}
                      bodyClassName="col-date"
                    />
                    <Column
                      header="Actions"
                      style={{ width: '8.5rem' }}
                      body={actionsBody}
                    />
                  </DataTable>
                </div>
              </section>
            </div>

            {doc ? (
              <aside className="document-details-panel">
                <div className="details-drawer-header">
                  <span className="details-drawer-header__icon">
                    <i className="pi pi-file" />
                  </span>
                  <span>Document Details</span>
                  <button
                    type="button"
                    className="details-drawer-close"
                    title="Close"
                    aria-label="Close document details"
                    onClick={view.closeDocumentDetails}
                  >
                    <i className="pi pi-times" />
                  </button>
                </div>

                <div className="details-drawer-body">
                  {classificationPath(doc) ? (
                    <div className="details-classification-path">
                      <i className="pi pi-sitemap" />
                      <span title={classificationPath(doc)}>{classificationPath(doc)}</span>
                    </div>
                  ) : null}

                  <div className="details-drawer-section details-drawer-section--general">
                    <div className="details-section-title">
                      <i className="pi pi-info-circle" />
                      <span>General</span>
                    </div>
                    <div className="details-kv">
                      <span>File Name</span>
                      <strong className="details-kv__wrap">
                        {doc.originalFileName || doc.storedFileName || doc.fileName || '—'}
                      </strong>
                    </div>
                    <div className="details-kv">
                      <span>File Path</span>
                      <strong>{doc.fileServerpath || '—'}</strong>
                    </div>
                    <div className="details-kv-inline">
                      <div className="details-kv">
                        <span>Extension</span>
                        <strong>
                          {doc.fileExtension
                            ? doc.fileExtension.startsWith('.')
                              ? doc.fileExtension
                              : `.${doc.fileExtension}`
                            : doc.fileType || '—'}
                        </strong>
                      </div>
                      <div className="details-kv">
                        <span>Size</span>
                        <strong>{formatDocumentFileSize(doc.fileSize)}</strong>
                      </div>
                    </div>
                    <div className="details-kv">
                      <span>Remarks</span>
                      <strong className="details-kv__wrap">{doc.remarks || '—'}</strong>
                    </div>
                  </div>

                  <div className="details-drawer-section details-drawer-section--meta">
                    <div className="details-section-title">
                      <i className="pi pi-tags" />
                      <span>Metadata</span>
                    </div>
                    <div className="details-kv">
                      <span>Component</span>
                      <strong>{doc.componentType || '—'}</strong>
                    </div>
                    <div className="details-kv">
                      <span>Manufacturer</span>
                      <strong>{doc.manufacturer || '—'}</strong>
                    </div>
                    <div className="details-kv">
                      <span>Areas</span>
                      <strong>
                        {chipValues(doc.area).length ? (
                          <span className="area-chip-list">
                            {chipValues(doc.area).map((chip) => (
                              <span key={chip} className="area-chip">
                                {chip}
                              </span>
                            ))}
                          </span>
                        ) : (
                          '—'
                        )}
                      </strong>
                    </div>
                    <div className="details-kv">
                      <span>Equipment</span>
                      <strong>{doc.equipment || '—'}</strong>
                    </div>
                    <div className="details-kv">
                      <span>Keywords</span>
                      <strong>{doc.keywords || '—'}</strong>
                    </div>
                  </div>

                  <div className="details-drawer-preview">
                    <div className="details-drawer-preview__title">
                      <span>
                        <i className="pi pi-eye" /> File Preview
                      </span>
                    </div>

                    <div className="details-drawer-preview__frame">
                      {view.drawerPreviewLoading ? (
                        <div className="details-drawer-preview__empty">
                          <i className="pi pi-spinner pi-spin" />
                          <span>Loading preview...</span>
                        </div>
                      ) : view.drawerPreviewKind === 'image' && view.drawerPreviewUrl ? (
                        <img
                          src={view.drawerPreviewUrl}
                          alt={doc.title || 'Preview'}
                          onError={view.onDrawerPreviewMediaError}
                        />
                      ) : view.drawerPreviewKind === 'iframe' && view.drawerPreviewUrl ? (
                        <iframe
                          src={view.drawerPreviewUrl}
                          title="Document preview"
                          onError={view.onDrawerPreviewMediaError}
                        />
                      ) : (
                        <div className="details-drawer-preview__empty details-drawer-preview__empty--file">
                          <div className="file-type-badge" data-ext={resolveFileExtension(doc)}>
                            <i className={previewFileIcon(doc)} />
                            <strong>{previewFileLabel(doc)}</strong>
                          </div>
                          <span>Inline preview not available for this file type</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="details-drawer-footer">
                  <Button
                    label="Download"
                    icon="pi pi-download"
                    severity="success"
                    className="drawer-action-btn"
                    loading={view.downloadingDocumentId === doc.documentId}
                    onClick={() => void view.downloadDocument(doc)}
                  />
                  <Button
                    label="Open in new tab"
                    icon="pi pi-external-link"
                    severity="success"
                    className="drawer-action-btn"
                    onClick={() => void view.viewDocument(doc)}
                  />
                </div>
              </aside>
            ) : null}
          </div>
        </div>
      </section>

      <Dialog
        visible={view.editVisible}
        modal
        draggable={false}
        header="Edit Document"
        style={{ width: '46rem', maxWidth: '94vw' }}
        className="document-edit-dialog"
        onHide={view.closeEditDialog}
        footer={
          <div className="edit-dialog-footer">
            <Button
              label="Cancel"
              severity="secondary"
              outlined
              disabled={view.editSaving}
              onClick={view.closeEditDialog}
            />
            <Button
              label="Update"
              icon="pi pi-check"
              severity="success"
              loading={view.editSaving}
              onClick={() => void view.saveEditDocument()}
            />
          </div>
        }
      >
        <div className="edit-form">
          <div className="edit-section">
            <h3>Classification</h3>
            <div className="edit-grid">
              <div className="field">
                <label>
                  Discipline <span className="required">*</span>
                </label>
                <Dropdown
                  value={view.editSelectedDisciplineId}
                  options={view.editDisciplineOptions}
                  optionLabel="label"
                  optionValue="value"
                  placeholder="Select Discipline"
                  filter
                  showClear
                  appendTo={document.body}
                  className={`w-full${view.editSubmitted && !view.editSelectedDisciplineId ? ' p-invalid' : ''}`}
                  onChange={(event: DropdownChangeEvent) =>
                    view.onEditDisciplineChange(event.value as number | null)
                  }
                />
                {view.editSubmitted && !view.editSelectedDisciplineId ? (
                  <small className="field-error">Discipline is required.</small>
                ) : null}
              </div>

              <div className="field">
                <label>
                  Sub Category <span className="required">*</span>
                </label>
                <Dropdown
                  value={view.editSelectedSubCategoryId}
                  options={view.editSubCategoryOptions}
                  optionLabel="label"
                  optionValue="value"
                  placeholder="Select Sub Category"
                  filter
                  showClear
                  disabled={!view.editSelectedDisciplineId}
                  appendTo={document.body}
                  className={`w-full${view.editSubmitted && !view.editSelectedSubCategoryId ? ' p-invalid' : ''}`}
                  onChange={(event: DropdownChangeEvent) =>
                    view.onEditSubCategoryChange(event.value as number | null)
                  }
                />
                {view.editSubmitted && !view.editSelectedSubCategoryId ? (
                  <small className="field-error">Sub Category is required.</small>
                ) : null}
              </div>

              <div className="field">
                <label>
                  Component Type <span className="required">*</span>
                </label>
                <Dropdown
                  value={view.editSelectedComponentTypeId}
                  options={view.editComponentTypeOptions}
                  optionLabel="label"
                  optionValue="value"
                  placeholder="Select Component Type"
                  filter
                  showClear
                  disabled={!view.editSelectedSubCategoryId}
                  appendTo={document.body}
                  className={`w-full${view.editSubmitted && !view.editSelectedComponentTypeId ? ' p-invalid' : ''}`}
                  onChange={(event: DropdownChangeEvent) =>
                    view.onEditComponentTypeChange(event.value as number | null)
                  }
                />
                {view.editSubmitted && !view.editSelectedComponentTypeId ? (
                  <small className="field-error">Component Type is required.</small>
                ) : null}
              </div>

              <div className="field">
                <label>
                  Document Type <span className="required">*</span>
                </label>
                <Dropdown
                  value={view.editSelectedDocumentTypeId}
                  options={view.editDocumentTypeOptions}
                  optionLabel="label"
                  optionValue="value"
                  placeholder="Select Document Type"
                  filter
                  showClear
                  disabled={!view.editSelectedComponentTypeId}
                  appendTo={document.body}
                  className={`w-full${view.editSubmitted && !view.editSelectedDocumentTypeId ? ' p-invalid' : ''}`}
                  onChange={(event: DropdownChangeEvent) =>
                    view.setEditSelectedDocumentTypeId(event.value as number | null)
                  }
                />
                {view.editSubmitted && !view.editSelectedDocumentTypeId ? (
                  <small className="field-error">Document Type is required.</small>
                ) : null}
              </div>
            </div>
          </div>

          <div className="edit-section">
            <h3>Document Details</h3>
            <div className="edit-grid">
              <div className="field">
                <label>
                  Title <span className="required">*</span>
                </label>
                <div
                  className={`icon-field${view.editSubmitted && !view.editTitle.trim() ? ' icon-field--invalid' : ''}`}
                >
                  <span className="icon-field__icon">
                    <i className="pi pi-pencil" />
                  </span>
                  <InputText
                    value={view.editTitle}
                    placeholder="Enter title"
                    onChange={(event) => view.setEditTitle(event.target.value)}
                  />
                </div>
                {view.editSubmitted && !view.editTitle.trim() ? (
                  <small className="field-error">Title is required.</small>
                ) : null}
              </div>

              <div className="field">
                <label>Version</label>
                <div className="icon-field">
                  <span className="icon-field__icon">
                    <i className="pi pi-tag" />
                  </span>
                  <InputText
                    value={view.editVersion}
                    placeholder="e.g. 1.0"
                    onChange={(event) => view.setEditVersion(event.target.value)}
                  />
                </div>
              </div>

              <div className="field full-width">
                <label>Description</label>
                <div className="icon-field icon-field--textarea">
                  <span className="icon-field__icon">
                    <i className="pi pi-align-left" />
                  </span>
                  <InputTextarea
                    value={view.editDescription}
                    rows={2}
                    placeholder="Brief description"
                    onChange={(event) => view.setEditDescription(event.target.value)}
                  />
                </div>
              </div>

              <div className="field full-width">
                <label>Remarks</label>
                <div className="icon-field icon-field--textarea">
                  <span className="icon-field__icon">
                    <i className="pi pi-comment" />
                  </span>
                  <InputTextarea
                    value={view.editRemarks}
                    rows={2}
                    placeholder="Optional remarks"
                    onChange={(event) => view.setEditRemarks(event.target.value)}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="edit-section">
            <h3>Metadata</h3>
            {view.editMetaFields.length ? (
              <div className="edit-grid">{view.editMetaFields.map(renderEditMetaField)}</div>
            ) : (
              <p className="edit-empty">No metadata fields configured.</p>
            )}
          </div>

          <div className="edit-section">
            <h3>
              Replace File <span className="section-optional">(optional)</span>
            </h3>
            <div className="replace-file-row">
              {view.editReplaceFileName ? (
                <div className="replace-file-info">
                  <i className="pi pi-file" />
                  <span className="replace-file-name">{view.editReplaceFileName}</span>
                  <button
                    type="button"
                    className="replace-file-clear"
                    onClick={view.clearEditReplaceFile}
                    aria-label="Remove file"
                  >
                    <i className="pi pi-times" />
                  </button>
                </div>
              ) : (
                <label className="replace-file-label" htmlFor="editReplaceFileInput">
                  <i className="pi pi-upload" />
                  <span>Click to select a file to replace</span>
                </label>
              )}
              <input
                id="editReplaceFileInput"
                type="file"
                className="hidden-file-input"
                onChange={view.onEditReplaceFileSelected}
              />
            </div>
          </div>
        </div>
      </Dialog>
    </>
  );
}
