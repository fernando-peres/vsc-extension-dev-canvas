import * as vscode from 'vscode';
import type { CanvasState, DddArtifact } from '../types/index';

const EVENT_KEYWORDS = ['created', 'updated', 'deleted', 'placed', 'cancelled', 'confirmed', 'rejected', 'shipped', 'paid'];

function inferInvariants(artifact: DddArtifact): string[] {
  const invariants: string[] = [];
  const methodNames = artifact.methods.map(m => m.name.toLowerCase());

  const lifecycle = methodNames.filter(n => EVENT_KEYWORDS.some(kw => n.includes(kw)));
  if (lifecycle.length > 0) {
    invariants.push(`Manages lifecycle via: ${lifecycle.join(', ')}`);
  }

  const validators = methodNames.filter(n => n.startsWith('validate') || n.startsWith('check') || n.startsWith('ensure') || n.startsWith('assert'));
  if (validators.length > 0) {
    invariants.push(`Enforces validation via: ${validators.join(', ')}`);
  }

  return invariants;
}

export function toCtxMd(canvas: CanvasState, artifactMap: Map<string, DddArtifact>): string {
  const now = new Date().toISOString();
  const nodeArtifacts = canvas.nodes
    .map(n => artifactMap.get(n.data.artifactId))
    .filter((a): a is DddArtifact => a !== undefined);

  const lines: string[] = [
    '---',
    `canvas: ${canvas.name}`,
    `generated: ${now}`,
    `artifacts: ${nodeArtifacts.length}`,
    '---',
    '',
    `# Design-Thoughts Context: ${canvas.name}`,
    '',
    '## Bounded Context Summary',
    '',
  ];

  const byRole = new Map<string, string[]>();
  for (const a of nodeArtifacts) {
    const group = byRole.get(a.role) ?? [];
    group.push(a.className);
    byRole.set(a.role, group);
  }
  for (const [role, names] of byRole.entries()) {
    lines.push(`- **${role}**: ${names.join(', ')}`);
  }
  lines.push('');
  lines.push('## Artifacts');
  lines.push('');

  for (const artifact of nodeArtifacts) {
    const relPath = vscode.workspace.asRelativePath(artifact.filePath);
    lines.push(`### [${artifact.role}] ${artifact.className}`);
    lines.push('');
    lines.push(`- **Location:** \`${relPath}\``);

    if (artifact.baseClasses.length > 0) {
      lines.push(`- **Base classes:** ${artifact.baseClasses.join(', ')}`);
    }
    if (artifact.decorators.length > 0) {
      lines.push(`- **Decorators:** ${artifact.decorators.join(', ')}`);
    }

    const invariants = inferInvariants(artifact);
    if (invariants.length > 0) {
      lines.push('- **Invariants:**');
      for (const inv of invariants) {
        lines.push(`  - ${inv}`);
      }
    }

    if (artifact.fields.length > 0) {
      const fieldStr = artifact.fields
        .map(f => `${f.name}: ${f.type}${f.optional ? '?' : ''}`)
        .join(', ');
      lines.push(`- **Fields:** ${fieldStr}`);
    }

    if (artifact.methods.length > 0) {
      const publicMethods = artifact.methods.filter(m => m.visibility === 'public');
      if (publicMethods.length > 0) {
        const methodStr = publicMethods.map(m => `${m.name}()`).join(', ');
        lines.push(`- **Public API:** ${methodStr}`);
      }
    }

    const outgoing = canvas.edges
      .filter(e => canvas.nodes.find(n => n.id === e.source)?.data.artifactId === artifact.id)
      .map(e => {
        const targetNode = canvas.nodes.find(n => n.id === e.target);
        const target = targetNode ? artifactMap.get(targetNode.data.artifactId) : undefined;
        return target ? `${e.label ?? 'relates to'} ${target.className} (${target.role})` : null;
      })
      .filter((r): r is string => r !== null);

    if (outgoing.length > 0) {
      lines.push('- **Relationships:**');
      for (const rel of outgoing) {
        lines.push(`  - ${rel}`);
      }
    }

    lines.push('');
  }

  if (canvas.edges.length > 0) {
    lines.push('## Relationship Graph');
    lines.push('');
    lines.push('```');
    for (const edge of canvas.edges) {
      const fromNode = canvas.nodes.find(n => n.id === edge.source);
      const toNode = canvas.nodes.find(n => n.id === edge.target);
      const from = fromNode ? artifactMap.get(fromNode.data.artifactId) : undefined;
      const to = toNode ? artifactMap.get(toNode.data.artifactId) : undefined;
      if (from && to) {
        lines.push(`${from.className} --[${edge.label ?? 'relates to'}]--> ${to.className}`);
      }
    }
    lines.push('```');
    lines.push('');
  }

  return lines.join('\n');
}
