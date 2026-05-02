import { create } from 'zustand';
import {
  applyNodeChanges,
  applyEdgeChanges,
  reconnectEdge,
  type NodeChange,
  type EdgeChange,
  type Connection,
  addEdge,
} from '@xyflow/react';
import type {
  DddArtifact, DddField, DddMethod, DddRole,
  CanvasState, CanvasNode, CanvasEdge, CanvasNodeData, CanvasEdgeData,
} from '../../types/index';

declare global {
  interface Window { __CANVAS_NAME__: string; }
}

interface CanvasStore {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  artifacts: Map<string, DddArtifact>;
  canvasName: string;
  isDirty: boolean;
  clipboard: { nodes: CanvasNode[]; edges: CanvasEdge[] } | null;

  loadCanvas: (canvas: CanvasState, artifacts: DddArtifact[]) => void;
  setArtifacts: (artifacts: DddArtifact[]) => void;
  updateArtifact: (artifact: DddArtifact) => void;
  addNodeFromArtifact: (artifact: DddArtifact, position?: { x: number; y: number }) => void;
  addManualNode: (className: string, role: DddRole, language: 'typescript' | 'javascript' | 'python', fields: DddField[], methods: DddMethod[], position?: { x: number; y: number }, dtoKind?: 'request' | 'response' | 'event' | 'generic') => void;
  updateNodeData: (nodeId: string, patch: Partial<CanvasNodeData>) => void;
  updateEdgeData: (edgeId: string, patch: Partial<CanvasEdgeData>) => void;
  onNodesChange: (changes: NodeChange<CanvasNode>[]) => void;
  onEdgesChange: (changes: EdgeChange<CanvasEdge>[]) => void;
  onConnect: (connection: Connection) => void;
  onReconnect: (oldEdge: CanvasEdge, newConnection: Connection) => void;
  getSnapshot: () => CanvasState;
  markClean: () => void;
  copySelectedNodes: () => void;
  pasteNodes: () => void;
  deleteSelected: () => void;
}

let nodeCounter = 0;
function nextId(prefix: string) {
  return `${prefix}-${++nodeCounter}`;
}

export const useCanvasStore = create<CanvasStore>((set, get) => ({
  nodes: [],
  edges: [],
  artifacts: new Map(),
  canvasName: window.__CANVAS_NAME__ ?? 'default',
  isDirty: false,
  clipboard: null,

  loadCanvas: (canvas, artifacts) => {
    const artifactMap = new Map(artifacts.map(a => [a.id, a]));
    set({
      nodes: canvas.nodes as CanvasNode[],
      edges: canvas.edges as CanvasEdge[],
      artifacts: artifactMap,
      canvasName: canvas.name,
      isDirty: false,
    });
  },

  setArtifacts: (artifacts) => {
    const artifactMap = new Map(artifacts.map(a => [a.id, a]));
    set({ artifacts: artifactMap });
  },

  updateArtifact: (artifact) => {
    const map = new Map(get().artifacts);
    map.set(artifact.id, artifact);
    const nodes = get().nodes.map(n => {
      if (n.data.artifactId === artifact.id) {
        return {
          ...n,
          data: {
            ...n.data,
            fields: artifact.fields,
            methods: artifact.methods,
            isAbstract: artifact.isAbstract,
            isInterface: artifact.isInterface,
            isEnum: artifact.isEnum,
            genericParams: artifact.genericParams,
            implementsInterfaces: artifact.implementsInterfaces,
            enumValues: artifact.enumValues,
          },
        };
      }
      return n;
    });
    set({ artifacts: map, nodes });
  },

  addManualNode: (className, role, language, fields, methods, position, dtoKind) => {
    const node: CanvasNode = {
      id: nextId(className),
      type: 'dddNode',
      position: position ?? { x: 100 + get().nodes.length * 50, y: 100 + get().nodes.length * 30 },
      data: {
        artifactId: `manual-${className}-${Date.now()}`,
        label: className,
        role,
        language,
        fields,
        methods,
        isAbstract: false,
        isInterface: false,
        isEnum: false,
        genericParams: [],
        implementsInterfaces: [],
        enumValues: [],
        dtoKind,
      },
    };
    set(state => ({ nodes: [...state.nodes, node], isDirty: true }));
  },

  addNodeFromArtifact: (artifact, position) => {
    const existingNode = get().nodes.find(n => n.data.artifactId === artifact.id);
    if (existingNode) { return; }
    const node: CanvasNode = {
      id: nextId(artifact.className),
      type: 'dddNode',
      position: position ?? { x: 100 + get().nodes.length * 50, y: 100 + get().nodes.length * 30 },
      data: {
        artifactId: artifact.id,
        label: artifact.className,
        role: artifact.role,
        language: artifact.language,
        fields: artifact.fields,
        methods: artifact.methods,
        isAbstract: artifact.isAbstract,
        isInterface: artifact.isInterface,
        isEnum: artifact.isEnum,
        genericParams: artifact.genericParams,
        implementsInterfaces: artifact.implementsInterfaces,
        enumValues: artifact.enumValues,
      },
    };
    set(state => ({ nodes: [...state.nodes, node], isDirty: true }));
  },

  updateNodeData: (nodeId, patch) => {
    set(state => ({
      nodes: state.nodes.map(n =>
        n.id === nodeId ? { ...n, data: { ...n.data, ...patch } } : n
      ),
      isDirty: true,
    }));
  },

  updateEdgeData: (edgeId, patch) => {
    set(state => ({
      edges: state.edges.map(e =>
        e.id === edgeId ? { ...e, data: { ...(e.data ?? {}), ...patch } } : e
      ),
      isDirty: true,
    }));
  },

  onNodesChange: (changes) => {
    set(state => ({
      nodes: applyNodeChanges(changes, state.nodes) as CanvasNode[],
      isDirty: true,
    }));
  },

  onEdgesChange: (changes) => {
    set(state => ({
      edges: applyEdgeChanges(changes, state.edges),
      isDirty: true,
    }));
  },

  onConnect: (connection) => {
    const newEdge: CanvasEdge = {
      ...connection,
      id: nextId('edge'),
      type: 'umlEdge',
      data: { relationshipType: 'dependency' },
    };
    set(state => ({
      edges: addEdge(newEdge, state.edges) as CanvasEdge[],
      isDirty: true,
    }));
  },

  onReconnect: (oldEdge, newConnection) => {
    set(state => ({
      edges: reconnectEdge(oldEdge, newConnection, state.edges) as CanvasEdge[],
      isDirty: true,
    }));
  },

  copySelectedNodes: () => {
    const { nodes, edges } = get();
    const selected = nodes.filter(n => n.selected);
    if (selected.length === 0) return;
    const selectedIds = new Set(selected.map(n => n.id));
    const selectedEdges = edges.filter(e => selectedIds.has(e.source) && selectedIds.has(e.target));
    set({ clipboard: { nodes: selected, edges: selectedEdges } });
  },

  pasteNodes: () => {
    const { clipboard } = get();
    if (!clipboard || clipboard.nodes.length === 0) return;
    const idMap = new Map<string, string>();
    const newNodes: CanvasNode[] = clipboard.nodes.map(n => {
      const newId = nextId(n.data.label);
      idMap.set(n.id, newId);
      return {
        ...n,
        id: newId,
        position: { x: n.position.x + 20, y: n.position.y + 20 },
        selected: true,
        data: { ...n.data, artifactId: `manual-${n.data.label}-${Date.now()}-${newId}` },
      };
    });
    const newEdges: CanvasEdge[] = clipboard.edges.map(e => ({
      ...e,
      id: nextId('edge'),
      source: idMap.get(e.source) ?? e.source,
      target: idMap.get(e.target) ?? e.target,
      selected: false,
    }));
    set(state => ({
      nodes: [...state.nodes.map(n => ({ ...n, selected: false })), ...newNodes],
      edges: [...state.edges, ...newEdges],
      isDirty: true,
    }));
  },

  deleteSelected: () => {
    const { nodes, edges } = get();
    const removedNodeIds = new Set(nodes.filter(n => n.selected).map(n => n.id));
    const removedEdgeIds = new Set(edges.filter(e => e.selected).map(e => e.id));
    set({
      nodes: nodes.filter(n => !n.selected),
      edges: edges.filter(e =>
        !removedEdgeIds.has(e.id) &&
        !removedNodeIds.has(e.source) &&
        !removedNodeIds.has(e.target)
      ),
      isDirty: true,
    });
  },

  getSnapshot: (): CanvasState => {
    const { nodes, edges, canvasName } = get();
    return {
      version: 2,
      name: canvasName,
      nodes,
      edges,
      viewport: { x: 0, y: 0, zoom: 1 },
      updatedAt: new Date().toISOString(),
    };
  },

  markClean: () => set({ isDirty: false }),
}));
