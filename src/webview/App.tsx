import { useCallback, useEffect, useState } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  MiniMap,
  useReactFlow,
  ConnectionMode,
  type NodeChange,
  type EdgeChange,
  type Connection,
  type NodeTypes,
  type EdgeTypes,
} from '@xyflow/react';
import { DddNode } from './components/DddNode';
import { UmlEdge } from './components/UmlEdge';
import { CreateClassDialog } from './components/CreateClassDialog';
import { ComponentPalette } from './components/ComponentPalette';
import { CodeView } from './components/CodeView';
import { useCanvasStore } from './store/canvasStore';
import { useCanvasMessages } from './hooks/useCanvasMessages';
import { useVsCodeApi } from './hooks/useVsCodeApi';
import type { DddRole, DddField, DddMethod, RelationshipType, CanvasNode, CanvasEdge } from '../types/index';

const nodeTypes: NodeTypes = { dddNode: DddNode as NodeTypes['dddNode'] };
const edgeTypes: EdgeTypes = { umlEdge: UmlEdge as EdgeTypes['umlEdge'] };

const DDD_TYPES = [
  // primitives
  'string', 'number', 'boolean', 'Date', 'any', 'void', 'unknown', 'never', 'null', 'undefined', 'object',
  // arrays
  'string[]', 'number[]', 'boolean[]', 'Date[]',
  // domain
  'UUID', 'ID', 'Money', 'Email', 'PhoneNumber', 'Address', 'Url', 'Uri', 'Username',
  // generics
  'Record<string, any>', 'Map<string, string>', 'Set<string>',
  'Promise<void>', 'Promise<string>',
];

/** SVG marker definitions for UML edge styles. Placed in a hidden SVG so they
 *  are available document-wide and referenced by url(#id) in edge paths. */
function UmlMarkerDefs() {
  const fg = 'var(--vscode-editor-foreground, #aaa)';
  const bg = 'var(--vscode-editor-background, #1e1e1e)';
  return (
    <svg
      width="0"
      height="0"
      style={{ position: 'absolute', overflow: 'hidden' }}
      aria-hidden="true"
    >
      <defs>
        {/* Open triangle — inheritance / realization. bg fill hides the line behind the marker. */}
        <marker id="uml-open-tri" markerWidth="16" markerHeight="12" refX="16" refY="6" orient="auto">
          <path d="M0,0 L16,6 L0,12 Z" fill={bg} stroke={fg} strokeWidth="1.5" />
        </marker>
        {/* Open arrowhead — dependency / uses / emits / handles / maps-to */}
        <marker id="uml-arrow-open" markerWidth="10" markerHeight="8" refX="10" refY="4" orient="auto">
          <path d="M0,0 L10,4 L0,8" fill="none" stroke={fg} strokeWidth="1.5" />
        </marker>
        {/* Closed arrowhead — kept as fallback */}
        <marker id="uml-arrow-closed" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto">
          <polygon points="0,0 10,3.5 0,7" fill={fg} />
        </marker>
        {/* Filled diamond — composition source end */}
        <marker id="uml-diamond-filled" markerWidth="14" markerHeight="9" refX="0" refY="4.5" orient="auto-start-reverse">
          <polygon points="0,4.5 6,0 14,4.5 6,9" fill={fg} />
        </marker>
        {/* Open diamond — aggregation source end */}
        <marker id="uml-diamond-open" markerWidth="14" markerHeight="9" refX="0" refY="4.5" orient="auto-start-reverse">
          <polygon points="0,4.5 6,0 14,4.5 6,9" fill="none" stroke={fg} strokeWidth="1.5" />
        </marker>
      </defs>
    </svg>
  );
}

interface CanvasContentProps {
  showCreateClass: boolean;
  setShowCreateClass: (v: boolean) => void;
  handleAddClass: (className: string, role: DddRole, language: 'typescript' | 'javascript' | 'python', fields: DddField[], methods: DddMethod[]) => void;
  defaultEdgeType: RelationshipType;
  onEdgeTypeChange: (t: RelationshipType) => void;
}

function CanvasContent({ showCreateClass, setShowCreateClass, handleAddClass, defaultEdgeType, onEdgeTypeChange }: CanvasContentProps) {
  const { screenToFlowPosition } = useReactFlow();
  const {
    nodes,
    edges,
    onNodesChange,
    onEdgesChange,
    addManualNode,
  } = useCanvasStore();

  const copySelectedNodes = useCanvasStore(s => s.copySelectedNodes);
  const pasteNodes = useCanvasStore(s => s.pasteNodes);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return;
      const modifier = navigator.platform.includes('Mac') ? e.metaKey : e.ctrlKey;
      if (!modifier) return;
      if (e.key === 'c') { e.preventDefault(); copySelectedNodes(); }
      else if (e.key === 'v') { e.preventDefault(); pasteNodes(); }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [copySelectedNodes, pasteNodes]);

  const onConnect = useCanvasStore(s => s.onConnect);
  const updateEdgeData = useCanvasStore(s => s.updateEdgeData);
  const onReconnect = useCanvasStore(s => s.onReconnect);

  const handleConnect = useCallback((connection: Connection) => {
    onConnect(connection);
    // After adding, find the new edge and set its relationship type to the active default.
    // The store assigns the id synchronously so we can rely on it being the last edge.
    // We update via a short timeout so the edge is in state before we patch it.
    setTimeout(() => {
      const { edges: currentEdges } = useCanvasStore.getState();
      const lastEdge = currentEdges[currentEdges.length - 1];
      if (lastEdge && defaultEdgeType !== 'dependency') {
        updateEdgeData(lastEdge.id, { relationshipType: defaultEdgeType });
      }
    }, 0);
  }, [onConnect, updateEdgeData, defaultEdgeType]);

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  }, []);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const role = e.dataTransfer.getData('application/dddnode') as DddRole;
    if (!role) return;

    const position = screenToFlowPosition({ x: e.clientX, y: e.clientY });
    addManualNode(role, role, 'typescript', [], [], position);
  }, [screenToFlowPosition, addManualNode]);

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'row', overflow: 'hidden' }}>
      <ComponentPalette activeEdgeType={defaultEdgeType} onEdgeTypeChange={onEdgeTypeChange} />
      <div style={{ flex: 1 }}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          defaultEdgeOptions={{ type: 'umlEdge' }}
          onNodesChange={(changes: NodeChange<CanvasNode>[]) => onNodesChange(changes)}
          onEdgesChange={(changes: EdgeChange<CanvasEdge>[]) => onEdgesChange(changes)}
          onConnect={handleConnect}
          onReconnect={onReconnect}
          edgesReconnectable={true}
          onDrop={onDrop}
          onDragOver={onDragOver}
          connectionMode={ConnectionMode.Loose}
          connectionLineStyle={{ stroke: 'var(--vscode-editor-foreground, #aaa)', strokeWidth: 1.5 }}
          selectionOnDrag={true}
          panOnDrag={[1, 2]}
          multiSelectionKeyCode={['Meta', 'Control']}
          fitView
          deleteKeyCode={['Delete', 'Backspace']}
        >
          <Background />
          <Controls />
          <MiniMap />
        </ReactFlow>
      </div>

      <datalist id="ddd-types">
        {DDD_TYPES.map(t => <option key={t} value={t} />)}
      </datalist>

      {showCreateClass && (
        <CreateClassDialog
          onClose={() => setShowCreateClass(false)}
          onAdd={handleAddClass}
        />
      )}
    </div>
  );
}

const EDGE_OPTIONS: { type: RelationshipType; label: string; symbol: string }[] = [
  { type: 'dependency',  label: 'Dependency',  symbol: '╌→' },
  { type: 'association', label: 'Association',  symbol: '──→' },
  { type: 'inheritance', label: 'Inheritance',  symbol: '──▷' },
  { type: 'realization', label: 'Realization',  symbol: '╌▷' },
  { type: 'composition', label: 'Composition',  symbol: '◆──' },
  { type: 'aggregation', label: 'Aggregation',  symbol: '◇──' },
  { type: 'maps-to',     label: 'Maps-to',      symbol: '╌⇔' },
  { type: 'uses',        label: 'Uses',         symbol: '╌╌' },
  { type: 'emits',       label: 'Emits',        symbol: '⇢' },
  { type: 'handles',     label: 'Handles',      symbol: '⇠' },
];

export function App() {
  const vscode = useVsCodeApi();
  const { canvasName, addManualNode } = useCanvasStore();
  const deleteSelected = useCanvasStore(s => s.deleteSelected);

  const [showCreateClass, setShowCreateClass] = useState(false);
  const [viewMode, setViewMode] = useState<'canvas' | 'code'>('canvas');
  const [defaultEdgeType, setDefaultEdgeType] = useState<RelationshipType>('dependency');

  useCanvasMessages();

  const handleExport = useCallback((format: 'mermaid' | 'markdown' | 'ctx') => {
    vscode.postMessage({ type: 'EXPORT', format });
  }, [vscode]);

  const handleAddClass = useCallback((
    className: string,
    role: DddRole,
    language: 'typescript' | 'javascript' | 'python',
    fields: DddField[],
    methods: DddMethod[]
  ) => {
    addManualNode(className, role, language, fields, methods);
    setShowCreateClass(false);
  }, [addManualNode]);

  const activeEdgeOption = EDGE_OPTIONS.find(o => o.type === defaultEdgeType)!;

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}>
      <UmlMarkerDefs />

      <div className="canvas-toolbar">
        <span className="canvas-toolbar__title">DDD: {canvasName}</span>
        <div className="canvas-toolbar__toggle">
          <button
            className={`canvas-toggle-btn${viewMode === 'canvas' ? ' canvas-toggle-btn--active' : ''}`}
            onClick={() => setViewMode('canvas')}
          >Canvas</button>
          <button
            className={`canvas-toggle-btn${viewMode === 'code' ? ' canvas-toggle-btn--active' : ''}`}
            onClick={() => setViewMode('code')}
          >Code</button>
        </div>
        <div className="canvas-toolbar__actions">
          <button className="canvas-btn canvas-btn--primary" onClick={() => setShowCreateClass(true)}>+ Class</button>

          {/* Edge type selector */}
          <div className="canvas-toolbar__edge-select" title="Default edge type for new connections">
            <span className="canvas-toolbar__edge-symbol">{activeEdgeOption.symbol}</span>
            <select
              className="canvas-toolbar__edge-dropdown"
              value={defaultEdgeType}
              onChange={e => setDefaultEdgeType(e.target.value as RelationshipType)}
            >
              {EDGE_OPTIONS.map(o => (
                <option key={o.type} value={o.type}>{o.symbol} {o.label}</option>
              ))}
            </select>
          </div>

          <button className="canvas-btn canvas-btn--danger" onClick={deleteSelected} title="Delete selected nodes and edges">⌫ Delete</button>

          <button className="canvas-btn" onClick={() => handleExport('mermaid')}>Mermaid</button>
          <button className="canvas-btn" onClick={() => handleExport('markdown')}>Markdown</button>
          <button className="canvas-btn" onClick={() => handleExport('ctx')}>.ctx.md</button>
        </div>
      </div>

      {viewMode === 'canvas' ? (
        <ReactFlowProvider>
          <CanvasContent
            showCreateClass={showCreateClass}
            setShowCreateClass={setShowCreateClass}
            handleAddClass={handleAddClass}
            defaultEdgeType={defaultEdgeType}
            onEdgeTypeChange={setDefaultEdgeType}
          />
        </ReactFlowProvider>
      ) : (
        <CodeView />
      )}
    </div>
  );
}
