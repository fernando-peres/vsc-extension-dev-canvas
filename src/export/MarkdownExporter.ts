import * as vscode from 'vscode';
import type { CanvasState, DddArtifact } from '../types/index';

export function toMarkdown(canvas: CanvasState, artifactMap: Map<string, DddArtifact>): string {
  const lines: string[] = [
    `# Canvas: ${canvas.name}`,
    '',
    `_Generated: ${new Date().toISOString()}_`,
    '',
  ];

  for (const node of canvas.nodes) {
    const artifact = artifactMap.get(node.data.artifactId);
    if (!artifact) { continue; }

    const relPath = vscode.workspace.asRelativePath(artifact.filePath);
    lines.push(`## ${artifact.role}: ${artifact.className}`);
    lines.push('');
    lines.push(`**File:** \`${relPath}\``);
    lines.push('');

    if (artifact.baseClasses.length > 0) {
      lines.push(`**Extends:** ${artifact.baseClasses.join(', ')}`);
      lines.push('');
    }

    if (artifact.fields.length > 0) {
      lines.push('### Fields');
      lines.push('');
      lines.push('| Name | Type | Optional |');
      lines.push('|------|------|----------|');
      for (const f of artifact.fields) {
        lines.push(`| ${f.name} | \`${f.type}\` | ${f.optional ? 'yes' : 'no'} |`);
      }
      lines.push('');
    }

    if (artifact.methods.length > 0) {
      lines.push('### Methods');
      lines.push('');
      lines.push('| Visibility | Name | Return Type |');
      lines.push('|------------|------|-------------|');
      for (const m of artifact.methods) {
        const params = m.params.join(', ');
        lines.push(`| ${m.visibility} | \`${m.name}(${params})\` | \`${m.returnType}\` |`);
      }
      lines.push('');
    }
  }

  if (canvas.edges.length > 0) {
    lines.push('## Relationships');
    lines.push('');
    for (const edge of canvas.edges) {
      const fromNode = canvas.nodes.find(n => n.id === edge.source);
      const toNode = canvas.nodes.find(n => n.id === edge.target);
      if (!fromNode || !toNode) { continue; }
      const from = artifactMap.get(fromNode.data.artifactId);
      const to = artifactMap.get(toNode.data.artifactId);
      if (!from || !to) { continue; }
      const label = edge.label ?? 'relates to';
      lines.push(`- **${from.className}** → _${label}_ → **${to.className}**`);
    }
    lines.push('');
  }

  return lines.join('\n');
}
