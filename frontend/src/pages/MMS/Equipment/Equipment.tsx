import { useCallback, useEffect, useMemo, useState } from 'react';
import type { TreeNode } from 'primereact/treenode';
import { Tag } from 'primereact/tag';
import { Tree } from 'primereact/tree';
import { useAppToast } from '@/hooks/useAppToast';
import { mmsEquipmentService } from '@/services/mmsEquipmentService';
import { mmsMasterdataService } from '@/services/mmsMasterdataService';
import type { MmsFacility, MmsProjectHierarchy } from '@/types/mms.types';
import type { MmsEquipmentDetail, MmsProjectSubsystemDetail } from '@/types/mmsEquipment.types';
import { getHttpErrorMessage } from '@/utils/kms/kmsHelpers';
import {
  activeStatusLabel,
  enrichProjectEquipmentChecklists,
  equipmentDetailHasChecklists,
  equipmentDetailTitle,
  normalizeEquipmentDetail,
} from '@/utils/mms/equipmentUtils';
import type {
  EquipmentTreeDetailLink,
  EquipmentTreeNodeData,
  EquipmentTreeSelection,
} from '@/utils/mms/equipmentTreeUtils';
import {
  buildEquipmentTreeDetail,
  buildProjectEquipmentTree,
  collectDefaultExpandedKeys,
  countProjectEquipmentInstances,
  isProjectEquipmentTreeNode,
  isProjectSubsystemTreeNode,
  selectionFromEquipmentTreeNode,
} from '@/utils/mms/equipmentTreeUtils';
import EquipmentTreeDetail from './EquipmentTreeDetail';
import './Equipment.scss';

type EquipmentViewMode = 'summary' | 'detail';

function formatDetailValue(value?: string | null): string {
  return value?.trim() ? value.trim() : '—';
}

function GeneralInfoCard({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="general-info-card">
      <span className="general-info-card__label">{label}</span>
      <div className="general-info-card__value">{value}</div>
    </div>
  );
}

function SubsystemChecklistExpansion({
  subsystem,
}: {
  subsystem: NonNullable<MmsEquipmentDetail['subsystems'][number]>;
}) {
  const checklists = subsystem.checklists ?? [];

  if (!checklists.length) {
    return (
      <div className="subsystem-checklists subsystem-checklists--empty">
        <i className="pi pi-info-circle" />
        <span>No checklists mapped for this subsystem.</span>
      </div>
    );
  }

  return (
    <div className="subsystem-checklists">
      <div className="subsystem-checklists__title">
        <i className="pi pi-check-square" />
        <span>Mapped Checklists ({checklists.length})</span>
      </div>
      <div className="checklist-table-wrap">
        <table className="checklist-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Seq</th>
              <th>Checklist Name</th>
              <th>Mandatory</th>
            </tr>
          </thead>
          <tbody>
            {checklists.map((item, index) => (
              <tr key={item.id || `${item.checklistId}-${index}`}>
                <td>{index + 1}</td>
                <td>{item.sequenceNo}</td>
                <td>{item.name}</td>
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
    </div>
  );
}

function TreeNodeTemplate({ node }: { node: TreeNode }) {
  const data = node.data as EquipmentTreeNodeData | undefined;
  const hasChildren = !!node.children?.length;
  const isExpanded = !!node.expanded;
  const kind = data?.kind;
  const isEquipment = kind === 'project-equipment';
  const isDiscipline = kind === 'discipline';

  return (
    <span className={`tree-node${!hasChildren ? ' tree-node--leaf' : ''}${isEquipment ? ' tree-node--equipment' : ''}`}>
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
            kind === 'project' ? 'pi-briefcase' : '',
            kind === 'facility-type' ? 'pi-building' : '',
            kind === 'project-facility' ? 'pi-map-marker' : '',
            kind === 'equipment-type' ? 'pi-th-large' : '',
            isDiscipline ? 'pi-tag' : '',
            kind === 'project-subsystem' ? 'pi-sitemap' : '',
            isEquipment ? 'pi-cog' : '',
            hasChildren && !kind ? 'pi-folder-open' : '',
          ]
            .filter(Boolean)
            .join(' ')}
        />
      </span>
      <span className="tree-node__label" title={data?.name || node.label}>
        {data?.name || node.label}
      </span>
      {data?.badge ? <Tag value={data.badge} severity="success" rounded className="tree-node__badge" /> : null}
    </span>
  );
}

function findNodePath(nodes: TreeNode[], selection: EquipmentTreeSelection): TreeNode[] | null {
  for (const node of nodes) {
    const data = node.data as EquipmentTreeNodeData | undefined;
    if (
      data &&
      data.kind === selection.kind &&
      data.id === selection.id &&
      (data.extra ?? undefined) === (selection.extra ?? undefined)
    ) {
      return [node];
    }

    const childPath = findNodePath(node.children ?? [], selection);
    if (childPath) {
      return [node, ...childPath];
    }
  }

  return null;
}

export default function Equipment() {
  const toast = useAppToast();

  const [loading, setLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [facilities, setFacilities] = useState<MmsFacility[]>([]);
  const [projects, setProjects] = useState<MmsProjectHierarchy[]>([]);
  const [treeNodes, setTreeNodes] = useState<TreeNode[]>([]);
  const [totalEquipments, setTotalEquipments] = useState(0);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});
  const [selection, setSelection] = useState<EquipmentTreeSelection | null>(null);
  const [detail, setDetail] = useState<MmsEquipmentDetail | null>(null);
  const [subsystemDetail, setSubsystemDetail] = useState<MmsProjectSubsystemDetail | null>(null);
  const [viewMode, setViewMode] = useState<EquipmentViewMode>('summary');
  const [expandedSubsystemId, setExpandedSubsystemId] = useState<number | null>(null);

  const nodeTemplate = useCallback((node: TreeNode) => <TreeNodeTemplate node={node} />, []);

  const treeSummary = useMemo(
    () => (selection ? buildEquipmentTreeDetail(selection, facilities, projects) : null),
    [facilities, projects, selection],
  );

  const applySelection = useCallback(
    (nextSelection: EquipmentTreeSelection, nodes: TreeNode[]) => {
      setSelection(nextSelection);

      const path = findNodePath(nodes, nextSelection);
      if (path?.length) {
        const target = path[path.length - 1];
        setSelectedKey(String(target.key));
        setExpandedKeys(
          path.slice(0, -1).reduce<Record<string, boolean>>((acc, node) => {
            acc[String(node.key)] = true;
            return acc;
          }, {}),
        );
      }

      if (isProjectEquipmentTreeNode(nextSelection.kind)) {
        setViewMode('detail');
        setSubsystemDetail(null);
        return;
      }

      if (isProjectSubsystemTreeNode(nextSelection.kind)) {
        setDetail(null);
        setViewMode('summary');
        return;
      }

      setDetail(null);
      setSubsystemDetail(null);
      setViewMode('summary');
    },
    [],
  );

  const loadEquipmentDetails = useCallback(
    async (projectEquipmentId: number) => {
      setDetailsLoading(true);
      try {
        const response = await mmsEquipmentService.getProjectEquipment(projectEquipmentId);
        const projectDetail = normalizeEquipmentDetail('project', response);

        if (projectDetail.source !== 'project') {
          setDetail(projectDetail);
          return;
        }

        let enrichedProjectDetail = projectDetail;

        if (!equipmentDetailHasChecklists(projectDetail)) {
          enrichedProjectDetail = {
            source: 'project',
            ...enrichProjectEquipmentChecklists(projectDetail, facilities, projects),
          };
        }

        setDetail(enrichedProjectDetail);
      } catch (error) {
        setDetail(null);
        toast.error(getHttpErrorMessage(error, 'Failed to load equipment details.'), 'Error');
      } finally {
        setDetailsLoading(false);
      }
    },
    [facilities, projects, toast],
  );

  const loadProjectSubsystem = useCallback(
    async (projectSubsystemId: number) => {
      setDetailsLoading(true);
      try {
        const response = await mmsEquipmentService.getProjectSubsystem(projectSubsystemId);
        setSubsystemDetail(response);
      } catch (error) {
        setSubsystemDetail(null);
        toast.error(getHttpErrorMessage(error, 'Failed to load subsystem checklists.'), 'Error');
      } finally {
        setDetailsLoading(false);
      }
    },
    [toast],
  );

  const loadHierarchy = useCallback(async () => {
    setLoading(true);
    try {
      const [hierarchyResponse, projectResponse] = await Promise.all([
        mmsMasterdataService.getHierarchyMasters(),
        mmsMasterdataService.getProjectMasters(),
      ]);

      const nextFacilities = hierarchyResponse.facilities ?? [];
      const nextProjects = projectResponse.projects ?? [];
      const nextTreeNodes = buildProjectEquipmentTree(nextFacilities, nextProjects);

      setFacilities(nextFacilities);
      setProjects(nextProjects);
      setTreeNodes(nextTreeNodes);
      setTotalEquipments(countProjectEquipmentInstances(nextProjects));
      setExpandedKeys(collectDefaultExpandedKeys(nextTreeNodes));

      if (nextTreeNodes.length > 0) {
        const firstData = nextTreeNodes[0].data as EquipmentTreeNodeData;
        applySelection({ kind: firstData.kind, id: firstData.id, extra: firstData.extra }, nextTreeNodes);
      }
    } catch (error) {
      toast.error(getHttpErrorMessage(error, 'Failed to load equipment hierarchy.'), 'Error');
    } finally {
      setLoading(false);
    }
  }, [applySelection, toast]);

  useEffect(() => {
    void loadHierarchy();
  }, [loadHierarchy]);

  useEffect(() => {
    if (selection?.kind === 'project-equipment') {
      void loadEquipmentDetails(selection.id);
      return;
    }

    if (selection?.kind === 'project-subsystem') {
      void loadProjectSubsystem(selection.id);
    }
  }, [loadEquipmentDetails, loadProjectSubsystem, selection]);

  useEffect(() => {
    setExpandedSubsystemId(null);
  }, [detail?.id]);

  const toggleSubsystemExpand = (subsystemId: number) => {
    setExpandedSubsystemId((current) => (current === subsystemId ? null : subsystemId));
  };

  const totalMappedChecklists = useMemo(
    () => (detail?.subsystems ?? []).reduce((sum, item) => sum + (item.checklistCount ?? item.checklists?.length ?? 0), 0),
    [detail],
  );

  const onTreeSelect = useCallback(
    (node: TreeNode) => {
      const nextSelection = selectionFromEquipmentTreeNode(node);
      if (!nextSelection) {
        return;
      }
      applySelection(nextSelection, treeNodes);
    },
    [applySelection, treeNodes],
  );

  const onNavigateDetail = useCallback(
    (link: EquipmentTreeDetailLink) => {
      applySelection(
        {
          kind: link.kind,
          id: link.id,
          extra: link.extra,
        },
        treeNodes,
      );
    },
    [applySelection, treeNodes],
  );

  const overviewSubtitle = useMemo(() => {
    if (viewMode === 'detail' && detail) {
      return detail.path;
    }

    if (selection?.kind === 'project-subsystem' && subsystemDetail) {
      return subsystemDetail.path;
    }

    if (treeSummary) {
      return `${treeSummary.eyebrow} · ${treeSummary.title}`;
    }

    return 'Project → Facility type → Facility instance → Equipment type → Equipment instance → Discipline → Subsystem';
  }, [detail, selection?.kind, subsystemDetail, treeSummary, viewMode]);

  return (
    <section className={`mms-equipment-root equipment-screen${loading ? ' loading' : ''}`}>
      <div className="page-shell">
        <header className="page-header">
          <div className="page-header__icon">
            <i className="pi pi-cog" />
          </div>
          <div className="page-header__text">
            <h1>Equipment</h1>
            <p>Browse project equipment hierarchy and view equipment instance details.</p>
          </div>
          <div className="page-header__actions">
            <div className="count-tab" title="Project equipment instance count">
              <span className="count-tab__icon">
                <i className="pi pi-cog" />
              </span>
              <div className="count-tab__meta">
                <span className="count-tab__label">Instances</span>
                <strong className="count-tab__value">{totalEquipments}</strong>
              </div>
            </div>
          </div>
        </header>

        <div className="view-layout">
          <aside className="classification-panel">
            <div className="panel-title">
              <i className="pi pi-sitemap" />
              <span>Equipment Tree</span>
            </div>

            <div className="tree-scroll-host">
              {treeNodes.length ? (
                <Tree
                  value={treeNodes}
                  loading={loading}
                  selectionMode="single"
                  selectionKeys={selectedKey}
                  expandedKeys={expandedKeys}
                  onToggle={(event) => setExpandedKeys(event.value)}
                  onSelectionChange={(event) =>
                    setSelectedKey(event.value != null && event.value !== '' ? String(event.value) : null)
                  }
                  filter
                  filterPlaceholder="Search equipment tree..."
                  nodeTemplate={nodeTemplate}
                  onSelect={(event) => onTreeSelect(event.node)}
                  className="classification-tree"
                />
              ) : (
                <p className="tree-empty">
                  No project data yet. Add project instances on Master Data — this tree fills from that data.
                </p>
              )}
            </div>
          </aside>

          <div className="content-panel">
            <div className="content-panel__header">
              <div className="content-panel__heading">
                <h2>{viewMode === 'detail' && detail ? equipmentDetailTitle(detail.source) : 'Equipment Overview'}</h2>
                <p>{overviewSubtitle}</p>
              </div>
            </div>

            <div className="content-panel__body">
              {!selection && !loading ? (
                <div className="empty-state">
                  <i className="pi pi-sitemap" />
                  <span>Select a node from the equipment tree.</span>
                </div>
              ) : null}

              {viewMode === 'summary' && selection ? (
                <EquipmentTreeDetail
                  detail={treeSummary}
                  checklists={selection.kind === 'project-subsystem' ? subsystemDetail?.checklists : undefined}
                  checklistsLoading={selection.kind === 'project-subsystem' && detailsLoading}
                  onNavigate={onNavigateDetail}
                />
              ) : null}

              {viewMode === 'detail' && detailsLoading ? (
                <div className="empty-state">
                  <i className="pi pi-spin pi-spinner" />
                  <span>Loading equipment details...</span>
                </div>
              ) : null}

              {viewMode === 'detail' && detail?.source === 'project' && !detailsLoading ? (
                <div className="detail-view">
                  <div className="equipment-detail-hero">
                    <div className="equipment-detail-hero__top">
                      <div className="equipment-detail-hero__title-wrap">
                        <span className="equipment-detail-hero__eyebrow">Equipment Instance</span>
                        <h3>{detail.name}</h3>
                      </div>
                      <div className="equipment-detail-hero__tags">
                        <Tag
                          value={activeStatusLabel(detail.isActive)}
                          severity={detail.isActive ? 'success' : 'danger'}
                          rounded
                        />
                      </div>
                    </div>
                    <div className="details-path">
                      <i className="pi pi-sitemap" />
                      <span>{detail.path}</span>
                    </div>
                  </div>

                  <div className="details-section details-section--general">
                    <div className="details-section-title">
                      <i className="pi pi-info-circle" />
                      <span>General Information</span>
                    </div>

                    <div className="general-info-grid">
                      <GeneralInfoCard label="Project" value={detail.projectName} />
                      <GeneralInfoCard label="Facility" value={detail.facilityName} />
                      <GeneralInfoCard label="Equipment Type" value={detail.equipmentTypeName} />
                      <GeneralInfoCard label="Severity" value={formatDetailValue(detail.severityName)} />
                      <GeneralInfoCard
                        label="Subsystems"
                        value={<span className="general-info-card__metric">{detail.subsystemCount}</span>}
                      />
                      <GeneralInfoCard
                        label="Mapped Checklists"
                        value={<span className="general-info-card__metric">{totalMappedChecklists}</span>}
                      />
                    </div>

                    {detail.description?.trim() ? (
                      <div className="general-info-description">
                        <span className="general-info-description__label">Description</span>
                        <p>{detail.description.trim()}</p>
                      </div>
                    ) : null}
                  </div>

                  <div className="details-section details-section--subsystems">
                    <div className="details-section-title">
                      <i className="pi pi-list" />
                      <span>
                        Subsystems & Checklists ({detail.subsystemCount} subsystems · {totalMappedChecklists}{' '}
                        checklists)
                      </span>
                    </div>
                    <p className="details-section-note">Click a subsystem row to view mapped checklists.</p>
                    <div className="subsystem-list">
                      <div className="subsystem-list__head">
                        <span className="subsystem-list__col subsystem-list__col--toggle" aria-hidden />
                        <span className="subsystem-list__col subsystem-list__col--index">#</span>
                        <span className="subsystem-list__col subsystem-list__col--name">Subsystem Name</span>
                        <span className="subsystem-list__col subsystem-list__col--discipline">Discipline</span>
                        <span className="subsystem-list__col subsystem-list__col--count">Checklists</span>
                        <span className="subsystem-list__col subsystem-list__col--status">Status</span>
                      </div>

                      {detail.subsystems.length ? (
                        detail.subsystems.map((subsystem, index) => {
                          const checklistCount = subsystem.checklistCount ?? subsystem.checklists?.length ?? 0;
                          const isExpanded = expandedSubsystemId === subsystem.id;

                          return (
                            <div
                              key={subsystem.id}
                              className={`subsystem-list__item${isExpanded ? ' subsystem-list__item--expanded' : ''}`}
                            >
                              <button
                                type="button"
                                className="subsystem-list__row"
                                onClick={() => toggleSubsystemExpand(subsystem.id)}
                                aria-expanded={isExpanded}
                              >
                                <span className="subsystem-list__col subsystem-list__col--toggle">
                                  <i className={`pi ${isExpanded ? 'pi-chevron-down' : 'pi-chevron-right'}`} />
                                </span>
                                <span className="subsystem-list__col subsystem-list__col--index">{index + 1}</span>
                                <span className="subsystem-list__col subsystem-list__col--name">{subsystem.name}</span>
                                <span className="subsystem-list__col subsystem-list__col--discipline">
                                  {subsystem.disciplineName || '—'}
                                </span>
                                <span className="subsystem-list__col subsystem-list__col--count">
                                  <Tag
                                    value={String(checklistCount)}
                                    severity={checklistCount > 0 ? 'info' : 'warning'}
                                    rounded
                                  />
                                </span>
                                <span className="subsystem-list__col subsystem-list__col--status">
                                  <Tag
                                    value={activeStatusLabel(subsystem.isActive)}
                                    severity={subsystem.isActive ? 'success' : 'danger'}
                                    rounded
                                  />
                                </span>
                              </button>

                              {isExpanded ? <SubsystemChecklistExpansion subsystem={subsystem} /> : null}
                            </div>
                          );
                        })
                      ) : (
                        <div className="subsystem-list__empty">No subsystems found.</div>
                      )}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
