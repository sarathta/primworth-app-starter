import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { confirmDialog } from 'primereact/confirmdialog';
import { useAppToast } from '@/hooks/useAppToast';
import { maService } from '@/services/maService';
import type { EquipmentDefinition, EquipmentNode, EquipmentNodeType, EquipmentTreeListItem } from '@/types/ma.types';
import { getApiErrorMessage } from '@/utils/crewPlanner/crewPlannerApiHelpers';
import {
  EQUIPMENT_TEMPLATE_FILE_BASE,
  isEquipmentTemplateFileName,
  readEquipmentTreeFile,
  type EquipmentImportResult,
} from '@/utils/ma/equipmentImport.util';
import { downloadEquipmentTreeExcel } from '@/utils/ma/equipmentTemplate.util';
import {
  ancestorIds,
  appendNode,
  canonicalNodeId,
  childTypeOf,
  childTypesOf,
  childrenOf,
  createNode,
  deriveChildNode,
  descendantIds,
  equipmentRootsFromList,
  findNode,
  hydrateEquipmentNodes,
  nextEquipmentId,
  isAllowedChild,
  listItemNodeCount,
  mergeEquipmentNodes,
  moveSibling,
  patchNodeFields,
  buildSearchIndex,
  querySearchIndex,
  removeNode,
  nodeSequences,
  subtreeNodes,
  toStoredJson,
} from '@/utils/ma/equipmentTree';

function rewriteEquipmentRootId(definition: EquipmentDefinition, equipmentId: string): EquipmentDefinition {
  const root = definition.nodes.find((node) => node.nodeType === 'Equipment' && !node.parentId);
  if (!root || root.id === equipmentId) {
    return definition;
  }
  const previousId = root.id;
  return {
    nodes: definition.nodes.map((node) => ({
      ...node,
      id: node.id === previousId ? equipmentId : node.id,
      parentId: node.parentId === previousId ? equipmentId : node.parentId,
    })),
  };
}

const ALL_EQUIPMENT = '__all__';
// Expand opens ancestors through Issue so Root Cause rows are visible.
const BULK_EXPAND_MAX_DEPTH = 2;
// Large selected trees stop at Check so Recommendation/Step rows are not mounted.
const LARGE_EXPAND_LIMIT = 400;
const LARGE_EXPAND_STOP_TYPES = new Set<EquipmentNodeType>(['Check', 'Recommendation', 'Step']);

function equipmentRoot(nodes: EquipmentNode[], nodeId: string | null): EquipmentNode | null {
  let current = findNode(nodes, nodeId);
  const seen = new Set<string>();
  while (current) {
    if (current.nodeType === 'Equipment' && !current.parentId) {
      return current;
    }
    if (!current.parentId || seen.has(current.id)) {
      break;
    }
    seen.add(current.id);
    current = findNode(nodes, current.parentId);
  }
  return null;
}

function equipmentSlice(nodes: EquipmentNode[], equipmentId: string): EquipmentNode[] {
  return subtreeNodes(nodes, equipmentId);
}

const RENDER_ALL = new Set(['*']);

function expandableParentIds(scope: EquipmentNode[], selected: EquipmentNode | null): string[] {
  const limitLargeTree = Boolean(selected) && scope.length > LARGE_EXPAND_LIMIT;
  return scope
    .filter((node) => {
      if (childrenOf(scope, node.id).length === 0) {
        return false;
      }
      if (!selected) {
        return node.depth <= BULK_EXPAND_MAX_DEPTH;
      }
      if (limitLargeTree && LARGE_EXPAND_STOP_TYPES.has(node.nodeType)) {
        return false;
      }
      return true;
    })
    .map((node) => node.id);
}

export function useRepositoryBuilder() {
  const toast = useAppToast();
  const [items, setItems] = useState<EquipmentTreeListItem[]>([]);
  const [sequences, setSequences] = useState<Record<string, number>>({});
  const [allNodes, setAllNodes] = useState<EquipmentNode[]>([]);
  const [selectedEquipmentId, setSelectedEquipmentId] = useState<string>(ALL_EQUIPMENT);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState('');
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [newDialogVisible, setNewDialogVisible] = useState(false);
  const [newEquipmentName, setNewEquipmentName] = useState('');
  const [renderPath, setRenderPath] = useState<Set<string>>(RENDER_ALL);
  const [importPreview, setImportPreview] = useState<EquipmentImportResult | null>(null);
  const [importVisible, setImportVisible] = useState(false);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [importFocusIssueId, setImportFocusIssueId] = useState<string | null>(null);
  const [importFocusNodeId, setImportFocusNodeId] = useState<string | null>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const allNodesRef = useRef(allNodes);
  const selectedNodeIdRef = useRef(selectedNodeId);
  const itemsRef = useRef(items);
  const hydratedIdsRef = useRef(new Set<string>());
  const hydratingIdsRef = useRef(new Set<string>());
  const hydrateTasksRef = useRef(new Map<string, Promise<EquipmentNode[]>>());
  const catalogIdRef = useRef(0);
  const equipmentSeqRef = useRef<Map<string, Record<string, number>>>(new Map());
  const [hydratingIds, setHydratingIds] = useState<Set<string>>(new Set());
  allNodesRef.current = allNodes;
  selectedNodeIdRef.current = selectedNodeId;
  itemsRef.current = items;

  const markRenderPath = useCallback((...nodeIds: Array<string | null | undefined>) => {
    const ids = new Set<string>();
    for (const nodeId of nodeIds) {
      for (const id of ancestorIds(allNodesRef.current, nodeId ?? null)) {
        ids.add(id);
      }
    }
    setRenderPath(ids.size ? ids : RENDER_ALL);
  }, []);

  const nodes = useMemo(() => {
    if (selectedEquipmentId === ALL_EQUIPMENT || !search.trim()) {
      return allNodes;
    }
    return equipmentSlice(allNodes, selectedEquipmentId);
  }, [allNodes, search, selectedEquipmentId]);
  const selectedNode = useMemo(() => findNode(allNodes, selectedNodeId), [allNodes, selectedNodeId]);
  const activeEquipment = useMemo(() => {
    if (selectedEquipmentId !== ALL_EQUIPMENT) {
      return findNode(allNodes, selectedEquipmentId);
    }
    return equipmentRoot(allNodes, selectedNodeId);
  }, [allNodes, selectedEquipmentId, selectedNodeId]);
  const root = activeEquipment;
  const totalNodeCount = useMemo(() => {
    let saved = 0;
    const savedIds = new Set<string>();
    for (const item of items) {
      savedIds.add(item.equipmentId);
      saved += listItemNodeCount(item);
    }
    let extra = 0;
    for (const node of allNodes) {
      if (node.nodeType !== 'Equipment' || node.parentId || savedIds.has(node.id)) {
        continue;
      }
      extra += 1 + descendantIds(allNodes, node.id).length;
    }
    return saved + extra;
  }, [allNodes, items]);
  const pendingChildIds = useMemo(() => {
    const pending = new Set<string>();
    for (const item of items) {
      if (hydratedIdsRef.current.has(item.equipmentId)) {
        continue;
      }
      if (listItemNodeCount(item) > 1) {
        pending.add(item.equipmentId);
      }
    }
    return pending;
  }, [allNodes, items]);
  const equipmentChoices = useMemo(() => {
    const roots = childrenOf(allNodes, null).filter((node) => node.nodeType === 'Equipment' && !node.parentId);
    const byId = new Map(roots.map((node) => [node.id, node]));
    const savedIds = new Set(items.map((item) => item.equipmentId));
    return [
      ...items.map((item) => ({
        label: byId.get(item.equipmentId)?.name ?? item.equipmentName,
        value: item.equipmentId,
      })),
      ...roots
        .filter((node) => !savedIds.has(node.id))
        .map((node) => ({ label: `${node.name} (unsaved)`, value: node.id })),
    ];
  }, [allNodes, items]);
  const searchIndex = useMemo(
    () => (search.trim() ? buildSearchIndex(nodes) : { records: [], parentById: new Map() }),
    [nodes, search],
  );
  const searchQuery = useMemo(() => querySearchIndex(searchIndex, search), [searchIndex, search]);
  const visibleIds = searchQuery.ids;
  const nextChildTypes = selectedNode ? childTypesOf(selectedNode.nodeType) : [];
  const nextChildType = selectedNode ? childTypeOf(selectedNode.nodeType) : null;
  const expansionScope = useMemo(() => {
    if (selectedNode) {
      return subtreeNodes(allNodes, selectedNode.id);
    }
    if (selectedEquipmentId !== ALL_EQUIPMENT) {
      return subtreeNodes(allNodes, selectedEquipmentId);
    }
    return allNodes;
  }, [allNodes, selectedEquipmentId, selectedNode]);
  const allExpanded = useMemo(() => {
    const parents = expandableParentIds(expansionScope, selectedNode);
    return parents.length > 0 && parents.every((nodeId) => expandedIds.has(nodeId));
  }, [expandedIds, expansionScope, selectedNode]);

  const loadList = useCallback(async () => {
    const response = await maService.getEquipmentList();
    const items = (response.items ?? []).map((item) => ({
      ...item,
      equipmentId: canonicalNodeId(item.equipmentId),
    }));
    itemsRef.current = items;
    setSequences(response.sequences ?? {});
    return { ...response, items };
  }, []);

  const ensureHydrated = useCallback((equipmentId: string | null | undefined) => {
    if (!equipmentId || hydratedIdsRef.current.has(equipmentId)) {
      return Promise.resolve(allNodesRef.current);
    }

    const pending = hydrateTasksRef.current.get(equipmentId);
    if (pending) {
      return pending;
    }

    const catalogId = catalogIdRef.current;
    const task = (async () => {
      let definition = itemsRef.current.find((entry) => entry.equipmentId === equipmentId)?.definition
        ?? maService.readEquipmentDefinition(equipmentId);

      if (!definition?.nodes?.length) {
        hydratingIdsRef.current.add(equipmentId);
        setHydratingIds(new Set(hydratingIdsRef.current));
        try {
          const detail = await maService.getEquipment(equipmentId);
          definition = detail.definition;
        } catch (error) {
          toast.error(getApiErrorMessage(error, 'Failed to load equipment tree.'), 'Error');
          return allNodesRef.current;
        } finally {
          hydratingIdsRef.current.delete(equipmentId);
          setHydratingIds(new Set(hydratingIdsRef.current));
        }
      }

      if (catalogId !== catalogIdRef.current) {
        return allNodesRef.current;
      }

      if (hydratedIdsRef.current.has(equipmentId)) {
        return allNodesRef.current;
      }

      if (!definition?.nodes?.length) {
        hydratedIdsRef.current.add(equipmentId);
        return allNodesRef.current;
      }

      const incoming = hydrateEquipmentNodes(equipmentId, definition);
      hydratedIdsRef.current.add(equipmentId);
      equipmentSeqRef.current.set(equipmentId, nodeSequences(incoming));
      const next = mergeEquipmentNodes(allNodesRef.current, equipmentId, incoming);
      allNodesRef.current = next;
      startTransition(() => {
        setAllNodes(next);
        markRenderPath(equipmentId);
      });
      return next;
    })();

    hydrateTasksRef.current.set(equipmentId, task);
    void task.finally(() => {
      if (hydrateTasksRef.current.get(equipmentId) === task) {
        hydrateTasksRef.current.delete(equipmentId);
      }
    });
    return task;
  }, [markRenderPath, toast]);

  const showCatalog = useCallback((list: EquipmentTreeListItem[], selection = ALL_EQUIPMENT, selectNodeId?: string | null) => {
    const roots = equipmentRootsFromList(list);
    const equipmentId = list.some((item) => item.equipmentId === selection) ? selection : ALL_EQUIPMENT;
    const firstId = list[0]?.equipmentId ?? null;
    const nextNodeId =
      selectNodeId && list.some((item) => item.equipmentId === selectNodeId)
        ? selectNodeId
        : equipmentId === ALL_EQUIPMENT
          ? firstId
          : equipmentId;
    catalogIdRef.current += 1;
    hydratedIdsRef.current = new Set();
    hydratingIdsRef.current = new Set();
    hydrateTasksRef.current = new Map();
    setHydratingIds(new Set());
    equipmentSeqRef.current = new Map();
    itemsRef.current = list;
    allNodesRef.current = roots;
    setItems(list);
    setAllNodes(roots);
    setSelectedEquipmentId(equipmentId);
    setSelectedNodeId(nextNodeId);
    setRenderPath(RENDER_ALL);
    setExpandedIds(new Set());
    setSearch('');
    setDirty(false);
    if (nextNodeId) {
      void ensureHydrated(nextNodeId);
    }
  }, [ensureHydrated]);

  useEffect(() => {
    let active = true;
    void loadList()
      .then((response) => {
        if (active) {
          showCatalog(response.items ?? []);
        }
      })
      .catch((error: unknown) => {
        if (active) {
          toast.error(getApiErrorMessage(error, 'Failed to load equipment.'), 'Error');
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [loadList, showCatalog, toast]);

  const requestEquipmentChange = useCallback((equipmentId: string) => {
    if (!equipmentId || equipmentId === selectedEquipmentId) {
      return;
    }
    setSelectedEquipmentId(equipmentId);
    setSearch('');
    setRenderPath(RENDER_ALL);
    if (equipmentId === ALL_EQUIPMENT) {
      return;
    }
    void ensureHydrated(equipmentId);
    setSelectedNodeId(equipmentId);
    setExpandedIds((current) => new Set([...current, equipmentId]));
  }, [ensureHydrated, selectedEquipmentId]);

  const createEquipment = useCallback(() => {
    const name = newEquipmentName.trim();
    if (!name) {
      toast.warn('Enter an equipment name.', 'Equipment');
      return;
    }

    const currentNodes = allNodesRef.current;
    const local = nodeSequences(childrenOf(currentNodes, null));
    const created = createNode(
      currentNodes,
      {
        ...sequences,
        EQP: Math.max(sequences.EQP ?? 0, local.EQP ?? 0),
      },
      'Equipment',
      null,
      name,
    );
    const node = {
      ...created.node,
      depth: 0,
      path: created.node.name || created.node.id,
    };
    setSequences(created.sequences);
    equipmentSeqRef.current.set(node.id, created.sequences);
    hydratedIdsRef.current.add(node.id);
    setAllNodes((current) => appendNode(current, node));
    setSelectedEquipmentId(node.id);
    setSelectedNodeId(node.id);
    setRenderPath(new Set([node.id]));
    setExpandedIds(new Set([node.id]));
    setSearch('');
    setDirty(true);
    setNewEquipmentName('');
    setNewDialogVisible(false);
  }, [newEquipmentName, sequences, toast]);

  const addChild = useCallback(async (parentId?: string, childTypeOverride?: EquipmentNodeType) => {
    let currentNodes = allNodesRef.current;
    const parentHint = findNode(currentNodes, parentId ?? selectedNodeIdRef.current);
    const rootHint = parentHint ? equipmentRoot(currentNodes, parentHint.id) : null;
    if (rootHint) {
      currentNodes = await ensureHydrated(rootHint.id);
    }
    const parent = findNode(currentNodes, parentId ?? selectedNodeIdRef.current);
    const childType =
      childTypeOverride && parent && isAllowedChild(parent.nodeType, childTypeOverride)
        ? childTypeOverride
        : parent
          ? childTypeOf(parent.nodeType)
          : null;
    const rootNodeValue = parent ? equipmentRoot(currentNodes, parent.id) : null;
    if (!parent || !childType || !rootNodeValue) {
      return;
    }

    const created = createNode(
      currentNodes,
      equipmentSeqRef.current.get(rootNodeValue.id)
        ?? nodeSequences(subtreeNodes(currentNodes, rootNodeValue.id)),
      childType,
      parent.id,
      `New ${childType}`,
    );
    equipmentSeqRef.current.set(rootNodeValue.id, created.sequences);
    const node = deriveChildNode(parent, {
      ...created.node,
      id: `${rootNodeValue.id}/${created.node.id}`,
    });
    setAllNodes((current) => appendNode(current, node));
    setDirty(true);
    markRenderPath(selectedNodeIdRef.current, parent.id, node.id);
    setSelectedNodeId(node.id);
    setExpandedIds((current) => {
      if (current.has(parent.id)) {
        return current;
      }
      const next = new Set(current);
      next.add(parent.id);
      return next;
    });
  }, [ensureHydrated, markRenderPath]);

  const updateSelected = useCallback((patch: Partial<Pick<EquipmentNode, 'name' | 'description' | 'attributes'>>) => {
    const nodeId = selectedNodeIdRef.current;
    if (!nodeId) {
      return;
    }

    const current = allNodesRef.current;
    const next = patchNodeFields(current, nodeId, patch);
    if (next === current) {
      return;
    }

    setAllNodes(next);
    markRenderPath(nodeId);
    setDirty(true);
  }, [markRenderPath]);

  const deleteSelected = useCallback(() => {
    const node = findNode(allNodesRef.current, selectedNodeIdRef.current);
    if (!node) {
      return;
    }

    const childCount = descendantIds(allNodesRef.current, node.id).length;
    confirmDialog({
      message: childCount
        ? `Delete "${node.name}" and everything under it (${childCount} nested node${childCount === 1 ? '' : 's'})?`
        : `Delete "${node.name}"?`,
      header: 'Delete node',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Delete',
      rejectLabel: 'Cancel',
      acceptClassName: 'p-button-danger',
      accept: () => {
        const current = allNodesRef.current;
        const latest = findNode(current, node.id);
        if (!latest) {
          return;
        }

        const savedRoot = !latest.parentId && items.some((item) => item.equipmentId === latest.id);
        if (savedRoot) {
          void maService.deleteEquipment(latest.id).then(async () => {
            const response = await loadList();
            showCatalog(response.items ?? []);
            toast.success('Equipment deleted.', 'Deleted');
          }).catch((error: unknown) => {
            toast.error(getApiErrorMessage(error, 'Failed to delete equipment.'), 'Error');
          });
          return;
        }

        const parentId = latest.parentId;
        const next = removeNode(current, latest.id);
        setAllNodes(next);
        setDirty(true);
        markRenderPath(parentId, latest.id);
        setSelectedNodeId(parentId);
        if (!childrenOf(next, null).some((item) => item.nodeType === 'Equipment')) {
          setSelectedEquipmentId(ALL_EQUIPMENT);
          setDirty(false);
        }
      },
    });
  }, [items, loadList, markRenderPath, showCatalog, toast]);

  const saveTree = useCallback(async () => {
    const rootNodeValue = activeEquipment;
    if (!rootNodeValue) {
      toast.warn('Select an equipment before saving.', 'Save');
      return;
    }

    if (!rootNodeValue.name.trim()) {
      toast.warn('Equipment name is required.', 'Save');
      return;
    }

    setSaving(true);
    try {
      const nodes = await ensureHydrated(rootNodeValue.id);
      await maService.saveEquipment({
        equipmentId: rootNodeValue.id,
        equipmentName: rootNodeValue.name.trim(),
        definition: toStoredJson(equipmentSlice(nodes, rootNodeValue.id)),
      });
      const savedId = rootNodeValue.id;
      const response = await loadList();
      showCatalog(response.items ?? [], ALL_EQUIPMENT, savedId);
      toast.success('Equipment tree saved.', 'Saved');
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Failed to save equipment.'), 'Error');
    } finally {
      setSaving(false);
    }
  }, [activeEquipment, ensureHydrated, loadList, showCatalog, toast]);

  const buildSelectedEquipmentJson = useCallback(async () => {
    const rootNodeValue = activeEquipment;
    if (!rootNodeValue) {
      return '';
    }

    const nodes = await ensureHydrated(rootNodeValue.id);
    return JSON.stringify(
      {
        equipmentId: rootNodeValue.id,
        equipmentName: rootNodeValue.name.trim(),
        definition: toStoredJson(equipmentSlice(nodes, rootNodeValue.id)),
      },
      null,
      2,
    );
  }, [activeEquipment, ensureHydrated]);

  const setSelectedNodeIdSafe = useCallback((nodeId: string | null) => {
    const current = findNode(allNodesRef.current, nodeId);
    const root = current ? equipmentRoot(allNodesRef.current, current.id) : findNode(allNodesRef.current, nodeId);
    if (root?.nodeType === 'Equipment') {
      void ensureHydrated(root.id);
    }
    markRenderPath(selectedNodeIdRef.current, nodeId);
    setSelectedNodeId(nodeId);
  }, [ensureHydrated, markRenderPath]);

  const toggleExpanded = useCallback((nodeId: string) => {
    const node = findNode(allNodesRef.current, nodeId);
    if (node?.nodeType === 'Equipment' && !node.parentId) {
      void ensureHydrated(nodeId);
    }
    markRenderPath(nodeId);
    setExpandedIds((current) => {
      const next = new Set(current);
      if (next.has(nodeId)) {
        next.delete(nodeId);
      } else {
        next.add(nodeId);
      }
      return next;
    });
  }, [ensureHydrated, markRenderPath]);

  const setAllExpanded = useCallback((expanded: boolean) => {
    if (selectedNode) {
      const root = equipmentRoot(allNodesRef.current, selectedNode.id);
      if (root) {
        void ensureHydrated(root.id);
      }
    }
    const scope = selectedNode
      ? subtreeNodes(allNodesRef.current, selectedNode.id)
      : allNodesRef.current;
    const parentIds = expandableParentIds(scope, selectedNode);
    const scopedIds = selectedNode ? new Set(scope.map((node) => node.id)) : null;

    startTransition(() => {
      setRenderPath(selectedNode ? new Set(ancestorIds(allNodesRef.current, selectedNode.id)) : RENDER_ALL);
      setExpandedIds((current) => {
        if (expanded) {
          if (!scopedIds) {
            return new Set(parentIds);
          }
          const next = new Set(current);
          for (const id of parentIds) {
            next.add(id);
          }
          return next;
        }

        if (!scopedIds) {
          return new Set();
        }

        const next = new Set<string>();
        for (const id of current) {
          if (!scopedIds.has(id)) {
            next.add(id);
          }
        }
        return next;
      });
    });
  }, [ensureHydrated, selectedNode]);

  const reorderSelected = useCallback((direction: -1 | 1) => {
    const nodeId = selectedNodeIdRef.current;
    if (!nodeId) {
      return;
    }
    setAllNodes((current) => moveSibling(current, nodeId, direction));
    markRenderPath(nodeId);
    setDirty(true);
  }, [markRenderPath]);

  const existingImportMatch = useMemo(() => {
    if (!importPreview?.equipmentName) {
      return null;
    }
    return (
      items.find((item) => item.equipmentName.trim() === importPreview.equipmentName.trim()) ?? null
    );
  }, [importPreview, items]);

  const canConfirmImport = Boolean(importPreview?.isValid && importPreview.definition);

  const canExportSelectedEquipment = Boolean(activeEquipment?.id);

  const exportSelectedEquipment = useCallback(async () => {
    const equipmentId = activeEquipment?.id;
    if (!equipmentId) {
      toast.warn('Select an equipment in the tree first.', 'Export');
      return;
    }

    const listItem = items.find((item) => item.equipmentId === equipmentId);
    const equipmentName = listItem?.equipmentName || activeEquipment?.name || equipmentId;

    setExporting(true);
    try {
      await ensureHydrated(equipmentId);
      const scope = subtreeNodes(allNodesRef.current, equipmentId);
      if (!scope.length) {
        toast.error('Equipment tree is empty or still loading.', 'Export');
        return;
      }
      // Yield so the button can show loading before building a large workbook.
      await new Promise<void>((resolve) => {
        window.setTimeout(resolve, 0);
      });
      downloadEquipmentTreeExcel(scope, equipmentId, equipmentName);
      toast.success('Equipment Excel downloaded.', 'Export');
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Failed to export equipment Excel.'), 'Export');
    } finally {
      setExporting(false);
    }
  }, [activeEquipment, ensureHydrated, items, toast]);

  const openUploadPicker = useCallback(() => {
    uploadInputRef.current?.click();
  }, []);

  const closeImportPreview = useCallback(() => {
    setImportVisible(false);
    setImportPreview(null);
    setImportFocusIssueId(null);
    setImportFocusNodeId(null);
    if (uploadInputRef.current) {
      uploadInputRef.current.value = '';
    }
  }, []);

  const handleUploadFile = useCallback(
    async (file: File | null | undefined) => {
      if (!file) {
        return;
      }
      const lower = file.name.toLowerCase();
      if (!lower.endsWith('.xlsx') && !lower.endsWith('.xls')) {
        toast.warn('Please upload a valid Excel file (.xlsx / .xls).', 'Upload');
        return;
      }
      if (!isEquipmentTemplateFileName(file.name)) {
        toast.warn(
          `Upload the template file named ${EQUIPMENT_TEMPLATE_FILE_BASE}.xlsx (copies like ${EQUIPMENT_TEMPLATE_FILE_BASE}(1).xlsx are OK).`,
          'Upload',
        );
        if (uploadInputRef.current) {
          uploadInputRef.current.value = '';
        }
        return;
      }

      setImporting(true);
      try {
        // Yield so the Upload button can show its loading state before heavy Excel parse.
        await new Promise<void>((resolve) => {
          window.setTimeout(resolve, 0);
        });
        const result = await readEquipmentTreeFile(file);
        if (result.headerError) {
          toast.error(result.headerError, 'Upload');
          return;
        }
        setImportPreview(result);
        setImportFocusIssueId(result.issues[0]?.id ?? null);
        setImportFocusNodeId(result.issues[0]?.nodeId || result.previewNodes[0]?.templateId || null);
        setImportVisible(true);
      } catch (error) {
        toast.error(getApiErrorMessage(error, 'Failed to read the Excel file.'), 'Upload');
      } finally {
        setImporting(false);
        if (uploadInputRef.current) {
          uploadInputRef.current.value = '';
        }
      }
    },
    [toast],
  );

  const focusImportIssue = useCallback((issueId: string, nodeId: string) => {
    startTransition(() => {
      setImportFocusIssueId(issueId);
      setImportFocusNodeId(nodeId || null);
    });
  }, []);

  const confirmImport = useCallback(
    async (options?: { replaceAccepted?: boolean }) => {
      if (!importPreview?.isValid || !importPreview.definition) {
        return;
      }
      if (existingImportMatch && !options?.replaceAccepted) {
        return;
      }

      const equipmentName = importPreview.equipmentName.trim();
      if (!equipmentName) {
        toast.warn('Equipment name is required in the file.', 'Upload');
        return;
      }

      setSaving(true);
      try {
        let definition = importPreview.definition;
        let equipmentId =
          definition.nodes.find((node) => node.nodeType === 'Equipment' && !node.parentId)?.id ?? '';

        if (existingImportMatch) {
          equipmentId = existingImportMatch.equipmentId;
          definition = rewriteEquipmentRootId(definition, equipmentId);
        } else if (equipmentId) {
          const existingIds = [
            ...itemsRef.current.map((item) => item.equipmentId),
            ...childrenOf(allNodesRef.current, null).map((node) => node.id),
          ];
          equipmentId = nextEquipmentId(existingIds, sequences.EQP ?? 0);
          definition = rewriteEquipmentRootId(definition, equipmentId);
        }

        if (!equipmentId) {
          toast.error('Could not resolve the equipment id from the upload.', 'Upload');
          return;
        }

        await maService.saveEquipment({
          equipmentId,
          equipmentName,
          definition,
        });
        const response = await loadList();
        showCatalog(response.items ?? [], ALL_EQUIPMENT, equipmentId);
        closeImportPreview();
        toast.success(
          existingImportMatch ? 'Equipment tree replaced from upload.' : 'Equipment tree imported.',
          'Uploaded',
        );
      } catch (error) {
        toast.error(getApiErrorMessage(error, 'Failed to save uploaded equipment.'), 'Upload');
      } finally {
        setSaving(false);
      }
    },
    [closeImportPreview, existingImportMatch, importPreview, loadList, sequences.EQP, showCatalog, toast],
  );

  return {
    items,
    nodes,
    treeNodes: allNodes,
    treeRootId: selectedEquipmentId === ALL_EQUIPMENT ? null : selectedEquipmentId,
    root,
    totalNodeCount,
    selectedEquipmentId,
    selectedNode,
    selectedNodeId,
    setSelectedNodeId: setSelectedNodeIdSafe,
    renderPath,
    expandedIds,
    search,
    setSearch,
    searchMatchTotal: searchQuery.total,
    searchMatchShown: searchQuery.shown,
    dirty,
    loading,
    saving,
    visibleIds,
    pendingChildIds,
    hydratingIds,
    nextChildType,
    nextChildTypes,
    allExpanded,
    allEquipmentValue: ALL_EQUIPMENT,
    equipmentChoices,
    newDialogVisible,
    setNewDialogVisible,
    newEquipmentName,
    setNewEquipmentName,
    requestEquipmentChange,
    createEquipment,
    addChild,
    updateSelected,
    deleteSelected,
    saveTree,
    buildSelectedEquipmentJson,
    toggleExpanded,
    setAllExpanded,
    reorderSelected,
    uploadInputRef,
    canExportSelectedEquipment,
    exportSelectedEquipment,
    exporting,
    openUploadPicker,
    handleUploadFile,
    importing,
    importVisible,
    importPreview,
    existingImportMatch,
    canConfirmImport,
    importFocusIssueId,
    importFocusNodeId,
    focusImportIssue,
    closeImportPreview,
    confirmImport,
  };
}

export type { EquipmentNodeType };
