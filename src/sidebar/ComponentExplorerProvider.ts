import * as vscode from 'vscode';
import type { DddArtifact } from '../types/index';
import { ParserRegistry } from '../parser/index';
import { ArtifactTreeItem, FileGroupItem } from './ArtifactTreeItem';

type TreeNode = FileGroupItem | ArtifactTreeItem;

export class ComponentExplorerProvider implements vscode.TreeDataProvider<TreeNode> {
  private readonly _onDidChangeTreeData = new vscode.EventEmitter<TreeNode | undefined | void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  private artifacts: DddArtifact[] = [];

  constructor(registry: ParserRegistry) {
    registry.onArtifactsChanged(all => {
      this.artifacts = all;
      this._onDidChangeTreeData.fire();
    });
  }

  refresh(): void {
    this._onDidChangeTreeData.fire();
  }

  getTreeItem(element: TreeNode): vscode.TreeItem {
    return element;
  }

  getChildren(element?: TreeNode): TreeNode[] {
    if (!element) {
      return this.buildFileGroups();
    }
    if (element instanceof FileGroupItem) {
      return this.artifacts
        .filter(a => a.filePath === element.filePath)
        .map(a => new ArtifactTreeItem(a));
    }
    return [];
  }

  private buildFileGroups(): FileGroupItem[] {
    const byFile = new Map<string, DddArtifact[]>();
    for (const artifact of this.artifacts) {
      const group = byFile.get(artifact.filePath) ?? [];
      group.push(artifact);
      byFile.set(artifact.filePath, group);
    }

    return [...byFile.entries()].map(([filePath, arts]) => {
      const relPath = vscode.workspace.asRelativePath(filePath);
      return new FileGroupItem(filePath, relPath, arts.length);
    });
  }
}
