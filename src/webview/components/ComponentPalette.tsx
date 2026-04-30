import React from 'react';
import type { DddRole, RelationshipType } from '../../types/index';

interface PaletteNode {
  role: DddRole;
  label: string;
  badgeClass: string;
}

interface PaletteEdge {
  type: RelationshipType;
  label: string;
  symbol: string;
}

const PALETTE_NODES: PaletteNode[] = [
  { role: 'Class',              label: 'Class',           badgeClass: 'badge-class' },
  { role: 'Entity',             label: 'Entity',          badgeClass: 'badge-entity' },
  { role: 'AggregateRoot',      label: 'Aggregate Root',  badgeClass: 'badge-aggregateroot' },
  { role: 'ValueObject',        label: 'Value Object',    badgeClass: 'badge-valueobject' },
  { role: 'DomainService',      label: 'Domain Service',  badgeClass: 'badge-domainservice' },
  { role: 'ApplicationService', label: 'App Service',     badgeClass: 'badge-domainservice' },
  { role: 'Repository',         label: 'Repository',      badgeClass: 'badge-repository' },
  { role: 'Factory',            label: 'Factory',         badgeClass: 'badge-factory' },
  { role: 'DomainEvent',        label: 'Domain Event',    badgeClass: 'badge-domainevent' },
  { role: 'Command',            label: 'Command',         badgeClass: 'badge-command' },
  { role: 'Query',              label: 'Query',           badgeClass: 'badge-command' },
  { role: 'Dto',                label: 'DTO',             badgeClass: 'badge-dto' },
  { role: 'Interface',          label: 'Interface',       badgeClass: 'badge-interface' },
  { role: 'Enum',               label: 'Enum',            badgeClass: 'badge-enum' },
];

const PALETTE_EDGES: PaletteEdge[] = [
  { type: 'inheritance',  label: 'Inheritance',  symbol: '▷—' },
  { type: 'realization',  label: 'Realization',  symbol: '▷╌' },
  { type: 'composition',  label: 'Composition',  symbol: '◆—' },
  { type: 'aggregation',  label: 'Aggregation',  symbol: '◇—' },
  { type: 'dependency',   label: 'Dependency',   symbol: '→╌' },
  { type: 'association',  label: 'Association',  symbol: '→—' },
  { type: 'emits',        label: 'Emits',        symbol: '⇢' },
  { type: 'handles',      label: 'Handles',      symbol: '⇠' },
  { type: 'uses',         label: 'Uses',         symbol: '- -' },
  { type: 'maps-to',      label: 'Maps-to',      symbol: '⇔' },
];

interface Props {
  activeEdgeType: RelationshipType;
  onEdgeTypeChange: (type: RelationshipType) => void;
}

export function ComponentPalette({ activeEdgeType, onEdgeTypeChange }: Props) {
  const handleDragStart = (e: React.DragEvent, role: DddRole) => {
    e.dataTransfer.setData('application/dddnode', role);
    e.dataTransfer.effectAllowed = 'copy';
  };

  return (
    <div className="palette">
      <div className="palette__section-label">Components</div>
      {PALETTE_NODES.map(item => (
        <div
          key={item.role}
          className="palette__item"
          draggable
          onDragStart={e => handleDragStart(e, item.role)}
          title={`Drag to add ${item.label}`}
        >
          <span className={`palette__badge ddd-node__badge ${item.badgeClass}`}>{item.label}</span>
        </div>
      ))}

      <div className="palette__divider" />
      <div className="palette__section-label">Associations</div>
      {PALETTE_EDGES.map(item => (
        <div
          key={item.type}
          className={`palette__item palette__item--edge${activeEdgeType === item.type ? ' palette__item--active' : ''}`}
          onClick={() => onEdgeTypeChange(item.type)}
          title={`Set default connection to ${item.label}`}
        >
          <span className="palette__edge-symbol">{item.symbol}</span>
          <span className="palette__edge-label">{item.label}</span>
        </div>
      ))}
    </div>
  );
}
