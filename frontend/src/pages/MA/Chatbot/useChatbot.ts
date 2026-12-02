import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useAppToast } from '@/hooks/useAppToast';
import { useHeaderReload } from '@/hooks/useHeaderReload';
import { maService } from '@/services/maService';
import type {
  ChatbotChoice,
  ChatbotEquipmentItem,
  ChatbotMessage,
  EquipmentAttribute,
  EquipmentNode,
  EquipmentNodeType,
} from '@/types/ma.types';
import { getApiErrorMessage } from '@/utils/crewPlanner/crewPlannerApiHelpers';
import {
  childTypeOf,
  childrenOf,
  findNode,
  parseDefinition,
  qualifyNodes,
  storedNodeId,
} from '@/utils/ma/equipmentTree';

function sleep(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function newId() {
  return crypto.randomUUID();
}

function toChoice(node: EquipmentNode): ChatbotChoice {
  return { id: node.id, name: node.name, nodeType: node.nodeType };
}

function promptFor(parent: EquipmentNode, childType: EquipmentNodeType | null, childCount = 0): string {
  if (!childType) {
    return `No further children are available under "${parent.name}". You can go Back or Clear to continue.`;
  }

  const prompts: Record<EquipmentNodeType, string> = {
    Equipment: `Let's start with ${parent.name}.`,
    Subsystem: `Let's diagnose ${parent.name}. Which subsystem should we look at?`,
    Issue: `In ${parent.name}, what issue are you seeing?`,
    'Root Cause': `What might be causing this in ${parent.name}?`,
    Check: `Which check should we run for ${parent.name}?`,
    Recommendation: `Here are the recommended actions for ${parent.name}.`,
    Step:
      childCount > 0
        ? `Here are ${childCount} action step${childCount === 1 ? '' : 's'} for ${parent.name}. Follow them in order.`
        : `Here are the action steps for ${parent.name}.`,
  };
  return prompts[childType];
}

function leafSummary(node: EquipmentNode): string {
  if (node.nodeType === 'Step') {
    return `No further children are available. "${node.name}" is the last step in this path. You can go Back or Clear to continue.`;
  }
  return `No further children are available under "${node.name}". You can go Back or Clear to continue.`;
}

function normalizeCommand(value: string): 'back' | 'clear' | null {
  const term = value.trim().toLowerCase();
  if (term === 'back' || term === 'go back' || term === 'previous') {
    return 'back';
  }
  if (term === 'clear' || term === 'reset' || term === 'start over' || term === 'start') {
    return 'clear';
  }
  return null;
}

function matchChild(children: EquipmentNode[], value: string): EquipmentNode | 'ambiguous' | null {
  const term = value.trim().toLowerCase();
  if (!term) {
    return null;
  }

  const exact = children.filter(
    (node) =>
      node.name.trim().toLowerCase() === term ||
      storedNodeId(node.id).toLowerCase() === term ||
      node.id.toLowerCase() === term,
  );
  if (exact.length === 1) {
    return exact[0];
  }
  if (exact.length > 1) {
    return 'ambiguous';
  }

  const starts = children.filter((node) => node.name.trim().toLowerCase().startsWith(term));
  if (starts.length === 1) {
    return starts[0];
  }
  if (starts.length > 1) {
    return 'ambiguous';
  }

  const contains = children.filter((node) => node.name.trim().toLowerCase().includes(term));
  if (contains.length === 1) {
    return contains[0];
  }
  if (contains.length > 1) {
    return 'ambiguous';
  }
  return null;
}

export function useChatbot() {
  const toast = useAppToast();
  const [items, setItems] = useState<ChatbotEquipmentItem[]>([]);
  const [nodes, setNodes] = useState<EquipmentNode[]>([]);
  const [selectedEquipmentId, setSelectedEquipmentId] = useState<string | null>(null);
  const [path, setPath] = useState<EquipmentNode[]>([]);
  const [messages, setMessages] = useState<ChatbotMessage[]>([]);
  const [draft, setDraftValue] = useState('');
  const [userTyping, setUserTyping] = useState(false);
  const userTypingTimerRef = useRef(0);
  const [search, setSearch] = useState('');
  const [loadingList, setLoadingList] = useState(true);
  const [loadingTree, setLoadingTree] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [typing, setTyping] = useState(false);
  const composerRef = useRef<HTMLInputElement>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const runIdRef = useRef(0);
  const listRunIdRef = useRef(0);
  const pathRef = useRef<EquipmentNode[]>([]);
  const nodesRef = useRef<EquipmentNode[]>([]);
  const selectedEquipmentIdRef = useRef<string | null>(null);

  pathRef.current = path;
  nodesRef.current = nodes;
  selectedEquipmentIdRef.current = selectedEquipmentId;

  const selectedEquipment = useMemo(
    () => items.find((item) => item.equipmentId === selectedEquipmentId) ?? null,
    [items, selectedEquipmentId],
  );
  const currentNode = path[path.length - 1] ?? null;
  const currentChildren = useMemo(
    () => (currentNode ? childrenOf(nodes, currentNode.id) : []),
    [currentNode, nodes],
  );
  const filteredItems = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) {
      return items;
    }
    return items.filter(
      (item) =>
        item.equipmentName.toLowerCase().includes(term) || item.equipmentId.toLowerCase().includes(term),
    );
  }, [items, search]);
  const equipmentChoices = useMemo(
    () => items.map((item) => ({ label: item.equipmentName, value: item.equipmentId })),
    [items],
  );

  const scrollLatestIntoView = useCallback(() => {
    const thread = threadRef.current;
    if (!thread) {
      return;
    }

    const lastMessage = thread.querySelector<HTMLElement>(':scope > .ma-chat-msg:last-child');
    if (!lastMessage) {
      thread.scrollTop = thread.scrollHeight;
      return;
    }

    const actions = lastMessage.querySelector<HTMLElement>('.ma-chat-choices__actions');
    const threadRect = thread.getBoundingClientRect();
    const topRect = lastMessage.getBoundingClientRect();
    const bottomRect = (actions ?? lastMessage).getBoundingClientRect();
    const gap = 18;
    const viewTop = threadRect.top;
    const viewBottom = threadRect.bottom - gap;
    const messageHeight = bottomRect.bottom - topRect.top;
    const viewHeight = viewBottom - viewTop;

    if (bottomRect.bottom <= viewBottom && topRect.top >= viewTop) {
      return;
    }

    if (messageHeight <= viewHeight) {
      if (bottomRect.bottom > viewBottom) {
        thread.scrollTop += bottomRect.bottom - viewBottom;
      } else if (topRect.top < viewTop) {
        thread.scrollTop -= viewTop - topRect.top;
      }
      return;
    }

    if (bottomRect.bottom > viewBottom) {
      thread.scrollTop += bottomRect.bottom - viewBottom;
    }
  }, []);

  const focusComposer = useCallback(() => {
    window.requestAnimationFrame(() => composerRef.current?.focus());
  }, []);

  const stopUserTyping = useCallback(() => {
    window.clearTimeout(userTypingTimerRef.current);
    setUserTyping(false);
  }, []);

  const setDraft = useCallback((value: string) => {
    setDraftValue(value);
    if (!value.trim()) {
      stopUserTyping();
      return;
    }
    setUserTyping(true);
    window.clearTimeout(userTypingTimerRef.current);
    userTypingTimerRef.current = window.setTimeout(() => setUserTyping(false), 900);
  }, [stopUserTyping]);

  useLayoutEffect(() => {
    scrollLatestIntoView();
    const frame = window.requestAnimationFrame(scrollLatestIntoView);
    return () => window.cancelAnimationFrame(frame);
  }, [messages, typing, userTyping, scrollLatestIntoView]);

  useEffect(() => () => window.clearTimeout(userTypingTimerRef.current), []);

  const stillActive = useCallback((runId: number) => runId === runIdRef.current, []);

  const typeAndReveal = useCallback(
    async (
      runId: number,
      text: string,
      choices: ChatbotChoice[],
      details?: { description: string; attributes: EquipmentAttribute[] },
      options?: { keepStreaming?: boolean; withActions?: boolean },
    ) => {
      const withActions = options?.withActions ?? true;
      setTyping(true);
      setStreaming(true);
      await sleep(420);
      if (!stillActive(runId)) {
        return;
      }
      setTyping(false);

      const messageId = newId();
      setMessages((current) => [
        ...current,
        {
          id: messageId,
          role: 'assistant',
          text: '',
          choices,
          revealedCount: 0,
          showActions: false,
          details,
        },
      ]);

      const step = Math.max(1, Math.ceil(text.length / 56));
      for (let index = 0; index < text.length; index += step) {
        if (!stillActive(runId)) {
          return;
        }
        const next = text.slice(0, Math.min(text.length, index + step));
        setMessages((current) =>
          current.map((message) => (message.id === messageId ? { ...message, text: next } : message)),
        );
        await sleep(16);
      }

      for (let index = 0; index < choices.length; index += 1) {
        if (!stillActive(runId)) {
          return;
        }
        await sleep(index < 10 ? 150 : 40);
        setMessages((current) =>
          current.map((message) =>
            message.id === messageId ? { ...message, revealedCount: index + 1 } : message,
          ),
        );
      }

      if (!stillActive(runId)) {
        return;
      }
      await sleep(80);
      if (withActions) {
        setMessages((current) =>
          current.map((message) => (message.id === messageId ? { ...message, showActions: true } : message)),
        );
      }
      if (!options?.keepStreaming) {
        setStreaming(false);
        focusComposer();
      }
    },
    [focusComposer, stillActive],
  );

  const presentNode = useCallback(
    async (runId: number, node: EquipmentNode, tree: EquipmentNode[]) => {
      const children = childrenOf(tree, node.id);
      const childType = children[0]?.nodeType ?? childTypeOf(node.nodeType);
      const details =
        children.length === 0
          ? { description: node.description, attributes: node.attributes ?? [] }
          : undefined;
      const text =
        children.length === 0
          ? leafSummary(node)
          : promptFor(node, childType, children.length);
      await typeAndReveal(
        runId,
        text,
        children.map(toChoice),
        details,
      );
    },
    [typeAndReveal],
  );

  const beginEquipment = useCallback(
    async (runId: number, equipmentId: string, tree: EquipmentNode[], equipmentName: string) => {
      const root = findNode(tree, equipmentId) ?? tree.find((node) => node.nodeType === 'Equipment' && !node.parentId);
      if (!root) {
        setMessages([
          {
            id: newId(),
            role: 'assistant',
            text: `I could not find a diagnostic tree for ${equipmentName}.`,
            revealedCount: 0,
            showActions: true,
          },
        ]);
        setPath([]);
        setStreaming(false);
        setTyping(false);
        focusComposer();
        return;
      }

      setPath([root]);
      setMessages([]);
      await typeAndReveal(
        runId,
        `You're on ${root.name}. I'll walk you through the diagnostic tree.`,
        [],
        undefined,
        { keepStreaming: true, withActions: false },
      );
      if (!stillActive(runId)) {
        return;
      }
      await presentNode(runId, root, tree);
    },
    [focusComposer, presentNode, stillActive, typeAndReveal],
  );

  const loadEquipment = useCallback(
    async (equipmentId: string) => {
      const runId = runIdRef.current + 1;
      runIdRef.current = runId;
      selectedEquipmentIdRef.current = equipmentId;
      setSelectedEquipmentId(equipmentId);
      stopUserTyping();
      setDraft('');
      setMessages([]);
      setPath([]);
      setTyping(false);
      setStreaming(true);
      setLoadingTree(true);
      try {
        const detail = await maService.getChatbotEquipment(equipmentId);
        if (!stillActive(runId)) {
          return;
        }
        const tree = qualifyNodes(detail.equipmentId, parseDefinition(detail.definition).nodes);
        setNodes(tree);
        await beginEquipment(runId, detail.equipmentId, tree, detail.equipmentName);
      } catch (error) {
        if (!stillActive(runId)) {
          return;
        }
        setNodes([]);
        setStreaming(false);
        setTyping(false);
        toast.error(getApiErrorMessage(error, 'Failed to load equipment.'), 'Error');
      } finally {
        if (stillActive(runId)) {
          setLoadingTree(false);
        }
      }
    },
    [beginEquipment, stillActive, stopUserTyping, toast],
  );

  const selectEquipment = useCallback(
    (equipmentId: string) => {
      if (!equipmentId || equipmentId === selectedEquipmentIdRef.current) {
        return;
      }
      void loadEquipment(equipmentId);
    },
    [loadEquipment],
  );

  const loadList = useCallback(async (reloadEquipment = false) => {
    const listRunId = listRunIdRef.current + 1;
    listRunIdRef.current = listRunId;
    setLoadingList(true);
    try {
      const response = await maService.getChatbotEquipmentList();
      if (listRunId !== listRunIdRef.current) {
        return;
      }
      const next = response.items ?? [];
      setItems(next);
      setLoadingList(false);
      const currentId = selectedEquipmentIdRef.current;
      const keepSelection = Boolean(currentId && next.some((item) => item.equipmentId === currentId));
      const nextId = keepSelection ? currentId : next[0]?.equipmentId ?? null;
      if (!nextId) {
        runIdRef.current += 1;
        selectedEquipmentIdRef.current = null;
        setSelectedEquipmentId(null);
        setNodes([]);
        setPath([]);
        setMessages([]);
        setStreaming(false);
        setTyping(false);
        return;
      }
      if (reloadEquipment || nextId !== selectedEquipmentIdRef.current) {
        await loadEquipment(nextId);
      }
    } catch (error) {
      if (listRunId !== listRunIdRef.current) {
        return;
      }
      toast.error(getApiErrorMessage(error, 'Failed to load equipment.'), 'Error');
    } finally {
      if (listRunId === listRunIdRef.current) {
        setLoadingList(false);
      }
    }
  }, [loadEquipment, toast]);

  useEffect(() => {
    void loadList();
    return () => {
      listRunIdRef.current += 1;
      runIdRef.current += 1;
    };
  }, [loadList]);

  const reloadList = useCallback(() => {
    void loadList(true);
  }, [loadList]);

  useHeaderReload(reloadList);

  const addUserMessage = useCallback((text: string) => {
    setMessages((current) => [...current, { id: newId(), role: 'user', text }]);
  }, []);

  const pickNode = useCallback(
    async (nodeId: string, spokenName?: string) => {
      if (streaming) {
        return;
      }
      const tree = nodesRef.current;
      const node = findNode(tree, nodeId);
      if (!node) {
        return;
      }

      const runId = runIdRef.current + 1;
      runIdRef.current = runId;
      addUserMessage(spokenName?.trim() || node.name);
      setPath((current) => [...current, node]);
      await presentNode(runId, node, tree);
    },
    [addUserMessage, presentNode, streaming],
  );

  const goBack = useCallback(async () => {
    if (streaming) {
      return;
    }
    const currentPath = pathRef.current;
    if (currentPath.length <= 1) {
      addUserMessage('Back');
      const runId = runIdRef.current + 1;
      runIdRef.current = runId;
      await typeAndReveal(runId, "You're already at the first step. Choose an option below, or type a name.", currentChildren.map(toChoice));
      return;
    }

    const nextPath = currentPath.slice(0, -1);
    const parent = nextPath[nextPath.length - 1];
    const runId = runIdRef.current + 1;
    runIdRef.current = runId;
    addUserMessage('Back');
    setPath(nextPath);
    await presentNode(runId, parent, nodesRef.current);
  }, [addUserMessage, currentChildren, presentNode, streaming, typeAndReveal]);

  const clearChat = useCallback(async () => {
    const root = pathRef.current[0] ?? nodesRef.current.find((node) => node.nodeType === 'Equipment' && !node.parentId);
    if (!root) {
      return;
    }
    const runId = runIdRef.current + 1;
    runIdRef.current = runId;
    stopUserTyping();
    setDraft('');
    setPath([root]);
    setMessages([]);
    await presentNode(runId, root, nodesRef.current);
  }, [presentNode, stopUserTyping]);

  const sendDraft = useCallback(async () => {
    const value = draft.trim();
    if (!value || streaming) {
      return;
    }

    const command = normalizeCommand(value);
    stopUserTyping();
    setDraft('');
    if (command === 'back') {
      await goBack();
      return;
    }
    if (command === 'clear') {
      await clearChat();
      return;
    }

    const matched = matchChild(currentChildren, value);
    if (matched === 'ambiguous') {
      const runId = runIdRef.current + 1;
      runIdRef.current = runId;
      addUserMessage(value);
      await typeAndReveal(
        runId,
        'A few options match that. Please pick one of the names below, or type it exactly.',
        currentChildren.map(toChoice),
      );
      return;
    }
    if (!matched) {
      const runId = runIdRef.current + 1;
      runIdRef.current = runId;
      addUserMessage(value);
      await typeAndReveal(
        runId,
        `I could not find "${value}". Choose one of the options below, or type Back / Clear.`,
        currentChildren.map(toChoice),
      );
      return;
    }

    await pickNode(matched.id, value);
  }, [addUserMessage, clearChat, currentChildren, draft, goBack, pickNode, stopUserTyping, streaming, typeAndReveal]);

  return {
    items: filteredItems,
    equipmentChoices,
    totalEquipment: items.length,
    selectedEquipment,
    selectedEquipmentId,
    path,
    currentNode,
    messages,
    draft,
    setDraft,
    search,
    setSearch,
    loadingList,
    loadingTree,
    streaming,
    typing,
    userTyping,
    composerRef,
    threadRef,
    selectEquipment,
    pickNode,
    goBack,
    clearChat,
    sendDraft,
    canGoBack: path.length > 1,
  };
}
