import * as vscode from 'vscode';
import * as path from 'path';
import type { CanvasState, DddArtifact } from '../types/index';

export function generateHtml(
  webview: vscode.Webview,
  extensionUri: vscode.Uri,
  canvasName: string,
  initialCanvas: CanvasState,
  artifacts: DddArtifact[]
): string {
  const nonce = generateNonce();

  const scriptUri = webview.asWebviewUri(
    vscode.Uri.joinPath(extensionUri, 'out', 'webview', 'index.js')
  );
  const cssUri = webview.asWebviewUri(
    vscode.Uri.joinPath(extensionUri, 'media', 'canvas.css')
  );
  const xyflowCssUri = webview.asWebviewUri(
    vscode.Uri.joinPath(extensionUri, 'out', 'webview', 'index.css')
  );

  const csp = [
    `default-src 'none'`,
    `script-src 'nonce-${nonce}'`,
    `style-src ${webview.cspSource} 'unsafe-inline'`,
    `img-src ${webview.cspSource} data: blob:`,
    `font-src ${webview.cspSource}`,
  ].join('; ');

  const initialState = JSON.stringify({ canvas: initialCanvas, artifacts });

  return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="${csp}">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Design-Thoughts: ${escapeHtml(canvasName)}</title>
  <link rel="stylesheet" href="${xyflowCssUri}">
  <link rel="stylesheet" href="${cssUri}">
</head>
<body>
  <div id="root"></div>
  <script nonce="${nonce}">
    window.__CANVAS_NAME__ = ${JSON.stringify(canvasName)};
    window.__INITIAL_STATE__ = ${initialState};
  </script>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
}

function generateNonce(): string {
  let nonce = '';
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  for (let i = 0; i < 32; i++) {
    nonce += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return nonce;
}

function escapeHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Extend window type for webview globals
declare global {
  interface Window {
    __CANVAS_NAME__: string;
    __INITIAL_STATE__: { canvas: CanvasState; artifacts: DddArtifact[] };
  }
}

export {};
