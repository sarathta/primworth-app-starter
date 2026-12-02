import { memo, startTransition, useCallback, useEffect, useMemo, useState } from 'react';
import { useAppToast } from '@/hooks/useAppToast';
import { Button } from 'primereact/button';
import { Checkbox } from 'primereact/checkbox';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { Dialog } from 'primereact/dialog';
import { Dropdown } from 'primereact/dropdown';
import { InputText } from 'primereact/inputtext';
import { InputTextarea } from 'primereact/inputtextarea';
import { NODE_PREFIX, type EquipmentAttribute, type EquipmentNode, type EquipmentNodeType } from '@/types/ma.types';
import type { EquipmentImportPreviewNode } from '@/utils/ma/equipmentImport.util';
import { childTypesOf, childrenOf, findNode, replacePathTail, storedNodeId } from '@/utils/ma/equipmentTree';
import { downloadEquipmentTreeTemplate } from '@/utils/ma/equipmentTemplate.util';
import { useRepositoryBuilder } from '@/pages/MA/RepositoryBuilder/useRepositoryBuilder';
import './RepositoryBuilder.scss';

const EMPTY_LINEAGE = new Set<string>();

function childLineage(lineage: Set<string>, nodeId: string): Set<string> {
  const next = new Set(lineage);
  next.add(nodeId);
  return next;
}

const FLOW: { type: EquipmentNodeType; prefix: string }[] = [
  { type: 'Equipment', prefix: 'EQP' },
  { type: 'Subsystem', prefix: 'SUB' },
  { type: 'Issue', prefix: 'ISS' },
  { type: 'Root Cause', prefix: 'RC' },
  { type: 'Check', prefix: 'CHK' },
  { type: 'Recommendation', prefix: 'REC' },
  { type: 'Step', prefix: 'ACT' },
];

const TreeSearch = memo(function TreeSearch({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    if (value === '') {
      setDraft('');
    }
  }, [value]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      startTransition(() => onChange(draft));
    }, 200);
    return () => window.clearTimeout(handle);
  }, [draft, onChange]);

  return (
    <span className="search-box ma-search">
      <i className="pi pi-search" />
      <input
        type="search"
        placeholder="Search..."
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />
    </span>
  );
});

type TreeNodesProps = {
  nodes: EquipmentNode[];
  parentId: string | null;
  rootId: string | null;
  depth: number;
  selectedId: string | null;
  expandedIds: Set<string>;
  visibleIds: Set<string> | null;
  pendingChildIds: Set<string>;
  hydratingIds: Set<string>;
  renderPath: Set<string>;
  onSelect: (id: string | null) => void;
  onToggle: (id: string) => void;
  onAdd: (id: string, childType?: EquipmentNodeType) => void;
  lineage: Set<string>;
};

type TreeItemProps = TreeNodesProps & {
  node: EquipmentNode;
  selected: boolean;
  expanded: boolean;
  childCount: number;
};

const TreeItem = memo(function TreeItem({
  node,
  selected,
  expanded,
  nodes,
  rootId,
  selectedId,
  expandedIds,
  visibleIds,
  pendingChildIds,
  hydratingIds,
  renderPath,
  onSelect,
  onToggle,
  onAdd,
  lineage,
}: TreeItemProps) {
  const nested = childrenOf(nodes, node.id);
  const hydrating = hydratingIds.has(node.id);
  const hasChildren = nested.length > 0 || pendingChildIds.has(node.id) || hydrating;
  const childTypes = childTypesOf(node.nodeType);
  return (
    <li className="ma-tree__item">
      <div
        className={`ma-tree__row${selected ? ' is-selected' : ''}`}
        data-type={NODE_PREFIX[node.nodeType].toLowerCase()}
      >
        <button
          type="button"
          className={`ma-tree__twist${hasChildren ? '' : ' is-leaf'}${hasChildren && expanded ? ' is-open' : ''}`}
          aria-label={expanded ? 'Collapse' : 'Expand'}
          disabled={!hasChildren || hydrating}
          onClick={() => onToggle(node.id)}
        >
          {hydrating ? <i className="pi pi-spin pi-spinner" /> : null}
          {!hydrating && hasChildren ? <i className={`pi ${expanded ? 'pi-chevron-down' : 'pi-chevron-right'}`} /> : null}
        </button>
        <button type="button" className="ma-tree__label" onClick={() => onSelect(selected ? null : node.id)}>
          <span className={`ma-type ma-type--${NODE_PREFIX[node.nodeType].toLowerCase()}`}>
            {NODE_PREFIX[node.nodeType]}
          </span>
          <span className="ma-tree__name" title={node.name}>{node.name}</span>
        </button>
        {childTypes.map((childType) => (
          <button
            key={childType}
            type="button"
            className="ma-tree__add"
            aria-label={`Add ${childType}`}
            title={`Add ${childType}`}
            onClick={() => onAdd(node.id, childType)}
          >
            {childTypes.length > 1 ? (
              <span className={`ma-type ma-type--${NODE_PREFIX[childType].toLowerCase()}`}>{NODE_PREFIX[childType]}</span>
            ) : (
              <i className="pi pi-plus" />
            )}
          </button>
        ))}
      </div>
      {hasChildren && expanded ? (
        nested.length ? (
          <TreeNodes
            nodes={nodes}
            parentId={node.id}
            rootId={rootId}
            depth={1}
            selectedId={selectedId}
            expandedIds={expandedIds}
            visibleIds={visibleIds}
            pendingChildIds={pendingChildIds}
            hydratingIds={hydratingIds}
            renderPath={renderPath}
            onSelect={onSelect}
            onToggle={onToggle}
            onAdd={onAdd}
            lineage={childLineage(lineage, node.id)}
          />
        ) : hydrating ? (
          <p className="ma-tree__loading">Loading tree...</p>
        ) : null
      ) : null}
    </li>
  );
}, function treeItemEqual(prev, next) {
  if (next.renderPath.has('*') || next.renderPath.has(next.node.id)) {
    return false;
  }
  return (
    prev.node === next.node &&
    prev.selected === next.selected &&
    prev.expanded === next.expanded &&
    prev.childCount === next.childCount &&
    prev.visibleIds === next.visibleIds &&
    prev.hydratingIds === next.hydratingIds
  );
});

function TreeNodes({
  nodes,
  parentId,
  rootId,
  depth,
  selectedId,
  expandedIds,
  visibleIds,
  pendingChildIds,
  hydratingIds,
  renderPath,
  onSelect,
  onToggle,
  onAdd,
  lineage,
}: TreeNodesProps) {
  const rootNode = parentId == null && rootId ? findNode(nodes, rootId) : null;
  const children = (rootNode ? [rootNode] : childrenOf(nodes, parentId)).filter((node) => {
    if (lineage.has(node.id)) {
      return false;
    }
    if (!visibleIds) {
      return true;
    }
    return visibleIds.has(node.id) || Boolean(parentId && expandedIds.has(parentId));
  });
  if (!children.length) {
    return null;
  }

  return (
    <ul className={depth === 0 ? 'ma-tree' : 'ma-tree__children'} role="group">
      {children.map((node) => {
        const nested = childrenOf(nodes, node.id);
        const expanded =
          expandedIds.has(node.id) || Boolean(visibleIds && nested.some((child) => visibleIds.has(child.id)));
        return (
          <TreeItem
            key={node.id}
            node={node}
            selected={selectedId === node.id}
            expanded={expanded}
            childCount={nested.length || (pendingChildIds.has(node.id) ? 1 : 0)}
            nodes={nodes}
            parentId={parentId}
            rootId={rootId}
            depth={depth}
            selectedId={selectedId}
            expandedIds={expandedIds}
            visibleIds={visibleIds}
            pendingChildIds={pendingChildIds}
            hydratingIds={hydratingIds}
            renderPath={renderPath}
            onSelect={onSelect}
            onToggle={onToggle}
            onAdd={onAdd}
            lineage={lineage}
          />
        );
      })}
    </ul>
  );
}

const LARGE_IMPORT_NODE_COUNT = 2000;

function importAncestorIds(
  byId: Map<string, EquipmentImportPreviewNode>,
  templateId: string | null,
): string[] {
  if (!templateId) {
    return [];
  }
  const path: string[] = [];
  let current = byId.get(templateId);
  const seen = new Set<string>();
  while (current) {
    if (seen.has(current.templateId)) {
      break;
    }
    seen.add(current.templateId);
    path.unshift(current.templateId);
    current = current.parentTemplateId ? byId.get(current.parentTemplateId) : undefined;
  }
  return path;
}

function buildImportChildrenIndex(nodes: EquipmentImportPreviewNode[]) {
  const childrenByParent = new Map<string | null, EquipmentImportPreviewNode[]>();
  const parentIds = new Set<string>();
  for (const node of nodes) {
    const key = node.parentTemplateId;
    const list = childrenByParent.get(key) ?? [];
    list.push(node);
    childrenByParent.set(key, list);
    if (key) {
      parentIds.add(key);
    }
  }
  for (const list of childrenByParent.values()) {
    list.sort((left, right) => left.rowNumber - right.rowNumber);
  }
  return { childrenByParent, parentIds };
}

const ImportPreviewTree = memo(function ImportPreviewTree({
  childrenByParent,
  parentId,
  focusNodeId,
  expandedIds,
  onToggle,
  onSelect,
}: {
  childrenByParent: Map<string | null, EquipmentImportPreviewNode[]>;
  parentId: string | null;
  focusNodeId: string | null;
  expandedIds: Set<string>;
  onToggle: (templateId: string) => void;
  onSelect: (templateId: string) => void;
}) {
  const children = childrenByParent.get(parentId) ?? [];
  if (!children.length) {
    return null;
  }

  return (
    <ul className={parentId == null ? 'ma-import-tree' : 'ma-import-tree__children'}>
      {children.map((node) => {
        const nested = (childrenByParent.get(node.templateId)?.length ?? 0) > 0;
        const expanded = expandedIds.has(node.templateId);
        const hasIssue = node.issueIds.length > 0;
        const focused = focusNodeId === node.templateId;
        return (
          <li key={node.templateId} className="ma-import-tree__item">
            <div
              className={`ma-import-tree__row${hasIssue ? ' has-issue' : ''}${focused ? ' is-focused' : ''}`}
            >
              <button
                type="button"
                className={`ma-import-tree__twist${nested ? '' : ' is-leaf'}${nested && expanded ? ' is-open' : ''}`}
                aria-label={expanded ? 'Collapse' : 'Expand'}
                disabled={!nested}
                onClick={() => onToggle(node.templateId)}
              >
                {nested ? <i className={`pi ${expanded ? 'pi-chevron-down' : 'pi-chevron-right'}`} /> : null}
              </button>
              <button
                type="button"
                className="ma-import-tree__label"
                onClick={() => onSelect(node.templateId)}
              >
                <span className={`ma-type ma-type--${NODE_PREFIX[node.nodeType].toLowerCase()}`}>
                  {NODE_PREFIX[node.nodeType]}
                </span>
                <span className="ma-import-tree__name" title={node.name}>
                  {node.name || '(unnamed)'}
                </span>
                <span className="ma-import-tree__meta" title={`Excel row ${node.rowNumber}`}>
                  {node.templateId} · row {node.rowNumber}
                </span>
                {hasIssue ? <i className="pi pi-exclamation-triangle ma-import-tree__warn" /> : null}
              </button>
            </div>
            {nested && expanded ? (
              <ImportPreviewTree
                childrenByParent={childrenByParent}
                parentId={node.templateId}
                focusNodeId={focusNodeId}
                expandedIds={expandedIds}
                onToggle={onToggle}
                onSelect={onSelect}
              />
            ) : null}
          </li>
        );
      })}
    </ul>
  );
});

const ImportTreePanel = memo(function ImportTreePanel({
  nodes,
  childrenByParent,
  parentIds,
  focusNodeId,
  expandedIds,
  largeFile,
  onToggle,
  onExpandCollapseAll,
  onSelect,
}: {
  nodes: EquipmentImportPreviewNode[];
  childrenByParent: Map<string | null, EquipmentImportPreviewNode[]>;
  parentIds: Set<string>;
  focusNodeId: string | null;
  expandedIds: Set<string>;
  largeFile: boolean;
  onToggle: (templateId: string) => void;
  onExpandCollapseAll: () => void;
  onSelect: (templateId: string) => void;
}) {
  // Avoid scanning tens of thousands of parent ids on every render for large uploads.
  const showCollapse =
    expandedIds.size > 1 ||
    (!largeFile && parentIds.size > 0 && [...parentIds].every((id) => expandedIds.has(id)));
  return (
    <section className="ma-import-panel ma-import-panel--tree">
      <header className="ma-import-panel__head">
        <h3>Uploaded tree</h3>
        <div className="ma-import-panel__actions">
          <span>{nodes.length.toLocaleString()} nodes</span>
          <Button
            type="button"
            icon={showCollapse ? 'pi pi-angle-double-up' : 'pi pi-angle-double-down'}
            size="small"
            text
            aria-label={showCollapse ? 'Collapse all' : largeFile ? 'Expand top levels' : 'Expand all'}
            title={
              showCollapse
                ? 'Collapse all'
                : largeFile
                  ? 'Expand top levels only (large file)'
                  : 'Expand all'
            }
            disabled={!parentIds.size}
            onClick={onExpandCollapseAll}
          />
        </div>
      </header>
      <div className="ma-import-panel__body">
        {!nodes.length ? (
          <p className="ma-empty">No nodes to preview.</p>
        ) : (
          <>
            {largeFile ? (
              <p className="ma-import-tree-note">
                Large file: tree starts collapsed for speed. Expand branches as needed — the toolbar
                button opens only the top levels.
              </p>
            ) : null}
            <ImportPreviewTree
              childrenByParent={childrenByParent}
              parentId={null}
              focusNodeId={focusNodeId}
              expandedIds={expandedIds}
              onToggle={onToggle}
              onSelect={onSelect}
            />
          </>
        )}
      </div>
    </section>
  );
});

function NodeFields({
  node,
  parentLabel,
  onPatch,
}: {
  node: EquipmentNode;
  parentLabel: string;
  onPatch: (patch: Partial<Pick<EquipmentNode, 'name' | 'description' | 'attributes'>>) => void;
}) {
  const [name, setName] = useState(node.name);
  const [description, setDescription] = useState(node.description);
  const [attributes, setAttributes] = useState<EquipmentAttribute[]>(node.attributes ?? []);
  const path = name === node.name ? node.path : replacePathTail(node.path, name, node.id);

  useEffect(() => {
    setName(node.name);
    setDescription(node.description);
    setAttributes(node.attributes ?? []);
  }, [node.id, node.name, node.description, node.attributes]);

  const commitAttributes = (next: EquipmentAttribute[]) => {
    setAttributes(next);
    startTransition(() => onPatch({ attributes: next }));
  };

  return (
    <div className="ma-editor">
      <label className="ma-field ma-field--readonly">
        <span>Node type</span>
        <InputText value={node.nodeType} readOnly />
      </label>
      <label className="ma-field ma-field--readonly">
        <span>Node id</span>
        <InputText value={storedNodeId(node.id)} readOnly />
      </label>
      <label className="ma-field">
        <span>Name</span>
        <InputText
          value={name}
          onChange={(event) => {
            const value = event.target.value;
            setName(value);
            if (value === node.name) {
              return;
            }
            startTransition(() => onPatch({ name: value }));
          }}
          onBlur={() => {
            if (name === node.name) {
              return;
            }
            onPatch({ name });
          }}
        />
      </label>
      <label className="ma-field ma-field--readonly">
        <span>Parent</span>
        <InputText value={parentLabel} readOnly />
      </label>
      <label className="ma-field ma-editor__wide">
        <span>Description</span>
        <InputTextarea
          rows={3}
          value={description}
          autoResize
          onChange={(event) => {
            const value = event.target.value;
            setDescription(value);
            if (value === node.description) {
              return;
            }
            startTransition(() => onPatch({ description: value }));
          }}
          onBlur={() => {
            if (description === node.description) {
              return;
            }
            onPatch({ description });
          }}
        />
      </label>
      <div className="ma-path ma-editor__wide" title={path}>
        {path.split(' / ').map((part, index) => (
          <span key={`${part}-${index}`} className="ma-path__crumb">
            {index > 0 ? <i className="pi pi-angle-right" /> : <i className="pi pi-sitemap" />}
            <span>{part}</span>
          </span>
        ))}
      </div>
      <section className="ma-attributes ma-editor__wide">
        <div className="ma-attributes__head">
          <h3>Attributes</h3>
          <Button
            type="button"
            label="Add"
            icon="pi pi-plus"
            size="small"
            outlined
            onClick={() => commitAttributes([...attributes, { id: crypto.randomUUID(), name: '', value: '' }])}
          />
        </div>
        {attributes.length === 0 ? <p className="ma-empty">No attributes yet.</p> : null}
        {attributes.map((attribute) => (
          <div key={attribute.id} className="ma-attributes__row">
            <InputText
              value={attribute.name}
              placeholder="Name"
              aria-label="Attribute name"
              onChange={(event) => {
                const value = event.target.value;
                commitAttributes(attributes.map((item) => (item.id === attribute.id ? { ...item, name: value } : item)));
              }}
            />
            <InputText
              value={attribute.value}
              placeholder="Value"
              aria-label="Attribute value"
              onChange={(event) => {
                const value = event.target.value;
                commitAttributes(attributes.map((item) => (item.id === attribute.id ? { ...item, value } : item)));
              }}
            />
            <Button
              type="button"
              icon="pi pi-times"
              size="small"
              severity="danger"
              text
              aria-label="Remove attribute"
              title="Remove attribute"
              onClick={() => commitAttributes(attributes.filter((item) => item.id !== attribute.id))}
            />
          </div>
        ))}
      </section>
    </div>
  );
}

export default function RepositoryBuilder() {
  const toast = useAppToast();
  const state = useRepositoryBuilder();
  const [jsonVisible, setJsonVisible] = useState(false);
  const [jsonText, setJsonText] = useState('');

  const openEquipmentJson = () => {
    void state.buildSelectedEquipmentJson().then((text) => {
      if (!text) {
        return;
      }
      setJsonText(text);
      setJsonVisible(true);
    });
  };

  const copyEquipmentJson = () => {
    void navigator.clipboard.writeText(jsonText).then(
      () => toast.success('JSON copied.', 'Copied'),
      () => toast.error('Could not copy JSON.', 'Copy'),
    );
  };

  const openNewEquipment = () => {
    const open = () => {
      state.setNewEquipmentName('');
      state.setNewDialogVisible(true);
    };
    if (!state.dirty) {
      open();
      return;
    }
    confirmDialog({
      message: 'You have unsaved changes. Start a new equipment without saving?',
      header: 'Unsaved changes',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Continue',
      rejectLabel: 'Stay',
      acceptClassName: 'p-button-danger',
      accept: open,
    });
  };

  return (
    <>
      <ConfirmDialog />
      <section className="ma-repository-root master-screen">
        <header className="page-header">
          <div className="page-header__icon">
            <i className="pi pi-sitemap" />
          </div>
          <div className="page-header__text">
            <h1>Repository Builder</h1>
            <p>Build the equipment diagnostic tree in one fixed order.</p>
          </div>
          <div className="page-header__actions">
            <div className="count-tab" title="Total nodes across all equipment">
              <span className="count-tab__icon">
                <i className="pi pi-sitemap" />
              </span>
              <div className="count-tab__meta">
                <span className="count-tab__label">Nodes</span>
                <strong className="count-tab__value">
                  {state.loading ? '…' : state.totalNodeCount.toLocaleString()}
                </strong>
              </div>
            </div>
          </div>
        </header>

        <div className="ma-flow" aria-label="Allowed tree order">
          {FLOW.map((step, index) => (
            <span key={step.prefix} className="ma-flow__item">
              {index > 0 ? <i className="pi pi-angle-right ma-flow__arrow" /> : null}
              <span
                className={`ma-flow__step ma-flow__step--${step.prefix.toLowerCase()}${
                  state.selectedNode?.nodeType === step.type ? ' is-active' : ''
                }`}
              >
                <span className={`ma-type ma-type--${step.prefix.toLowerCase()}`}>{step.prefix}</span>
                <span>{step.type}</span>
              </span>
            </span>
          ))}
        </div>

        <div className="ma-workspace">
          <section className="panel ma-pane ma-pane--tree">
            <div className="panel-header ma-tree-header">
              <div className="panel-title">
                <h2>Definition tree</h2>
                <span className="ma-node-count" title="Total equipment">
                  {state.equipmentChoices.length.toLocaleString()} equipments
                </span>
              </div>
              <Dropdown
                value={state.selectedEquipmentId}
                options={[
                  { label: 'All equipment', value: state.allEquipmentValue },
                  ...state.equipmentChoices,
                ]}
                onChange={(event) => state.requestEquipmentChange(String(event.value))}
                appendTo={document.body}
              />
            </div>
            <div className="ma-pane__body">
              <div className="ma-tree-toolbar">
                <TreeSearch value={state.search} onChange={state.setSearch} />
                <div className="ma-tree-tools">
                  {state.selectedNode && state.nextChildTypes.length > 1 ? (
                    state.nextChildTypes.map((childType) => (
                      <Button
                        key={childType}
                        label={NODE_PREFIX[childType]}
                        size="small"
                        aria-label={`Add ${childType}`}
                        title={`Add ${childType}`}
                        onClick={() => void state.addChild(undefined, childType)}
                      />
                    ))
                  ) : (
                    <Button
                      icon="pi pi-plus"
                      size="small"
                      aria-label={
                        state.selectedNode
                          ? state.nextChildType
                            ? `Add ${state.nextChildType}`
                            : 'Add child'
                          : 'New equipment'
                      }
                      title={
                        state.selectedNode
                          ? state.nextChildType
                            ? `Add ${state.nextChildType}`
                            : `${state.selectedNode.nodeType} cannot contain a child`
                          : 'New equipment'
                      }
                      disabled={Boolean(state.selectedNode) && !state.nextChildType}
                      onClick={() => {
                        if (!state.selectedNode) {
                          openNewEquipment();
                          return;
                        }
                        void state.addChild();
                      }}
                    />
                  )}
                  <Button
                    icon="pi pi-trash"
                    size="small"
                    severity="danger"
                    outlined
                    aria-label={state.selectedNode?.nodeType === 'Equipment' ? 'Delete equipment' : 'Delete'}
                    title={
                      state.selectedNode
                        ? `Delete ${state.selectedNode.nodeType === 'Equipment' ? 'equipment' : state.selectedNode.nodeType}`
                        : 'Delete'
                    }
                    disabled={!state.selectedNode}
                    onClick={state.deleteSelected}
                  />
                  <Button
                    icon={state.allExpanded ? 'pi pi-angle-double-up' : 'pi pi-angle-double-down'}
                    size="small"
                    severity="secondary"
                    outlined
                    aria-label={
                      state.selectedNode
                        ? state.allExpanded
                          ? `Collapse ${state.selectedNode.name}`
                          : `Expand ${state.selectedNode.name}`
                        : state.allExpanded
                          ? 'Collapse all'
                          : 'Expand all'
                    }
                    title={
                      state.selectedNode
                        ? state.allExpanded
                          ? `Collapse ${state.selectedNode.name}`
                          : `Expand ${state.selectedNode.name}`
                        : state.allExpanded
                          ? 'Collapse all'
                          : 'Expand all'
                    }
                    onClick={() => state.setAllExpanded(!state.allExpanded)}
                  />
                </div>
              </div>
              <div className="ma-tree-scroll">
                {state.loading ? <p className="ma-empty">Loading equipment...</p> : null}
                {!state.loading && !state.nodes.length ? (
                  <div className="ma-empty-state">
                    <span className="ma-empty-state__icon">
                      <i className="pi pi-sitemap" />
                    </span>
                    <p>No equipment yet. Create one to start the tree.</p>
                  </div>
                ) : null}
                {!state.loading && state.searchMatchTotal > state.searchMatchShown ? (
                  <p className="ma-search-note">
                    Showing {state.searchMatchShown.toLocaleString()} of {state.searchMatchTotal.toLocaleString()} matches. Type more to narrow the list.
                  </p>
                ) : null}
                {!state.loading && state.nodes.length ? (
                  <TreeNodes
                    nodes={state.treeNodes}
                    parentId={null}
                    rootId={state.treeRootId}
                    depth={0}
                    selectedId={state.selectedNodeId}
                    expandedIds={state.expandedIds}
                    visibleIds={state.visibleIds}
                    pendingChildIds={state.pendingChildIds}
                    hydratingIds={state.hydratingIds}
                    renderPath={state.renderPath}
                    onSelect={state.setSelectedNodeId}
                    onToggle={state.toggleExpanded}
                    onAdd={(id, childType) => void state.addChild(id, childType)}
                    lineage={EMPTY_LINEAGE}
                  />
                ) : null}
              </div>
            </div>
          </section>

          <section className="panel ma-pane ma-pane--details">
            <div className="panel-header">
              <div className="panel-title">
                <h2>Node details</h2>
                {state.selectedNode ? (
                  <>
                    <span className={`ma-type ma-type--${NODE_PREFIX[state.selectedNode.nodeType].toLowerCase()}`}>
                      {NODE_PREFIX[state.selectedNode.nodeType]}
                    </span>
                    <span className="ma-detail-name" title={state.selectedNode.name}>
                      {state.selectedNode.name}
                    </span>
                  </>
                ) : null}
              </div>
              <div className="ma-detail-header-actions">
                <Button
                  label="JSON"
                  icon="pi pi-code"
                  size="small"
                  title="View equipment JSON"
                  disabled={!state.selectedNode}
                  onClick={openEquipmentJson}
                />
                <Button
                  className="toolbar-icon"
                  icon="pi pi-download"
                  size="small"
                  aria-label="Download template"
                  tooltip="Download template"
                  tooltipOptions={{ position: 'top', appendTo: document.body }}
                  onClick={downloadEquipmentTreeTemplate}
                />
                <Button
                  className="toolbar-icon"
                  icon="pi pi-file-excel"
                  size="small"
                  aria-label="Export"
                  tooltip="Export"
                  tooltipOptions={{ position: 'top', appendTo: document.body }}
                  disabled={!state.canExportSelectedEquipment || state.exporting}
                  loading={state.exporting}
                  onClick={() => void state.exportSelectedEquipment()}
                />
                <Button
                  className="toolbar-icon"
                  icon="pi pi-upload"
                  size="small"
                  aria-label="Upload"
                  tooltip="Upload"
                  tooltipOptions={{ position: 'top', appendTo: document.body }}
                  loading={state.importing || state.saving}
                  onClick={state.openUploadPicker}
                />
                <input
                  ref={state.uploadInputRef}
                  type="file"
                  accept=".xlsx,.xls"
                  hidden
                  onChange={(event) => void state.handleUploadFile(event.target.files?.[0])}
                />
              </div>
            </div>
            <div className="ma-pane__body">
              {state.selectedNode && state.root && state.hydratingIds.has(state.root.id) ? (
                <p className="ma-empty">Loading equipment details...</p>
              ) : state.selectedNode ? (
                <NodeFields
                  key={state.selectedNode.id}
                  node={state.selectedNode}
                  parentLabel={
                    state.selectedNode.parentId
                      ? `${findNode(state.treeNodes, state.selectedNode.parentId)?.name ?? ''} (${storedNodeId(state.selectedNode.parentId)})`
                      : 'Root'
                  }
                  onPatch={state.updateSelected}
                />
              ) : (
                <div className="ma-empty-state">
                  <span className="ma-empty-state__icon">
                    <i className="pi pi-pencil" />
                  </span>
                  <p>Select a node on the left to edit its details.</p>
                </div>
              )}
            </div>
            <footer className="ma-pane__footer">
              <Button
                label="Save"
                icon="pi pi-check"
                title="Save"
                loading={state.saving}
                disabled={!state.dirty || state.saving || !state.root}
                onClick={() => void state.saveTree()}
              />
            </footer>
          </section>
        </div>
      </section>

      <Dialog
        visible={jsonVisible}
        modal
        header={
          <div className="ma-json-dialog__title">
            <span>Equipment JSON</span>
            <Button
              icon="pi pi-copy"
              rounded
              text
              aria-label="Copy JSON"
              title="Copy JSON"
              onClick={copyEquipmentJson}
            />
          </div>
        }
        className="app-dialog ma-json-dialog"
        style={{ width: 'min(72rem, 94vw)', height: '88vh' }}
        onHide={() => setJsonVisible(false)}
      >
        <pre className="ma-json-view">{jsonText}</pre>
      </Dialog>

      <Dialog
        visible={state.newDialogVisible}
        modal
        header="New equipment"
        className="app-dialog"
        style={{ width: '420px' }}
        onHide={() => state.setNewDialogVisible(false)}
        footer={
          <>
            <Button label="Cancel" severity="secondary" outlined onClick={() => state.setNewDialogVisible(false)} />
            <Button label="Create" icon="pi pi-check" onClick={state.createEquipment} />
          </>
        }
      >
        <label className="ma-dialog-field">
          <span>Equipment name</span>
          <InputText
            value={state.newEquipmentName}
            autoFocus
            placeholder="Enter equipment name"
            onChange={(event) => state.setNewEquipmentName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                state.createEquipment();
              }
            }}
          />
        </label>
        <p className="ma-hint">A new equipment continues the next EQP number. Child ids restart at 01 inside each equipment.</p>
      </Dialog>

      <ImportReviewDialog state={state} />
    </>
  );
}

function ImportReviewDialog({
  state,
}: {
  state: ReturnType<typeof useRepositoryBuilder>;
}) {
  const preview = state.importPreview;
  const existingMatch = state.existingImportMatch;
  const focusImportIssue = state.focusImportIssue;
  const importFocusNodeId = state.importFocusNodeId;
  const importFocusIssueId = state.importFocusIssueId;
  const confirmLabel = existingMatch ? 'Replace & save' : 'Confirm & save';
  const largeFile = (preview?.nodeCount ?? 0) >= LARGE_IMPORT_NODE_COUNT;
  const treeIndex = useMemo(
    () => buildImportChildrenIndex(preview?.previewNodes ?? []),
    [preview],
  );
  const nodesById = useMemo(() => {
    const map = new Map<string, EquipmentImportPreviewNode>();
    for (const node of preview?.previewNodes ?? []) {
      map.set(node.templateId, node);
    }
    return map;
  }, [preview]);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  // Local so the replace checkbox does not re-render Repository Builder / remount the tree.
  const [replaceAccepted, setReplaceAccepted] = useState(false);

  useEffect(() => {
    setReplaceAccepted(false);
    if (!preview) {
      setExpandedIds(new Set());
      return;
    }
    // Large uploads stay fully collapsed so the dialog stays interactive (expand as needed).
    if ((preview.nodeCount ?? 0) >= LARGE_IMPORT_NODE_COUNT) {
      setExpandedIds(new Set());
      return;
    }
    const roots = preview.previewNodes
      .filter((node) => !node.parentTemplateId && treeIndex.parentIds.has(node.templateId))
      .map((node) => node.templateId);
    setExpandedIds(new Set(roots));
  }, [preview, treeIndex.parentIds]);

  useEffect(() => {
    if (!preview || !importFocusNodeId) {
      return;
    }
    const ancestors = importAncestorIds(nodesById, importFocusNodeId);
    if (ancestors.length <= 1) {
      return;
    }
    startTransition(() => {
      setExpandedIds((current) => {
        const next = new Set(current);
        for (const id of ancestors.slice(0, -1)) {
          next.add(id);
        }
        return next;
      });
    });
  }, [nodesById, preview, importFocusNodeId]);

  const toggleExpanded = useCallback((templateId: string) => {
    startTransition(() => {
      setExpandedIds((current) => {
        const next = new Set(current);
        if (next.has(templateId)) {
          next.delete(templateId);
        } else {
          next.add(templateId);
        }
        return next;
      });
    });
  }, []);

  const expandCollapseAll = useCallback(() => {
    startTransition(() => {
      setExpandedIds((current) => {
        if (largeFile) {
          if (current.size > 1) {
            const roots = (preview?.previewNodes ?? [])
              .filter((node) => !node.parentTemplateId && treeIndex.parentIds.has(node.templateId))
              .map((node) => node.templateId);
            return new Set(roots);
          }
          const shallow = (preview?.previewNodes ?? [])
            .filter((node) => node.depth <= 1 && treeIndex.parentIds.has(node.templateId))
            .map((node) => node.templateId);
          return new Set(shallow);
        }
        const fullyExpanded =
          treeIndex.parentIds.size > 0 && [...treeIndex.parentIds].every((id) => current.has(id));
        if (fullyExpanded) {
          const roots = (preview?.previewNodes ?? [])
            .filter((node) => !node.parentTemplateId && treeIndex.parentIds.has(node.templateId))
            .map((node) => node.templateId);
          return new Set(roots);
        }
        return new Set(treeIndex.parentIds);
      });
    });
  }, [largeFile, preview, treeIndex.parentIds]);

  const selectTreeNode = useCallback(
    (templateId: string) => {
      const issue = preview?.issues.find((entry) => entry.nodeId === templateId);
      focusImportIssue(issue?.id ?? `node:${templateId}`, templateId);
    },
    [focusImportIssue, preview],
  );

  const canConfirm = Boolean(
    state.canConfirmImport && (!existingMatch || replaceAccepted),
  );

  return (
    <Dialog
      visible={state.importVisible && Boolean(preview)}
      modal
      header="Upload review"
      className="app-dialog ma-import-dialog"
      style={{ width: 'min(92rem, 98vw)', height: '94vh' }}
      onHide={state.closeImportPreview}
      footer={
        <>
          <Button
            label="Cancel"
            severity="secondary"
            outlined
            disabled={state.saving}
            onClick={state.closeImportPreview}
          />
          <Button
            label={confirmLabel}
            icon="pi pi-check"
            loading={state.saving}
            disabled={!canConfirm || state.saving}
            onClick={() => void state.confirmImport({ replaceAccepted })}
          />
        </>
      }
    >
      {!preview ? null : (
        <>
          <div className="ma-import-summary">
            <div className="ma-import-summary__item">
              <span>File</span>
              <strong title={preview.fileName}>{preview.fileName}</strong>
            </div>
            <div className="ma-import-summary__item">
              <span>Equipment</span>
              <strong>{preview.equipmentName || '—'}</strong>
            </div>
            <div className="ma-import-summary__item">
              <span>Nodes</span>
              <strong>{preview.nodeCount.toLocaleString()}</strong>
            </div>
            <div className={`ma-import-summary__item${preview.errorCount ? ' is-error' : ' is-ok'}`}>
              <span>Errors</span>
              <strong>{preview.errorCount}</strong>
            </div>
          </div>

          {existingMatch ? (
            <div className="ma-import-replace">
              <i className="pi pi-exclamation-circle" />
              <div className="ma-import-replace__body">
                <p>
                  Equipment <strong>{preview.equipmentName}</strong> already exists as{' '}
                  <strong>{existingMatch.equipmentId}</strong>. Confirming will replace its saved tree
                  with this upload.
                </p>
                <label className="ma-import-replace__check">
                  <Checkbox
                    inputId="ma-import-replace"
                    checked={replaceAccepted}
                    onChange={(event) => setReplaceAccepted(Boolean(event.checked))}
                  />
                  <span>Replace the existing equipment tree</span>
                </label>
              </div>
            </div>
          ) : null}

          {!preview.isValid ? (
            <p className="ma-import-banner ma-import-banner--error">
              Fix the issues below before you can confirm. Confirm stays disabled until the file is
              valid{existingMatch ? ' and replace is accepted' : ''}.
            </p>
          ) : existingMatch && !replaceAccepted ? (
            <p className="ma-import-banner ma-import-banner--warn">
              Accept replace above to enable Confirm, or Cancel to keep the existing tree.
            </p>
          ) : (
            <p className="ma-import-banner ma-import-banner--ok">
              Validation passed. Review the tree, then confirm to save.
            </p>
          )}

          <div className="ma-import-layout">
            <ImportTreePanel
              nodes={preview.previewNodes}
              childrenByParent={treeIndex.childrenByParent}
              parentIds={treeIndex.parentIds}
              focusNodeId={importFocusNodeId}
              expandedIds={expandedIds}
              largeFile={largeFile}
              onToggle={toggleExpanded}
              onExpandCollapseAll={expandCollapseAll}
              onSelect={selectTreeNode}
            />

            <section className="ma-import-panel">
              <header className="ma-import-panel__head">
                <h3>Issues</h3>
                <span>{preview.issues.length.toLocaleString()}</span>
              </header>
              <div className="ma-import-panel__body">
                {!preview.issues.length ? (
                  <p className="ma-empty">No validation issues.</p>
                ) : (
                  <ul className="ma-import-issues">
                    {preview.issues.map((issue) => (
                      <li key={issue.id}>
                        <button
                          type="button"
                          className={`ma-import-issue${importFocusIssueId === issue.id ? ' is-active' : ''}`}
                          onClick={() => focusImportIssue(issue.id, issue.nodeId)}
                        >
                          <span className={`ma-import-issue__tag ma-import-issue__tag--${issue.severity}`}>
                            {issue.severity === 'error' ? 'Error' : 'Warn'}
                          </span>
                          <span className="ma-import-issue__text">
                            {issue.rowNumber != null ? `Row ${issue.rowNumber}` : 'File'}
                            {issue.nodeId ? ` · ${issue.nodeId}` : ''}
                            {`: ${issue.message}`}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          </div>
        </>
      )}
    </Dialog>
  );
}
