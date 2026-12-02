import { useEffect, useMemo, useState } from 'react';
import { Dialog } from 'primereact/dialog';
import { Tag } from 'primereact/tag';
import { useAppToast } from '@/hooks/useAppToast';
import { mmsEquipmentService } from '@/services/mmsEquipmentService';
import type { MmsProjectEquipmentDetail } from '@/types/mmsEquipment.types';
import { getHttpErrorMessage } from '@/utils/kms/kmsHelpers';

interface PmEquipmentInstanceCellProps {
  name: string;
  onOpen: () => void;
}

export function PmEquipmentInstanceCell({ name, onOpen }: PmEquipmentInstanceCellProps) {
  const label = name?.trim() || '—';

  if (label === '—') {
    return <span>{label}</span>;
  }

  return (
    <button type="button" className="pm-equipment-link" title={`View details for ${label}`} onClick={onOpen}>
      {label}
    </button>
  );
}

interface PmEquipmentDetailDialogProps {
  visible: boolean;
  projectEquipmentId: number | null;
  projectSubsystemId?: number | null;
  onHide: () => void;
}

export default function PmEquipmentDetailDialog({
  visible,
  projectEquipmentId,
  projectSubsystemId = null,
  onHide,
}: PmEquipmentDetailDialogProps) {
  const toast = useAppToast();
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<MmsProjectEquipmentDetail | null>(null);

  useEffect(() => {
    if (!visible || projectEquipmentId == null) {
      setDetail(null);
      return;
    }

    let cancelled = false;

    const loadDetail = async () => {
      setLoading(true);
      try {
        const response = await mmsEquipmentService.getProjectEquipment(
          projectEquipmentId,
          projectSubsystemId,
        );
        if (!cancelled) {
          setDetail(response);
        }
      } catch (error) {
        if (!cancelled) {
          setDetail(null);
          toast.error(getHttpErrorMessage(error, 'Failed to load equipment details.'), 'Error');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadDetail();

    return () => {
      cancelled = true;
    };
  }, [projectEquipmentId, projectSubsystemId, toast, visible]);

  const headerTitle = detail?.name ?? (loading ? 'Loading…' : 'Equipment Details');

  const disciplineNames = useMemo(() => {
    if (!detail) {
      return [];
    }

    return [
      ...new Set(
        detail.subsystems
          .map((subsystem) => subsystem.disciplineName?.trim())
          .filter((name): name is string => Boolean(name)),
      ),
    ].sort((left, right) => left.localeCompare(right));
  }, [detail]);

  return (
    <Dialog
      header={headerTitle}
      visible={visible}
      onHide={onHide}
      className="master-dialog pm-equipment-detail-dialog"
      style={{ width: 'min(52rem, 96vw)' }}
      modal
      draggable={false}
    >
      {loading ? (
        <div className="pm-equipment-detail-dialog__loading">
          <i className="pi pi-spin pi-spinner" />
          <span>Loading equipment details…</span>
        </div>
      ) : null}

      {!loading && detail ? (
        <div className="pm-equipment-detail-dialog__body">
          <div className="pm-equipment-detail-dialog__hero">
            <Tag value="Equipment Instance" severity="success" rounded />
            <p className="pm-equipment-detail-dialog__path">{detail.path}</p>
          </div>

          <section className="pm-equipment-detail-dialog__section">
            <h4>Hierarchy</h4>
            <dl className="pm-equipment-detail-dialog__kv">
              <dt>Project / Plant</dt>
              <dd>{detail.projectName}</dd>
              <dt>Facility</dt>
              <dd>{detail.facilityName}</dd>
              <dt>Equipment Type</dt>
              <dd>{detail.equipmentTypeName}</dd>
              <dt>Instance Name</dt>
              <dd>{detail.name}</dd>
              <dt>Discipline</dt>
              <dd>
                {disciplineNames.length ? (
                  <span className="pm-equipment-detail-dialog__disciplines">
                    {disciplineNames.map((name) => (
                      <Tag key={name} value={name} severity="info" rounded />
                    ))}
                  </span>
                ) : (
                  '—'
                )}
              </dd>
              <dt>Status</dt>
              <dd>
                <Tag value={detail.isActive ? 'Active' : 'Inactive'} severity={detail.isActive ? 'success' : 'warning'} rounded />
              </dd>
            </dl>
          </section>

          {/* <section className="pm-equipment-detail-dialog__section">
            <h4>Asset Details</h4>
            <dl className="pm-equipment-detail-dialog__kv">
              <dt>Model</dt>
              <dd>{formatDisplayValue(detail.model)}</dd>
              <dt>Manufacturer</dt>
              <dd>{formatDisplayValue(detail.manufacturer)}</dd>
              <dt>Serial Number</dt>
              <dd>{formatDisplayValue(detail.serialNumber)}</dd>
              <dt>Installation Date</dt>
              <dd>{formatDisplayValue(detail.installationDate)}</dd>
              <dt>Severity</dt>
              <dd>{formatDisplayValue(detail.severityName)}</dd>
              <dt>Description</dt>
              <dd>{formatDisplayValue(detail.description)}</dd>
            </dl>
          </section> */}

          <section className="pm-equipment-detail-dialog__section">
            <h4>
              Subsystems & Checklists
              <span className="pm-equipment-detail-dialog__count">{detail.subsystemCount}</span>
            </h4>

            {!detail.subsystems.length ? (
              <p className="pm-equipment-detail-dialog__empty">No subsystems linked to this equipment instance.</p>
            ) : (
              <div className="pm-equipment-detail-dialog__subsystem-list">
                {detail.subsystems.map((subsystem) => (
                  <article key={subsystem.id} className="pm-equipment-detail-dialog__subsystem">
                    <div className="pm-equipment-detail-dialog__subsystem-head">
                      <strong>{subsystem.name}</strong>
                      <div className="pm-equipment-detail-dialog__subsystem-meta">
                        {subsystem.disciplineName ? (
                          <Tag value={subsystem.disciplineName} severity="info" rounded />
                        ) : null}
                        <Tag
                          value={subsystem.isActive ? 'Active' : 'Inactive'}
                          severity={subsystem.isActive ? 'success' : 'warning'}
                          rounded
                        />
                        <span>{subsystem.checklistCount} checklist{subsystem.checklistCount === 1 ? '' : 's'}</span>
                      </div>
                    </div>

                    {subsystem.checklists.length ? (
                      <div className="pm-equipment-detail-dialog__checklist-wrap">
                        <table className="pm-equipment-detail-dialog__checklist-table">
                          <thead>
                            <tr>
                              <th>#</th>
                              <th>Seq</th>
                              <th>Checklist</th>
                              <th>Discipline</th>
                              <th>Mandatory</th>
                            </tr>
                          </thead>
                          <tbody>
                            {subsystem.checklists.map((item, index) => (
                              <tr key={item.id || `${item.checklistId}-${index}`}>
                                <td>{index + 1}</td>
                                <td>{item.sequenceNo}</td>
                                <td>{item.name}</td>
                                <td>{subsystem.disciplineName?.trim() || '—'}</td>
                                <td>
                                  <Tag
                                    value={item.isMandatory ? 'Yes' : 'No'}
                                    severity={item.isMandatory ? 'warning' : 'info'}
                                    rounded
                                  />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="pm-equipment-detail-dialog__empty pm-equipment-detail-dialog__empty--inline">
                        No checklists mapped for this subsystem.
                      </p>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}

      {!loading && !detail && visible && projectEquipmentId != null ? (
        <p className="pm-equipment-detail-dialog__empty">Equipment details could not be loaded.</p>
      ) : null}
    </Dialog>
  );
}
