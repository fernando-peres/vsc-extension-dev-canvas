import * as vscode from 'vscode';
import { ConfigManager } from './config/ConfigManager';
import { ParserRegistry } from './parser/index';
import { ComponentExplorerProvider } from './sidebar/ComponentExplorerProvider';
import { ArtifactTreeItem } from './sidebar/ArtifactTreeItem';
import { CanvasManager } from './canvas/CanvasManager';

function requireWorkspace(): boolean {
  if (!vscode.workspace.workspaceFolders?.length) {
    vscode.window.showWarningMessage('Design-Thoughts: Open a folder first (File → Open Folder).');
    return false;
  }
  return true;
}

export function activate(context: vscode.ExtensionContext): void {
  // Lazy-initialised singletons — created on first command use so the
  // extension loads even when no workspace folder is open.
  let canvasManager: CanvasManager | undefined;
  let parserRegistry: ParserRegistry | undefined;
  let explorerProvider: ComponentExplorerProvider | undefined;

  function getServices(): { canvasManager: CanvasManager; parserRegistry: ParserRegistry } | undefined {
    if (!requireWorkspace()) { return undefined; }

    if (!parserRegistry) {
      if (vscode.workspace.workspaceFolders!.length > 1) {
        vscode.window.showWarningMessage('Design-Thoughts: Multi-root workspaces use the first folder only.');
      }
      const configManager = ConfigManager.getInstance(context);
      configManager.ensureSpecDir();

      parserRegistry = new ParserRegistry(configManager, context);

      explorerProvider = new ComponentExplorerProvider(parserRegistry);
      context.subscriptions.push(
        vscode.window.registerTreeDataProvider('devCanvas.componentExplorer', explorerProvider)
      );

      canvasManager = new CanvasManager(parserRegistry, context, configManager);

      // File watcher
      const workspaceRoot = vscode.workspace.workspaceFolders![0].uri;
      const watcher = vscode.workspace.createFileSystemWatcher(
        new vscode.RelativePattern(workspaceRoot, '**/*.{ts,tsx,js,jsx,py}')
      );
      watcher.onDidChange(async uri => {
        parserRegistry!.invalidate(uri.fsPath);
        await parserRegistry!.parseFile(uri.fsPath);
      });
      watcher.onDidCreate(async uri => { await parserRegistry!.parseFile(uri.fsPath); });
      watcher.onDidDelete(uri => { parserRegistry!.removeArtifacts(uri.fsPath); });
      context.subscriptions.push(watcher);

      // Initial scan (non-blocking)
      parserRegistry.parseWorkspace();
    }

    return { canvasManager: canvasManager!, parserRegistry: parserRegistry! };
  }

  // Custom editor provider — intercepts opening *.canvas.json files
  context.subscriptions.push(
    vscode.window.registerCustomEditorProvider(
      'devCanvas.canvasEditor',
      {
        resolveCustomTextEditor(document, webviewPanel, _token) {
          return getServices()?.canvasManager.resolveCustomEditor(document, webviewPanel);
        },
      },
      { webviewOptions: { retainContextWhenHidden: true } }
    )
  );

  // Register all commands immediately so they appear in the palette
  context.subscriptions.push(
    vscode.commands.registerCommand('dev-canvas.openCanvas', () => {
      getServices()?.canvasManager.promptAndOpen();
    }),
    vscode.commands.registerCommand('dev-canvas.newCanvas', () => {
      getServices()?.canvasManager.promptAndCreate();
    }),
    vscode.commands.registerCommand('dev-canvas.refreshArtifacts', async () => {
      const svc = getServices();
      if (!svc) { return; }
      await svc.parserRegistry.parseWorkspace();
      explorerProvider?.refresh();
    }),
    vscode.commands.registerCommand('dev-canvas.addToCanvas', (item: ArtifactTreeItem) => {
      getServices()?.canvasManager.addArtifactToActive(item.artifact);
    }),
    vscode.commands.registerCommand('dev-canvas.exportMermaid', () => {
      getServices()?.canvasManager.exportActive('mermaid');
    }),
    vscode.commands.registerCommand('dev-canvas.exportMarkdown', () => {
      getServices()?.canvasManager.exportActive('markdown');
    }),
    vscode.commands.registerCommand('dev-canvas.exportCtx', () => {
      getServices()?.canvasManager.exportActive('ctx');
    }),
    vscode.commands.registerCommand('dev-canvas.viewAsCanvas', async () => {
      const uri = vscode.window.activeTextEditor?.document.uri;
      if (uri) {
        await vscode.commands.executeCommand('vscode.openWith', uri, 'devCanvas.canvasEditor');
      }
    }),
    vscode.commands.registerCommand('dev-canvas.viewAsText', async () => {
      await vscode.commands.executeCommand('workbench.action.reopenTextEditor');
    }),
  );
}

export function deactivate(): void {
  ConfigManager.reset();
}
