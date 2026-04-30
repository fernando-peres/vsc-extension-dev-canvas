---
name: reactflow
description: >
  ReactFlow (@xyflow/react) best practices for this VSCode canvas extension project.
  Use this skill whenever touching edges, nodes, handles, markers, arrowheads, connection lines,
  custom edge components, UML-style arrows, SVG defs, or any ReactFlow API — even for seemingly
  simple changes like color, style, or arrowhead shape. Also trigger for layout, drag-and-drop,
  save/restore, fit-view, and any ReactFlow component prop questions.
---

# ReactFlow Skill

This project uses `@xyflow/react` (formerly `react-flow-renderer`) for a VSCode webview canvas showing UML/DDD class diagrams.

## Project-Specific File Map

| Concern | File |
|---------|------|
| Custom edge component | `src/webview/components/UmlEdge.tsx` |
| SVG marker definitions + ReactFlow setup | `src/webview/App.tsx` (`UmlMarkerDefs` function, lines ~43–77) |
| Edge/node type definitions | `src/types/index.ts` |
| Canvas state (nodes, edges, onConnect) | `src/webview/store/canvasStore.ts` |
| Node component (handles, layout) | `src/webview/components/DddNode.tsx` |
| Edge/node CSS | `media/canvas.css` |

---

## Edge Component Pattern

All edges use the `UmlEdge` custom component. The canonical structure:

```tsx
import { getBezierPath, EdgeLabelRenderer, BaseEdge, type EdgeProps } from '@xyflow/react';

export function UmlEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, selected }: EdgeProps<CanvasEdge>) {
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX, sourceY, sourcePosition,
    targetX, targetY, targetPosition,
  });

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        style={{ stroke: 'var(--vscode-editor-foreground, #aaa)', strokeWidth: 1.5 }}
        markerEnd="url(#uml-open-tri)"
      />
      <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            pointerEvents: 'all',
          }}
          className="nodrag nopan"
        >
          label here
        </div>
      </EdgeLabelRenderer>
    </>
  );
}
```

Register once in `App.tsx`:
```tsx
const edgeTypes: EdgeTypes = { umlEdge: UmlEdge as EdgeTypes['umlEdge'] };
<ReactFlow edgeTypes={edgeTypes} defaultEdgeOptions={{ type: 'umlEdge' }} />
```

### Path utilities

| Utility | When to use |
|---------|-------------|
| `getBezierPath` | Default smooth curves — used by UmlEdge |
| `getStraightPath` | Direct lines |
| `getSmoothStepPath` | Right-angle connectors with rounded corners |
| `getSimpleBezierPath` | Simpler bezier (less curvature) |

All return `[path, labelX, labelY, offsetX, offsetY]`.

---

## SVG Markers (Custom Arrowheads)

ReactFlow's built-in `MarkerType.Arrow` and `MarkerType.ArrowClosed` are limited. For UML-specific markers (open triangle, diamonds) use a hidden `<svg><defs>` placed **outside** the ReactFlow component, defined in `UmlMarkerDefs()` in `App.tsx`.

### Critical gotchas

1. **`fill="none"` on closed shapes** — the edge line bleeds through the hollow interior, looking like a messy chevron. Always use `fill={bg}` (background color CSS variable) to make the marker opaque and hide the line behind it.

2. **`refX` alignment** — `refX` must equal the x-coordinate of the marker tip (the point that lands on the path endpoint). For a right-pointing triangle with tip at x=16: `refX="16"`.

3. **`orient="auto-start-reverse"`** — required for `markerStart` markers so they point *away* from the node (reversed relative to edge direction). Regular `orient="auto"` is correct for `markerEnd`.

4. **`markerUnits`** — defaults to `strokeWidth`-relative, meaning the marker scales with stroke width. Add `markerUnits="userSpaceOnUse"` for fixed absolute pixel sizes.

5. **CSS variables in SVG** — `stroke={fg}` where `fg = 'var(--vscode-editor-foreground, #aaa)'` works correctly as an SVG attribute value. This is how the markers auto-adapt to VS Code themes.

### Current marker definitions (App.tsx)

```tsx
function UmlMarkerDefs() {
  const fg = 'var(--vscode-editor-foreground, #aaa)';
  const bg = 'var(--vscode-editor-background, #1e1e1e)';
  return (
    <svg width="0" height="0" style={{ position: 'absolute', overflow: 'hidden' }} aria-hidden="true">
      <defs>
        {/* Inheritance / realization: open hollow triangle. bg fill hides line behind marker. */}
        <marker id="uml-open-tri" markerWidth="16" markerHeight="12" refX="16" refY="6" orient="auto">
          <path d="M0,0 L16,6 L0,12 Z" fill={bg} stroke={fg} strokeWidth="1.5" />
        </marker>
        {/* Dependency / association: open chevron arrowhead */}
        <marker id="uml-arrow-open" markerWidth="10" markerHeight="8" refX="10" refY="4" orient="auto">
          <path d="M0,0 L10,4 L0,8" fill="none" stroke={fg} strokeWidth="1.5" />
        </marker>
        {/* Composition source: filled diamond. auto-start-reverse for markerStart. */}
        <marker id="uml-diamond-filled" markerWidth="14" markerHeight="9" refX="0" refY="4.5" orient="auto-start-reverse">
          <polygon points="0,4.5 6,0 14,4.5 6,9" fill={fg} />
        </marker>
        {/* Aggregation source: open diamond */}
        <marker id="uml-diamond-open" markerWidth="14" markerHeight="9" refX="0" refY="4.5" orient="auto-start-reverse">
          <polygon points="0,4.5 6,0 14,4.5 6,9" fill="none" stroke={fg} strokeWidth="1.5" />
        </marker>
      </defs>
    </svg>
  );
}
```

Reference in edge styles: `markerEnd="url(#uml-open-tri)"`, `markerStart="url(#uml-diamond-filled)"`.

### Built-in MarkerType vs custom SVG

```tsx
// Built-in (simple cases only):
markerEnd={{ type: MarkerType.ArrowClosed, color: '#fff', width: 20, height: 20 }}
markerEnd={{ type: MarkerType.Arrow }}  // open chevron

// Custom SVG marker (UML, diamonds, precise control):
markerEnd="url(#uml-open-tri)"
```

Use `MarkerType` for simple generic arrows. Use custom SVG `<marker>` defs for anything UML-specific.

---

## Edge Colors — Unified Approach

All edges use a **single foreground color** via CSS variable so the diagram looks unified in any VS Code theme:

```tsx
const EDGE_COLOR = 'var(--vscode-editor-foreground, #aaa)';
// In BaseEdge style:
style={{ stroke: EDGE_COLOR, strokeWidth: style.strokeWidth, ... }}
```

Types are distinguished by **line style** (`strokeDasharray`) and **markers**, not color:
- Inheritance: solid, `strokeWidth: 2`, `markerEnd: url(#uml-open-tri)`
- Realization: dashed `6 3`, `markerEnd: url(#uml-open-tri)`
- Composition: solid, `markerStart: url(#uml-diamond-filled)` + `markerEnd: url(#uml-arrow-open)`
- Dependency: dashed `6 3`, `opacity: 0.75`, `markerEnd: url(#uml-arrow-open)`

---

## Connection Line (In-Progress Preview)

The preview line shown while dragging a new connection is controlled via `connectionLineStyle`:

```tsx
<ReactFlow
  connectionLineStyle={{ stroke: 'var(--vscode-editor-foreground, #aaa)', strokeWidth: 1.5 }}
/>
```

For a fully custom animated preview, use `connectionLineComponent`:
```tsx
<ReactFlow connectionLineComponent={MyConnectionLine} />
// MyConnectionLine receives { fromX, fromY, toX, toY, connectionLineStyle }
```

---

## Handle Layout (DddNode)

Each node has 8 handles — 2 per side (source + target pair). This allows UML directionality while keeping `ConnectionMode.Loose`:

```tsx
<Handle type="source" position={Position.Top}    id="top"      />
<Handle type="target" position={Position.Top}    id="top-t"    />
<Handle type="source" position={Position.Bottom} id="bottom"   />
<Handle type="target" position={Position.Bottom} id="bottom-t" />
<Handle type="source" position={Position.Left}   id="left"     />
<Handle type="target" position={Position.Left}   id="left-t"   />
<Handle type="source" position={Position.Right}  id="right"    />
<Handle type="target" position={Position.Right}  id="right-t"  />
```

`ConnectionMode.Loose` allows source-to-source and target-to-target connections — needed so UML arrows work regardless of which handle the user drags from.

---

## ReactFlow Examples Reference

Full list at https://reactflow.dev/examples. Most relevant to this project:

| Example | URL | Why relevant |
|---------|-----|--------------|
| Edge Markers | `/examples/edges/markers` | Custom SVG markers, MarkerType |
| Custom Edges | `/examples/edges/custom-edges` | BaseEdge, button on edge, bi-directional |
| Edge Label Renderer | `/examples/edges/edge-label-renderer` | Label positioning as HTML div |
| Floating Edges | `/examples/edges/floating-edges` | Dynamic closest-handle connection |
| Animating Edges | `/examples/edges/animating-edges` | Beyond built-in `animated` prop |
| Connection Line | `/examples/edges/custom-connectionline` | Custom preview while dragging |
| Edge Types | `/examples/edges/edge-types` | Bezier, step, smooth-step, straight |
| Dark Mode | `/examples/styling/dark-mode` | `colorMode` prop, CSS variable theming |
| Save and Restore | `/examples/interaction/save-and-restore` | Persisting canvas state |
| Drag and Drop | `/examples/interaction/drag-and-drop` | Node drop from palette (used in this project) |
| Dagre Tree | `/examples/layout/dagre` | Auto-layout for class diagrams |

---

## ReactFlow Component — Key Props Used Here

```tsx
<ReactFlow
  nodes={nodes}
  edges={edges}
  nodeTypes={nodeTypes}        // { dddNode: DddNode }
  edgeTypes={edgeTypes}        // { umlEdge: UmlEdge }
  defaultEdgeOptions={{ type: 'umlEdge' }}
  onNodesChange={onNodesChange}
  onEdgesChange={onEdgesChange}
  onConnect={handleConnect}
  connectionMode={ConnectionMode.Loose}
  connectionLineStyle={{ stroke: 'var(--vscode-editor-foreground, #aaa)', strokeWidth: 1.5 }}
  selectionOnDrag={true}
  panOnDrag={[1, 2]}           // middle mouse / right mouse pans
  deleteKeyCode={['Delete', 'Backspace']}
  fitView
>
  <Background />
  <Controls />
  <MiniMap />
</ReactFlow>
```
