import { useCallback } from 'react';
import { Button } from 'primereact/button';
import { Dropdown, type DropdownChangeEvent } from 'primereact/dropdown';
import { InputText } from 'primereact/inputtext';
import { InputTextarea } from 'primereact/inputtextarea';
import { MultiSelect, type MultiSelectChangeEvent } from 'primereact/multiselect';
import { useAppToast } from '@/hooks/useAppToast';
import type { MetaField } from '@/types/kms.types';
import { useDocumentUploadWizard } from './useDocumentUploadWizard';
import './DocumentUpload.scss';

export default function DocumentUpload() {
  const toast = useAppToast();

  const onWarn = useCallback((detail: string) => toast.warn(detail, 'Validation'), [toast]);
  const onSuccess = useCallback((detail: string) => toast.success(detail, 'Document created'), [toast]);
  const onError = useCallback((detail: string) => toast.error(detail, 'Submit failed'), [toast]);

  const wizard = useDocumentUploadWizard({ onWarn, onSuccess, onError });

  const renderMetaField = (field: MetaField) => {
    const invalid = wizard.isMetaFieldInvalid(field);

    if (field.control === 'dropdown') {
      return (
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
            disabled={false}
            appendTo={document.body}
            className="field-control"
            onChange={(event: DropdownChangeEvent) =>
              wizard.updateMetaField(field.keyName, (current) => ({
                ...current,
                value: event.value as number | null,
              }))
            }
          />
        </div>
      );
    }

    if (field.control === 'multiselect') {
      const selectedOptions = wizard.selectedMultiOptions(field);

      return (
        <>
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
              className="field-control"
              onChange={(event: MultiSelectChangeEvent) =>
                wizard.updateMetaField(field.keyName, (current) => ({
                  ...current,
                  value: (event.value as number[]) ?? [],
                }))
              }
            />
          </div>
          {selectedOptions.length > 0 && (
            <div className="meta-chips">
              {selectedOptions.map((option) => (
                <span key={option.value} className="meta-chip">
                  {option.label}
                  <button
                    type="button"
                    className="meta-chip__remove"
                    onClick={() => wizard.removeMultiValue(field, option.value)}
                    aria-label={`Remove ${option.label}`}
                  >
                    <i className="pi pi-times" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </>
      );
    }

    if (field.control === 'tags') {
      const tags = wizard.tagValues(field);

      return (
        <>
          <div className={`icon-field${invalid ? ' icon-field--invalid' : ''}`}>
            <span className="icon-field__icon">
              <i className="pi pi-tags" />
            </span>
            <InputText
              value={field.draft}
              placeholder="Type keyword and press Enter"
              onChange={(event) =>
                wizard.updateMetaField(field.keyName, (current) => ({
                  ...current,
                  draft: event.target.value,
                }))
              }
              onKeyDown={(event) => wizard.addTag(event, field)}
              onBlur={() => wizard.onTagBlur(field)}
            />
          </div>
          {tags.length > 0 && (
            <div className="meta-chips">
              {tags.map((tag) => (
                <span key={tag} className="meta-chip">
                  {tag}
                  <button
                    type="button"
                    className="meta-chip__remove"
                    onClick={() => wizard.removeTag(field, tag)}
                    aria-label={`Remove ${tag}`}
                  >
                    <i className="pi pi-times" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </>
      );
    }

    return (
      <div className={`icon-field${invalid ? ' icon-field--invalid' : ''}`}>
        <span className="icon-field__icon">
          <i className="pi pi-pencil" />
        </span>
        <InputText
          value={String(field.value ?? '')}
          placeholder={`Enter ${field.displayName}`}
          onChange={(event) =>
            wizard.updateMetaField(field.keyName, (current) => ({
              ...current,
              value: event.target.value,
            }))
          }
        />
      </div>
    );
  };

  return (
    <section className={`doc-upload-screen${wizard.loading ? ' loading' : ''}`}>
      <div className="page-shell">
        <header className="page-header">
          <div className="page-header__icon">
            <i className="pi pi-cloud-upload" />
          </div>
          <div className="page-header__text">
            <h1>Document Upload</h1>
            <p>Classify, capture details, add metadata, and submit documents.</p>
          </div>
        </header>

        <div className="wizard-card">
          <div className="wizard-steps">
            {wizard.steps.map((step, index) => (
              <button
                key={step.key}
                type="button"
                className={`wizard-step${index === wizard.activeStepIndex ? ' active' : ''}${index < wizard.activeStepIndex ? ' completed' : ''}`}
                disabled={index > wizard.activeStepIndex}
                onClick={() => wizard.goToStep(index)}
              >
                <span className="wizard-step__index">{index + 1}</span>
                <span className="wizard-step__label">{step.label}</span>
              </button>
            ))}
          </div>

          <div className="wizard-body">
            {wizard.activeStep.key === 'classification' && (
              <div className="step-panel">
                <h2>Classification</h2>
                <p className="step-subtitle">Select the document category and plant system details.</p>

                <div className="form-grid form-narrow">
                  <div className="field">
                    <label>
                      Discipline <span className="required">*</span>
                    </label>
                    <div
                      className={`icon-field${wizard.submitted && wizard.disciplineId == null ? ' icon-field--invalid' : ''}`}
                    >
                      <span className="icon-field__icon">
                        <i className="pi pi-sitemap" />
                      </span>
                      <Dropdown
                        value={wizard.disciplineId}
                        options={wizard.disciplineOptions}
                        optionLabel="label"
                        optionValue="value"
                        placeholder="Select discipline"
                        filter
                        appendTo={document.body}
                        className="field-control"
                        onChange={(event: DropdownChangeEvent) =>
                          wizard.onDisciplineChange(event.value as number | null)
                        }
                      />
                    </div>
                    {wizard.submitted && wizard.disciplineId == null && (
                      <small className="field-error">Discipline is required.</small>
                    )}
                  </div>

                  <div className="field">
                    <label>
                      Sub Category <span className="required">*</span>
                    </label>
                    <div
                      className={`icon-field${wizard.submitted && wizard.subCategoryId == null ? ' icon-field--invalid' : ''}`}
                    >
                      <span className="icon-field__icon">
                        <i className="pi pi-share-alt" />
                      </span>
                      <Dropdown
                        value={wizard.subCategoryId}
                        options={wizard.subCategoryOptions}
                        optionLabel="label"
                        optionValue="value"
                        placeholder="Select sub category"
                        filter
                        disabled={wizard.disciplineId == null}
                        appendTo={document.body}
                        className="field-control"
                        onChange={(event: DropdownChangeEvent) =>
                          wizard.onSubCategoryChange(event.value as number | null)
                        }
                      />
                    </div>
                    {wizard.submitted && wizard.subCategoryId == null && (
                      <small className="field-error">Sub category is required.</small>
                    )}
                  </div>

                  <div className="field">
                    <label>
                      Component Type <span className="required">*</span>
                    </label>
                    <div
                      className={`icon-field${wizard.submitted && wizard.componentTypeId == null ? ' icon-field--invalid' : ''}`}
                    >
                      <span className="icon-field__icon">
                        <i className="pi pi-cog" />
                      </span>
                      <Dropdown
                        value={wizard.componentTypeId}
                        options={wizard.componentTypeOptions}
                        optionLabel="label"
                        optionValue="value"
                        placeholder="Select component type"
                        filter
                        disabled={wizard.subCategoryId == null}
                        appendTo={document.body}
                        className="field-control"
                        onChange={(event: DropdownChangeEvent) =>
                          wizard.onComponentTypeChange(event.value as number | null)
                        }
                      />
                    </div>
                    {wizard.submitted && wizard.componentTypeId == null && (
                      <small className="field-error">Component type is required.</small>
                    )}
                  </div>

                  <div className="field">
                    <label>
                      Document Type <span className="required">*</span>
                    </label>
                    <div
                      className={`icon-field${wizard.submitted && wizard.documentTypeId == null ? ' icon-field--invalid' : ''}`}
                    >
                      <span className="icon-field__icon">
                        <i className="pi pi-file" />
                      </span>
                      <Dropdown
                        value={wizard.documentTypeId}
                        options={wizard.documentTypeOptions}
                        optionLabel="label"
                        optionValue="value"
                        placeholder="Select document type"
                        filter
                        disabled={wizard.componentTypeId == null}
                        appendTo={document.body}
                        className="field-control"
                        onChange={(event: DropdownChangeEvent) =>
                          wizard.setDocumentTypeId(event.value as number | null)
                        }
                      />
                    </div>
                    {wizard.submitted && wizard.documentTypeId == null && (
                      <small className="field-error">Document type is required.</small>
                    )}
                  </div>
                </div>

                {wizard.classificationPath && (
                  <div className="path-banner">
                    <i className="pi pi-info-circle" />
                    <p>
                      You are adding document under: <strong>{wizard.classificationPath}</strong>
                    </p>
                  </div>
                )}
              </div>
            )}

            {wizard.activeStep.key === 'details' && (
              <div className="step-panel">
                <h2>Document Details</h2>
                <p className="step-subtitle">Enter document information and upload the file.</p>

                <div className="form-grid two-col form-mid">
                  <div className="field">
                    <label>
                      Title <span className="required">*</span>
                    </label>
                    <div
                      className={`icon-field${wizard.submitted && !wizard.title.trim() ? ' icon-field--invalid' : ''}`}
                    >
                      <span className="icon-field__icon">
                        <i className="pi pi-pencil" />
                      </span>
                      <InputText
                        value={wizard.title}
                        placeholder="Enter document title"
                        onChange={(event) => wizard.setTitle(event.target.value)}
                      />
                    </div>
                    {wizard.submitted && !wizard.title.trim() && (
                      <small className="field-error">Title is required.</small>
                    )}
                  </div>

                  <div className="field">
                    <label>Version</label>
                    <div className="icon-field">
                      <span className="icon-field__icon">
                        <i className="pi pi-tag" />
                      </span>
                      <InputText
                        value={wizard.version}
                        placeholder="e.g. 1.0"
                        onChange={(event) => wizard.setVersion(event.target.value)}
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
                        value={wizard.description}
                        rows={3}
                        placeholder="Brief description of the document"
                        onChange={(event) => wizard.setDescription(event.target.value)}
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
                        value={wizard.remarks}
                        rows={2}
                        placeholder="Optional remarks"
                        onChange={(event) => wizard.setRemarks(event.target.value)}
                      />
                    </div>
                  </div>
                </div>

                <div className="upload-section form-mid">
                  <label>
                    Upload File <span className="required">*</span>
                  </label>

                  {!wizard.selectedFile ? (
                    <>
                      <div
                        className="upload-dropzone"
                        onDragOver={wizard.onDragOver}
                        onDrop={wizard.onFileDrop}
                      >
                        <i className="pi pi-cloud-upload" />
                        <p>
                          Drag & drop a file here, or <span>browse</span>
                        </p>
                        <label className="browse-btn">
                          <i className="pi pi-upload" />
                          Choose File
                          <input type="file" onChange={wizard.onFileSelected} />
                        </label>
                      </div>
                      {wizard.submitted && <small className="field-error">File upload is required.</small>}
                    </>
                  ) : (
                    <div className="file-info-card">
                      <div className="file-info-header">
                        <div>
                          <i className="pi pi-file" />
                          <span>{wizard.fileName}</span>
                        </div>
                        <div className="file-info-actions">
                          <label className="change-file-btn">
                            Change
                            <input type="file" onChange={wizard.onFileSelected} />
                          </label>
                          <button
                            type="button"
                            className="clear-file"
                            onClick={wizard.clearFile}
                            aria-label="Remove file"
                          >
                            <i className="pi pi-times" />
                          </button>
                        </div>
                      </div>
                      <div className="auto-fields">
                        <div className="auto-field">
                          <span className="auto-label">File Name</span>
                          <span className="auto-value">{wizard.fileName}</span>
                        </div>
                        <div className="auto-field">
                          <span className="auto-label">Type / Extension</span>
                          <span className="auto-value">
                            {wizard.fileExtension ? `.${wizard.fileExtension}` : wizard.fileType}
                          </span>
                        </div>
                        <div className="auto-field">
                          <span className="auto-label">Size</span>
                          <span className="auto-value">{wizard.fileSizeLabel}</span>
                        </div>
                        <div className="auto-field">
                          <span className="auto-label">MIME Type</span>
                          <span className="auto-value">{wizard.fileType || '—'}</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {wizard.activeStep.key === 'metadata' && (
              <div className="step-panel">
                <h2>Metadata</h2>
                <p className="step-subtitle">Add plant metadata to make the document searchable.</p>

                <div className="form-grid two-col form-mid">
                  {wizard.metaFields.map((field) => (
                    <div key={field.keyName} className="field">
                      <label>
                        {field.displayName}
                        {field.required && <span className="required"> *</span>}
                      </label>
                      {renderMetaField(field)}
                      {wizard.isMetaFieldInvalid(field) && (
                        <small className="field-error">{field.displayName} is required.</small>
                      )}
                    </div>
                  ))}
                </div>

                {wizard.metaFields.length === 0 && (
                  <p className="empty-note">No metadata keys found. Add keys in KMS Masterdata.</p>
                )}
              </div>
            )}

            {wizard.activeStep.key === 'review' && (
              <div className="step-panel">
                <h2>Review & Submit</h2>
                <p className="step-subtitle">Confirm the details below before submitting.</p>

                <div className="review-grid form-mid">
                  <div className="review-card">
                    <h3>Classification</h3>
                    <p className="review-path">{wizard.classificationPath || '—'}</p>
                  </div>

                  <div className="review-card">
                    <h3>Document Details</h3>
                    <div className="review-rows">
                      <div>
                        <span>Title</span>
                        <strong>{wizard.title || '—'}</strong>
                      </div>
                      <div>
                        <span>Version</span>
                        <strong>{wizard.version || '—'}</strong>
                      </div>
                      <div>
                        <span>Description</span>
                        <strong>{wizard.description || '—'}</strong>
                      </div>
                      <div>
                        <span>Remarks</span>
                        <strong>{wizard.remarks || '—'}</strong>
                      </div>
                      <div>
                        <span>File Name</span>
                        <strong>{wizard.fileName || '—'}</strong>
                      </div>
                      <div>
                        <span>Extension</span>
                        <strong>{wizard.fileExtension ? `.${wizard.fileExtension}` : '—'}</strong>
                      </div>
                      <div>
                        <span>Size</span>
                        <strong>{wizard.fileSizeLabel || '—'}</strong>
                      </div>
                    </div>
                  </div>

                  <div className="review-card">
                    <h3>Metadata</h3>
                    <div className="review-rows">
                      {wizard.metaFields.map((field) => (
                        <div key={field.keyName}>
                          <span>{field.displayName}</span>
                          <strong>{wizard.metaValueLabel(field)}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="wizard-footer">
            <div>
              {wizard.activeStepIndex > 0 && (
                <Button label="Back" severity="secondary" outlined onClick={wizard.goBack} />
              )}
            </div>

            <div className="footer-actions">
              {wizard.activeStep.key !== 'review' ? (
                <Button label="Next" severity="success" onClick={wizard.goNext} />
              ) : (
                <Button
                  label="Submit"
                  icon="pi pi-check"
                  severity="success"
                  loading={wizard.submitting}
                  onClick={() => void wizard.submit()}
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
