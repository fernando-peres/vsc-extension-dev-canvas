import * as vscode from 'vscode';
import * as path from 'path';
import type { DddConfig } from '../types/index';

const DEFAULT_CONFIG: Required<DddConfig> = {
  language: ['typescript', 'javascript', 'python'],
  include: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx', '**/*.py'],
  exclude: [
    '**/node_modules/**',
    '**/__pycache__/**',
    '**/dist/**',
    '**/out/**',
    '**/.venv/**',
    '**/.git/**',
  ],
  pythonPath: '',
  roles: [],
};

export class ConfigManager {
  private static instance: ConfigManager | undefined;
  private cached: DddConfig | undefined;
  private watcher: vscode.FileSystemWatcher | undefined;

  private constructor(private readonly context: vscode.ExtensionContext) {}

  static getInstance(context: vscode.ExtensionContext): ConfigManager {
    if (!ConfigManager.instance) {
      ConfigManager.instance = new ConfigManager(context);
    }
    return ConfigManager.instance;
  }

  static reset(): void {
    ConfigManager.instance = undefined;
  }

  getWorkspaceRoot(): string | undefined {
    return vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  }

  getSpecDir(): string | undefined {
    const root = this.getWorkspaceRoot();
    return root ? path.join(root, '__spec') : undefined;
  }

  getCanvasDir(): string | undefined {
    const spec = this.getSpecDir();
    return spec ? path.join(spec, 'canvases') : undefined;
  }

  getExportsDir(canvasName: string): string | undefined {
    const spec = this.getSpecDir();
    return spec ? path.join(spec, 'exports', canvasName) : undefined;
  }

  async getConfig(): Promise<Required<DddConfig>> {
    if (this.cached) {
      return { ...DEFAULT_CONFIG, ...this.cached };
    }
    const specDir = this.getSpecDir();
    if (!specDir) {
      return DEFAULT_CONFIG;
    }
    const configUri = vscode.Uri.file(path.join(specDir, 'ddd.config.json'));
    try {
      const raw = await vscode.workspace.fs.readFile(configUri);
      this.cached = JSON.parse(Buffer.from(raw).toString('utf-8')) as DddConfig;
      this.startWatcher(configUri);
      return { ...DEFAULT_CONFIG, ...this.cached };
    } catch {
      this.startWatcher(configUri);
      return DEFAULT_CONFIG;
    }
  }

  async ensureSpecDir(): Promise<void> {
    const specDir = this.getSpecDir();
    if (!specDir) { return; }
    await vscode.workspace.fs.createDirectory(vscode.Uri.file(specDir));
    const configUri = vscode.Uri.file(path.join(specDir, 'ddd.config.json'));
    try {
      await vscode.workspace.fs.stat(configUri);
    } catch {
      const content = JSON.stringify(DEFAULT_CONFIG, null, 2);
      await vscode.workspace.fs.writeFile(configUri, Buffer.from(content, 'utf-8'));
    }
  }

  private startWatcher(configUri: vscode.Uri): void {
    if (this.watcher) { return; }
    this.watcher = vscode.workspace.createFileSystemWatcher(
      new vscode.RelativePattern(path.dirname(configUri.fsPath), 'ddd.config.json')
    );
    const invalidate = () => { this.cached = undefined; };
    this.watcher.onDidChange(invalidate);
    this.watcher.onDidCreate(invalidate);
    this.watcher.onDidDelete(invalidate);
    this.context.subscriptions.push(this.watcher);
  }
}
