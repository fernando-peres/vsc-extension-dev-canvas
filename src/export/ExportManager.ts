import * as vscode from 'vscode';
import * as path from 'path';
import type { CanvasState } from '../types/index';
import { ConfigManager } from '../config/ConfigManager';
import { ParserRegistry } from '../parser/index';
import { toMermaid } from './MermaidExporter';
import { toMarkdown } from './MarkdownExporter';
import { toCtxMd } from './CtxExporter';

export class ExportManager {
  constructor(
    private readonly configManager: ConfigManager,
    private readonly registry: ParserRegistry
  ) {}

  async export(canvas: CanvasState, format: 'mermaid' | 'markdown' | 'ctx'): Promise<void> {
    const exportsDir = this.configManager.getExportsDir(canvas.name);
    if (!exportsDir) {
      vscode.window.showErrorMessage('Design-Thoughts: No workspace folder open.');
      return;
    }

    await vscode.workspace.fs.createDirectory(vscode.Uri.file(exportsDir));

    const artifacts = this.registry.getAllArtifacts();
    const artifactMap = new Map(artifacts.map(a => [a.id, a]));

    let content: string;
    let filename: string;

    switch (format) {
      case 'mermaid':
        content = '```mermaid\n' + toMermaid(canvas, artifactMap) + '\n```\n';
        filename = `${canvas.name}.mermaid.md`;
        break;
      case 'markdown':
        content = toMarkdown(canvas, artifactMap);
        filename = `${canvas.name}.spec.md`;
        break;
      case 'ctx':
        content = toCtxMd(canvas, artifactMap);
        filename = `${canvas.name}.ctx.md`;
        break;
    }

    const outputUri = vscode.Uri.file(path.join(exportsDir, filename));
    await vscode.workspace.fs.writeFile(outputUri, Buffer.from(content, 'utf-8'));

    if (format === 'mermaid') {
      // Open the rendered class diagram in VS Code's built-in Markdown preview
      await vscode.commands.executeCommand('markdown.showPreviewToSide', outputUri);
    } else {
      const action = await vscode.window.showInformationMessage(
        `Design-Thoughts: Exported ${filename}`,
        'Open File'
      );
      if (action === 'Open File') {
        const doc = await vscode.workspace.openTextDocument(outputUri);
        await vscode.window.showTextDocument(doc);
      }
    }
  }
}
