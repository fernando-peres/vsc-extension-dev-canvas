import { useState } from 'react';
import {
  getBezierPath,
  getStraightPath,
  getSmoothStepPath,
  EdgeLabelRenderer,
  BaseEdge,
  type EdgeProps,
} from '@xyflow/react';
import type { CanvasEdge, RelationshipType } from '../../types/index';
import { useCanvasStore } from '../store/canvasStore';

const REL_LABELS: Record<RelationshipType, string> = {
  inheritance:  'extends',
  realization:  'implements',
  composition:  '◆ has',
  aggregation:  '◇ has',
  dependency:   'uses',
  association:  '→',
  'maps-to':    '↔ maps',
  uses:         'uses',
  emits:        'emits',
  handles:      'handles',
};

const ALL_REL_TYPES: RelationshipType[] = [
  'dependency', 'association', 'inheritance', 'realization',
  'composition', 'aggregation', 'maps-to', 'uses', 'emits', 'handles',
];

const PATH_STYLES = [
  { style: 'bezier',     icon: '⌒', title: 'Bezier curve' },
  { style: 'straight',   icon: '╱', title: 'Straight line' },
  { style: 'smoothstep', icon: '⌐', title: 'Step (corners)' },
] as const;

interface EdgeStyle {
  strokeDasharray?: string;
  strokeWidth: number;
  markerEnd?: string;
  markerStart?: string;
  opacity?: number;
}

const EDGE_COLOR = 'var(--vscode-editor-foreground, #aaa)';
const EDGE_COLOR_SELECTED = 'var(--vscode-focusBorder, #007fd4)';

function edgeStyle(rel: RelationshipType): EdgeStyle {
  switch (rel) {
    case 'inheritance': return { strokeWidth: 2,   markerEnd: 'url(#uml-open-tri)' };
    case 'realization': return { strokeWidth: 1.5, strokeDasharray: '6 3', markerEnd: 'url(#uml-open-tri)' };
    case 'composition': return { strokeWidth: 1.5, markerStart: 'url(#uml-diamond-filled)', markerEnd: 'url(#uml-arrow-open)' };
    case 'aggregation': return { strokeWidth: 1.5, markerStart: 'url(#uml-diamond-open)',   markerEnd: 'url(#uml-arrow-open)' };
    case 'association': return { strokeWidth: 1.5, markerEnd: 'url(#uml-arrow-open)' };
    case 'dependency':  return { strokeWidth: 1,   strokeDasharray: '6 3', markerEnd: 'url(#uml-arrow-open)', opacity: 0.75 };
    case 'maps-to':     return { strokeWidth: 1.5, strokeDasharray: '4 3', markerEnd: 'url(#uml-arrow-open)' };
    case 'uses':        return { strokeWidth: 1,   strokeDasharray: '4 3', markerEnd: 'url(#uml-arrow-open)', opacity: 0.75 };
    case 'emits':       return { strokeWidth: 1,   strokeDasharray: '4 3', markerEnd: 'url(#uml-arrow-open)', opacity: 0.75 };
    case 'handles':     return { strokeWidth: 1,   strokeDasharray: '4 3', markerEnd: 'url(#uml-arrow-open)', opacity: 0.75 };
    default:            return { strokeWidth: 1,   strokeDasharray: '4 3', markerEnd: 'url(#uml-arrow-open)', opacity: 0.75 };
  }
}

export function UmlEdge({
  id,
  sourceX, sourceY, targetX, targetY,
  sourcePosition, targetPosition,
  data,
  selected,
}: EdgeProps<CanvasEdge>) {
  const updateEdgeData = useCanvasStore(s => s.updateEdgeData);
  const [editing, setEditing] = useState<'type' | 'label' | false>(false);

  const relType: RelationshipType = (data?.relationshipType as RelationshipType) ?? 'dependency';
  const style = edgeStyle(relType);
  const pathStyle = data?.pathStyle ?? 'bezier';
  const customLabel = (data?.label as string) ?? '';

  const pathArgs = { sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition };
  const [edgePath, labelX, labelY] =
    pathStyle === 'straight'
      ? getStraightPath({ sourceX, sourceY, targetX, targetY })
      : pathStyle === 'smoothstep'
      ? getSmoothStepPath(pathArgs)
      : getBezierPath(pathArgs);

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        interactionWidth={10}
        style={{
          stroke: selected ? EDGE_COLOR_SELECTED : EDGE_COLOR,
          strokeWidth: style.strokeWidth,
          strokeDasharray: style.strokeDasharray,
          opacity: style.opacity,
        }}
        markerStart={style.markerStart}
        markerEnd={style.markerEnd}
      />
      <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            pointerEvents: 'all',
            zIndex: 10,
          }}
          className="nodrag nopan"
        >
          {/* Relationship type */}
          {editing === 'type' ? (
            <select
              className="uml-edge-select"
              value={relType}
              autoFocus
              onChange={e => {
                updateEdgeData(id, { relationshipType: e.target.value as RelationshipType });
                setEditing(false);
              }}
              onBlur={() => setEditing(false)}
            >
              {ALL_REL_TYPES.map(t => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          ) : (
            <span
              className={`uml-edge-label${selected ? ' uml-edge-label--selected' : ''}`}
              onClick={() => setEditing('type')}
              title="Click to change relationship type"
            >
              {REL_LABELS[relType] ?? relType}
            </span>
          )}

          {/* Path style buttons — shown only when selected and not editing type */}
          {selected && editing !== 'type' && (
            <div className="uml-edge-path-styles">
              {PATH_STYLES.map(opt => (
                <button
                  key={opt.style}
                  className={`uml-edge-path-btn${pathStyle === opt.style ? ' uml-edge-path-btn--active' : ''}`}
                  title={opt.title}
                  onClick={() => updateEdgeData(id, { pathStyle: opt.style })}
                >{opt.icon}</button>
              ))}
            </div>
          )}

          {/* Custom text label */}
          {editing === 'label' ? (
            <input
              className="uml-edge-label-input"
              defaultValue={customLabel}
              autoFocus
              onBlur={e => { updateEdgeData(id, { label: e.target.value }); setEditing(false); }}
              onKeyDown={e => {
                if (e.key === 'Enter') { updateEdgeData(id, { label: (e.target as HTMLInputElement).value }); setEditing(false); }
                if (e.key === 'Escape') setEditing(false);
              }}
            />
          ) : (
            (customLabel || selected) && (
              <div
                className={`uml-edge-text-label${!customLabel ? ' uml-edge-text-label--empty' : ''}`}
                onClick={() => setEditing('label')}
              >
                {customLabel || '+ label'}
              </div>
            )
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}
