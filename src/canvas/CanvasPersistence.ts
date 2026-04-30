import * as vscode from 'vscode';
import * as path from 'path';
import type { CanvasState } from '../types/index';
import { ConfigManager } from '../config/ConfigManager';

function emptyCanvas(name: string): CanvasState {
  return {
    version: 2,
    name,
    nodes: [],
    edges: [],
    viewport: { x: 0, y: 0, zoom: 1 },
    updatedAt: new Date().toISOString(),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function migrateV1toV2(state: any): CanvasState {
  return {
    ...state,
    version: 2 as const,
    nodes: (state.nodes ?? []).map((n: any) => ({
      ...n,
      data: {
        ...n.data,
        isAbstract: n.data.isAbstract ?? false,
        isInterface: n.data.isInterface ?? false,
        isEnum: n.data.isEnum ?? false,
        genericParams: n.data.genericParams ?? [],
        implementsInterfaces: n.data.implementsInterfaces ?? [],
        enumValues: n.data.enumValues ?? [],
        fields: (n.data.fields ?? []).map((f: any) => ({
          ...f,
          isReadonly: f.isReadonly ?? false,
          isStatic: f.isStatic ?? false,
          decorators: f.decorators ?? [],
          validationRules: f.validationRules ?? [],
        })),
        methods: (n.data.methods ?? []).map((m: any) => ({
          ...m,
          isAbstract: m.isAbstract ?? false,
          isStatic: m.isStatic ?? false,
          isAsync: m.isAsync ?? false,
          isOverride: m.isOverride ?? false,
          genericParams: m.genericParams ?? [],
          decorators: m.decorators ?? [],
        })),
      },
    })),
    edges: (state.edges ?? []).map((e: any) => ({
      ...e,
      data: {
        ...(e.data ?? {}),
        relationshipType: e.data?.relationshipType ?? 'dependency',
      },
    })),
  };
}

export class CanvasPersistence {
  constructor(private readonly configManager: ConfigManager) {}

  private async ensureCanvasDir(): Promise<string | undefined> {
    const dir = this.configManager.getCanvasDir();
    if (!dir) { return undefined; }
    await vscode.workspace.fs.createDirectory(vscode.Uri.file(dir));
    return dir;
  }

  async load(canvasName: string): Promise<CanvasState> {
    const dir = await this.ensureCanvasDir();
    if (!dir) { return emptyCanvas(canvasName); }
    const uri = vscode.Uri.file(path.join(dir, `${canvasName}.canvas.json`));
    try {
      const raw = await vscode.workspace.fs.readFile(uri);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const state = JSON.parse(Buffer.from(raw).toString('utf-8')) as any;
      if (state.version === 1) { return migrateV1toV2(state); }
      if (state.version === 2) { return state as CanvasState; }
      return emptyCanvas(canvasName);
    } catch {
      return emptyCanvas(canvasName);
    }
  }

  async save(state: CanvasState): Promise<void> {
    const dir = await this.ensureCanvasDir();
    if (!dir) { return; }
    const uri = vscode.Uri.file(path.join(dir, `${state.name}.canvas.json`));
    const content = JSON.stringify({ ...state, updatedAt: new Date().toISOString() }, null, 2);
    await vscode.workspace.fs.writeFile(uri, Buffer.from(content, 'utf-8'));
  }

  async list(): Promise<string[]> {
    const dir = this.configManager.getCanvasDir();
    if (!dir) { return []; }
    try {
      const entries = await vscode.workspace.fs.readDirectory(vscode.Uri.file(dir));
      return entries
        .filter(([name, type]) => type === vscode.FileType.File && name.endsWith('.canvas.json'))
        .map(([name]) => name.replace(/\.canvas\.json$/, ''));
    } catch {
      return [];
    }
  }
}
