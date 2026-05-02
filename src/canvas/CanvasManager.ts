import * as vscode from 'vscode';
import * as path from 'path';
import type { CanvasState, DddArtifact, WebToExtMsg } from '../types/index';
import { CanvasPersistence } from './CanvasPersistence';
import { generateHtml } from './WebviewHtml';
import { ParserRegistry } from '../parser/index';
import { ExportManager } from '../export/ExportManager';
import { ConfigManager } from '../config/ConfigManager';

export class CanvasManager {
  private readonly panels = new Map<string, vscode.WebviewPanel>();
  private readonly saveTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly persistence: CanvasPersistence;
  private readonly exportManager: ExportManager;

  constructor(
    private readonly registry: ParserRegistry,
    private readonly context: vscode.ExtensionContext,
    configManager: ConfigManager
  ) {
    this.persistence = new CanvasPersistence(configManager);
    this.exportManager = new ExportManager(configManager, registry);

    registry.onArtifactsChanged(all => {
      this.broadcastArtifacts(all);
    });
  }

  async promptAndOpen(): Promise<void> {
    const existing = await this.persistence.list();
    const items = existing.length > 0
      ? existing.map(n => ({ label: n, description: 'existing canvas' }))
      : [{ label: 'default', description: 'create new' }];

    const pick = await vscode.window.showQuickPick(items, { placeHolder: 'Select a canvas to open' });
    if (pick) { await this.openCanvas(pick.label); }
  }

  async promptAndCreate(): Promise<void> {
    const name = await vscode.window.showInputBox({
      prompt: 'Canvas name (used as filename)',
      placeHolder: 'e.g. order-context',
      validateInput: v => /^[a-zA-Z0-9_-]+$/.test(v) ? undefined : 'Use only letters, numbers, hyphens and underscores',
    });
    if (name) { await this.openCanvas(name); }
  }

  async openCanvas(canvasName: string): Promise<void> {
    const existing = this.panels.get(canvasName);
    if (existing) {
      existing.reveal();
      return;
    }
    const panel = vscode.window.createWebviewPanel(
      'devCanvas',
      `DT: ${canvasName}`,
      vscode.ViewColumn.One,
      {
        enableScripts: true,
        localResourceRoots: [
          vscode.Uri.joinPath(this.context.extensionUri, 'out'),
          vscode.Uri.joinPath(this.context.extensionUri, 'media'),
        ],
        retainContextWhenHidden: true,
      }
    );
    await this.setupPanel(panel, canvasName);
  }

  async resolveCustomEditor(document: vscode.TextDocument, webviewPanel: vscode.WebviewPanel): Promise<void> {
    const canvasName = path.basename(document.uri.fsPath).replace(/\.canvas\.json$/, '');

    const existing = this.panels.get(canvasName);
    if (existing) {
      existing.reveal();
      // Dispose the duplicate panel VS Code provided — user already has one open
      webviewPanel.dispose();
      return;
    }

    webviewPanel.webview.options = {
      enableScripts: true,
      localResourceRoots: [
        vscode.Uri.joinPath(this.context.extensionUri, 'out'),
        vscode.Uri.joinPath(this.context.extensionUri, 'media'),
      ],
    };

    await this.setupPanel(webviewPanel, canvasName);
  }

  private async setupPanel(panel: vscode.WebviewPanel, canvasName: string): Promise<void> {
    const canvas = await this.persistence.load(canvasName);
    const artifacts = this.registry.getAllArtifacts();

    panel.webview.html = generateHtml(panel.webview, this.context.extensionUri, canvasName, canvas, artifacts);

    panel.webview.onDidReceiveMessage(
      (msg: WebToExtMsg) => this.handleMessage(canvasName, msg),
      undefined,
      this.context.subscriptions
    );

    panel.onDidDispose(() => {
      this.panels.delete(canvasName);
      const timer = this.saveTimers.get(canvasName);
      if (timer) { clearTimeout(timer); this.saveTimers.delete(canvasName); }
    });

    this.panels.set(canvasName, panel);
  }

  addArtifactToActive(artifact: DddArtifact): void {
    const panel = [...this.panels.values()][0];
    if (!panel) {
      vscode.window.showWarningMessage('Design-Thoughts: Open a canvas first.');
      return;
    }
    panel.webview.postMessage({ type: 'ADD_NODE', artifact });
  }

  async exportActive(format: 'mermaid' | 'markdown' | 'ctx'): Promise<void> {
    const entries = [...this.panels.entries()];
    if (entries.length === 0) {
      vscode.window.showWarningMessage('Design-Thoughts: No canvas is open.');
      return;
    }
    const [canvasName] = entries[0];
    const canvas = await this.persistence.load(canvasName);
    await this.exportManager.export(canvas, format);
  }

  private broadcastArtifacts(artifacts: DddArtifact[]): void {
    for (const panel of this.panels.values()) {
      panel.webview.postMessage({ type: 'ALL_ARTIFACTS', artifacts });
    }
  }

  private handleMessage(canvasName: string, msg: WebToExtMsg): void {
    switch (msg.type) {
      case 'READY': {
        const panel = this.panels.get(canvasName);
        if (!panel) { return; }
        this.persistence.load(canvasName).then(canvas => {
          panel.webview.postMessage({
            type: 'LOAD_CANVAS',
            canvas,
            artifacts: this.registry.getAllArtifacts(),
          });
        });
        break;
      }
      case 'CANVAS_CHANGED': {
        const existing = this.saveTimers.get(canvasName);
        if (existing) { clearTimeout(existing); }
        const timer = setTimeout(() => {
          this.persistence.save(msg.canvas).catch(e => {
            vscode.window.showErrorMessage(`Design-Thoughts: Failed to save canvas: ${e}`);
          });
          this.saveTimers.delete(canvasName);
        }, 500);
        this.saveTimers.set(canvasName, timer);
        break;
      }
      case 'OPEN_FILE': {
        vscode.workspace.openTextDocument(msg.filePath).then(doc => {
          vscode.window.showTextDocument(doc);
        });
        break;
      }
      case 'EXPORT': {
        this.persistence.load(canvasName).then(canvas => {
          this.exportManager.export(canvas, msg.format);
        });
        break;
      }
    }
  }
}
