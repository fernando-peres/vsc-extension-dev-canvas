import * as vscode from 'vscode';
import * as path from 'path';
import type { DddArtifact, DddRelationship, RelationshipType } from '../types/index';
import { ConfigManager } from '../config/ConfigManager';
import { detectRole } from './DddRoleDetector';
import { parseTypeScriptFile, inferLanguage } from './TsParser';
import { PythonParser } from './PythonParser';

function makeId(className: string, filePath: string): string {
  return `${className}@${filePath}`;
}

function shouldExclude(filePath: string, excludePatterns: string[]): boolean {
  const normalized = filePath.replace(/\\/g, '/');
  for (const pattern of excludePatterns) {
    const parts = pattern.replace(/\*\*/g, '').replace(/\*/g, '').replace(/\//g, '');
    if (parts && normalized.includes(parts)) { return true; }
  }
  return false;
}

function buildRelationships(allArtifacts: DddArtifact[]): void {
  const idByName = new Map(allArtifacts.map(a => [a.className, a.id]));

  for (const artifact of allArtifacts) {
    const rels: DddRelationship[] = [];
    const seen = new Set<string>();

    const addRel = (toId: string, type: RelationshipType) => {
      if (!seen.has(toId)) {
        rels.push({ fromId: artifact.id, toId, type });
        seen.add(toId);
      }
    };

    // Inheritance: baseClasses → inheritance
    for (const base of artifact.baseClasses) {
      const key = base.split('<')[0].trim(); // strip generics
      const toId = idByName.get(key);
      if (toId && toId !== artifact.id) { addRel(toId, 'inheritance'); }
    }

    // Realization: implementsInterfaces → realization
    for (const iface of artifact.implementsInterfaces) {
      const key = iface.split('<')[0].trim();
      const toId = idByName.get(key);
      if (toId && toId !== artifact.id) { addRel(toId, 'realization'); }
    }

    // Composition: field types reference other artifacts
    for (const field of artifact.fields) {
      const typeName = field.type.replace(/[<>\[\]?]/g, ' ').split(/\s+/).find(t => idByName.has(t));
      if (typeName && typeName !== artifact.className) {
        const toId = idByName.get(typeName);
        if (toId) { addRel(toId, 'composition'); }
      }
    }

    // Dependency: method return types reference other artifacts
    for (const method of artifact.methods) {
      const retName = method.returnType.replace(/[<>\[\]?]/g, ' ').split(/\s+/).find(t => idByName.has(t));
      if (retName && retName !== artifact.className) {
        const toId = idByName.get(retName);
        if (toId) { addRel(toId, 'dependency'); }
      }
    }

    // Uses: import paths reference other artifacts
    for (const imp of artifact.imports) {
      const matchedName = [...idByName.keys()].find(cn => imp.includes(cn.toLowerCase()));
      if (matchedName && matchedName !== artifact.className) {
        const toId = idByName.get(matchedName);
        if (toId) { addRel(toId, 'uses'); }
      }
    }

    artifact.relationships = rels;
  }
}

export class ParserRegistry {
  private readonly artifactsByFile = new Map<string, DddArtifact[]>();
  private readonly _onArtifactsChanged = new vscode.EventEmitter<DddArtifact[]>();
  readonly onArtifactsChanged = this._onArtifactsChanged.event;

  private pythonParser: PythonParser;
  private outputChannel: vscode.OutputChannel;

  constructor(
    private readonly configManager: ConfigManager,
    private readonly context: vscode.ExtensionContext
  ) {
    this.outputChannel = vscode.window.createOutputChannel('Design-Thoughts');
    context.subscriptions.push(this.outputChannel);
    this.pythonParser = new PythonParser(undefined, context.extensionPath, this.outputChannel);
  }

  getAllArtifacts(): DddArtifact[] {
    return [...this.artifactsByFile.values()].flat();
  }

  async parseFile(filePath: string): Promise<void> {
    const config = await this.configManager.getConfig();
    if (shouldExclude(filePath, config.exclude)) { return; }

    const ext = path.extname(filePath).toLowerCase();
    let partials: Omit<DddArtifact, 'id' | 'role' | 'relationships'>[] = [];

    if (ext === '.py') {
      partials = await this.pythonParser.parse(filePath);
    } else if (['.ts', '.tsx', '.js', '.jsx'].includes(ext)) {
      try {
        partials = parseTypeScriptFile(filePath, inferLanguage(filePath));
      } catch (e) {
        this.outputChannel.appendLine(`[TsParser] error parsing ${filePath}: ${e}`);
      }
    } else {
      return;
    }

    const artifacts: DddArtifact[] = partials.map(p => ({
      ...p,
      id: makeId(p.className, p.filePath),
      role: detectRole({
        className: p.className,
        baseClasses: p.baseClasses,
        decorators: p.decorators,
        filePath: p.filePath,
        isInterface: p.isInterface,
        isEnum: p.isEnum,
      }, config),
      relationships: [],
    }));

    this.artifactsByFile.set(filePath, artifacts);
    this.recomputeRelationships();
    this._onArtifactsChanged.fire(this.getAllArtifacts());
  }

  invalidate(filePath: string): void {
    this.artifactsByFile.delete(filePath);
  }

  removeArtifacts(filePath: string): void {
    this.artifactsByFile.delete(filePath);
    this.recomputeRelationships();
    this._onArtifactsChanged.fire(this.getAllArtifacts());
  }

  async parseWorkspace(): Promise<void> {
    const config = await this.configManager.getConfig();
    const workspaceRoot = this.configManager.getWorkspaceRoot();
    if (!workspaceRoot) {
      vscode.window.showWarningMessage('Design-Thoughts: No workspace folder is open.');
      return;
    }

    this.pythonParser = new PythonParser(config.pythonPath || undefined, this.context.extensionPath, this.outputChannel);

    const includePatterns = config.include.map(p => new vscode.RelativePattern(workspaceRoot, p));
    const fileUris: vscode.Uri[] = [];
    for (const pattern of includePatterns) {
      const found = await vscode.workspace.findFiles(pattern);
      fileUris.push(...found);
    }

    const toProcess = fileUris.filter(uri => !shouldExclude(uri.fsPath, config.exclude));
    this.outputChannel.appendLine(`[ParserRegistry] Scanning ${toProcess.length} files...`);

    await Promise.allSettled(toProcess.map(uri => this.parseFile(uri.fsPath)));
    this.recomputeRelationships();
    this._onArtifactsChanged.fire(this.getAllArtifacts());
    this.outputChannel.appendLine(`[ParserRegistry] Done. Found ${this.getAllArtifacts().length} artifacts.`);
  }

  private recomputeRelationships(): void {
    buildRelationships(this.getAllArtifacts());
  }
}
