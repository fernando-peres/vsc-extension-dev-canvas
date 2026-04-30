import * as esbuild from 'esbuild';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');

const isWatch = process.argv.includes('--watch');
const isProduction = process.argv.includes('--production');

const extensionConfig = {
  entryPoints: [path.join(root, 'src/extension.ts')],
  bundle: true,
  outfile: path.join(root, 'out/extension.js'),
  external: ['vscode'],
  format: 'cjs',
  platform: 'node',
  sourcemap: !isProduction,
  minify: isProduction,
};

const webviewConfig = {
  entryPoints: [path.join(root, 'src/webview/index.tsx')],
  bundle: true,
  outfile: path.join(root, 'out/webview/index.js'),
  format: 'iife',
  platform: 'browser',
  sourcemap: !isProduction,
  minify: isProduction,
  jsx: 'automatic',
  define: {
    'process.env.NODE_ENV': isProduction ? '"production"' : '"development"',
  },
};

function copyPythonScript() {
  const src = path.join(root, 'src/parser/scripts/ast_parse.py');
  const dest = path.join(root, 'out/scripts/ast_parse.py');
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

if (isWatch) {
  const [extCtx, webCtx] = await Promise.all([
    esbuild.context(extensionConfig),
    esbuild.context(webviewConfig),
  ]);
  copyPythonScript();
  await Promise.all([extCtx.watch(), webCtx.watch()]);
  console.log('[watch] build started');
} else {
  await Promise.all([
    esbuild.build(extensionConfig),
    esbuild.build(webviewConfig),
  ]);
  copyPythonScript();
  console.log('Build complete');
}
