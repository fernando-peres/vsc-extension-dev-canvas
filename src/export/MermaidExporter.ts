import type { CanvasState, CanvasNodeData, DddArtifact, DddField, DddMethod, RelationshipType } from '../types/index';

const VIS: Record<string, string> = { public: '+', protected: '#', private: '-' };

const REL_ARROW: Record<RelationshipType, string> = {
  inheritance:  '<|--',
  realization:  '<|..',
  composition:  '*--',
  aggregation:  'o--',
  dependency:   '..>',
  association:  '-->',
  'maps-to':    '..>',
  uses:         '..>',
  emits:        '..>',
  handles:      '..>',
};

function renderClass(data: CanvasNodeData, lines: string[]) {
  const genericSuffix = (data.genericParams?.length)
    ? `~${data.genericParams.join(', ')}~`
    : '';

  lines.push(`    class ${data.label}${genericSuffix} {`);

  if (data.isInterface) {
    lines.push('        <<interface>>');
  } else if (data.isEnum) {
    lines.push('        <<enumeration>>');
    for (const val of (data.enumValues ?? [])) {
      lines.push(`        ${val}`);
    }
  } else {
    if (data.isAbstract) {
      lines.push('        <<abstract>>');
    } else {
      lines.push(`        <<${data.role}>>`);
    }

    for (const field of (data.fields as DddField[])) {
      const opt = field.optional ? '?' : '';
      const ro = field.isReadonly ? '$ ' : '';
      lines.push(`        +${ro}${field.type}${opt} ${field.name}`);
    }

    for (const method of (data.methods as DddMethod[])) {
      const vis = VIS[method.visibility] ?? '+';
      const abs = method.isAbstract ? '*' : '';
      const stat = method.isStatic ? '$' : '';
      const params = method.params.join(', ');
      lines.push(`        ${vis}${abs}${stat}${method.name}(${params}) ${method.returnType}`);
    }
  }

  lines.push('    }');
}

export function toMermaid(canvas: CanvasState, artifactMap: Map<string, DddArtifact>): string {
  const lines: string[] = ['classDiagram'];

  // Render each node using canvas node data (ground truth for manual + edited nodes).
  for (const node of canvas.nodes) {
    renderClass(node.data, lines);
  }

  // Auto-derive inheritance/realization from parsed artifact metadata (baseClasses).
  for (const node of canvas.nodes) {
    const artifact = artifactMap.get(node.data.artifactId);
    if (!artifact) { continue; }

    for (const base of artifact.baseClasses) {
      const baseName = base.split('<')[0].trim();
      if (canvas.nodes.some(n => n.data.label === baseName)) {
        lines.push(`    ${baseName} <|-- ${node.data.label}`);
      }
    }

    for (const iface of (artifact.implementsInterfaces ?? [])) {
      const ifaceName = iface.split('<')[0].trim();
      if (canvas.nodes.some(n => n.data.label === ifaceName)) {
        lines.push(`    ${ifaceName} <|.. ${node.data.label}`);
      }
    }
  }

  // Canvas edges with semantic relationship types.
  for (const edge of canvas.edges) {
    const fromNode = canvas.nodes.find(n => n.id === edge.source);
    const toNode = canvas.nodes.find(n => n.id === edge.target);
    if (!fromNode || !toNode) { continue; }

    const relType: RelationshipType = edge.data?.relationshipType ?? 'dependency';
    // Skip — inheritance/realization already emitted from artifact baseClasses above.
    if (relType === 'inheritance' || relType === 'realization') { continue; }

    const arrow = REL_ARROW[relType] ?? '..>';
    const label = edge.label ? ` : ${edge.label}` : '';
    lines.push(`    ${fromNode.data.label} ${arrow} ${toNode.data.label}${label}`);
  }

  return lines.join('\n');
}
