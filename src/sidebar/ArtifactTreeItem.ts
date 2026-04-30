import * as vscode from 'vscode';
import type { DddArtifact, DddRole } from '../types/index';

const ROLE_ICONS: Record<DddRole, string> = {
  AggregateRoot: 'symbol-namespace',
  Aggregate: 'symbol-namespace',
  Entity: 'symbol-class',
  ValueObject: 'symbol-value',
  Repository: 'database',
  DomainService: 'symbol-interface',
  ApplicationService: 'symbol-interface',
  DomainEvent: 'symbol-event',
  Factory: 'symbol-constructor',
  Command: 'symbol-method',
  Query: 'symbol-method',
  Dto: 'symbol-struct',
  Unknown: 'question',
};

export class ArtifactTreeItem extends vscode.TreeItem {
  readonly artifact: DddArtifact;

  constructor(artifact: DddArtifact) {
    super(artifact.className, vscode.TreeItemCollapsibleState.None);
    this.artifact = artifact;
    this.contextValue = 'dddArtifact';
    this.description = artifact.role;
    this.tooltip = artifact.filePath;
    this.iconPath = new vscode.ThemeIcon(ROLE_ICONS[artifact.role] ?? 'question');
    this.command = {
      command: 'vscode.open',
      title: 'Open File',
      arguments: [vscode.Uri.file(artifact.filePath)],
    };
  }
}

export class FileGroupItem extends vscode.TreeItem {
  readonly filePath: string;

  constructor(filePath: string, relPath: string, childCount: number) {
    super(relPath, vscode.TreeItemCollapsibleState.Expanded);
    this.filePath = filePath;
    this.contextValue = 'dddFileGroup';
    this.description = `${childCount} artifact${childCount !== 1 ? 's' : ''}`;
    this.iconPath = new vscode.ThemeIcon('file-code');
  }
}
