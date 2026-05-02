import { useState, useCallback } from 'react';

export interface PreviewFile {
  label: string;
  language: 'typescript' | 'python';
  content: string;
  targetPath: string;
}

interface Props {
  files: PreviewFile[];
  onClose: () => void;
  onApply: (index: number, path: string) => void;
  onApplyAll: (files: PreviewFile[]) => void;
}

type TokenKind = 'keyword' | 'string' | 'comment' | 'number' | 'decorator' | 'type' | 'text';

interface Token { kind: TokenKind; text: string }

const TS_KEYWORDS = new Set([
  'abstract', 'class', 'const', 'constructor', 'declare', 'default', 'delete',
  'else', 'enum', 'export', 'extends', 'false', 'for', 'from', 'function',
  'if', 'implements', 'import', 'in', 'instanceof', 'interface', 'let',
  'new', 'null', 'override', 'private', 'protected', 'public', 'readonly',
  'return', 'static', 'super', 'this', 'throw', 'true', 'type', 'typeof',
  'undefined', 'var', 'void', 'while', 'async', 'await', 'of',
]);

const PY_KEYWORDS = new Set([
  'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue',
  'def', 'del', 'elif', 'else', 'except', 'False', 'finally', 'for', 'from',
  'global', 'if', 'import', 'in', 'is', 'lambda', 'None', 'nonlocal', 'not',
  'or', 'pass', 'raise', 'return', 'True', 'try', 'while', 'with', 'yield',
]);

function tokenize(code: string, lang: 'typescript' | 'python'): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const keywords = lang === 'python' ? PY_KEYWORDS : TS_KEYWORDS;

  while (i < code.length) {
    // Single-line comment
    if (code[i] === '/' && code[i + 1] === '/' && lang !== 'python') {
      const end = code.indexOf('\n', i);
      const text = end === -1 ? code.slice(i) : code.slice(i, end);
      tokens.push({ kind: 'comment', text });
      i += text.length;
      continue;
    }
    // Python single-line comment
    if (code[i] === '#' && lang === 'python') {
      const end = code.indexOf('\n', i);
      const text = end === -1 ? code.slice(i) : code.slice(i, end);
      tokens.push({ kind: 'comment', text });
      i += text.length;
      continue;
    }
    // Multi-line comment /* */
    if (code[i] === '/' && code[i + 1] === '*') {
      const end = code.indexOf('*/', i + 2);
      const text = end === -1 ? code.slice(i) : code.slice(i, end + 2);
      tokens.push({ kind: 'comment', text });
      i += text.length;
      continue;
    }
    // Decorator @...
    if (code[i] === '@') {
      const match = code.slice(i).match(/^@[\w.]+/);
      if (match) {
        tokens.push({ kind: 'decorator', text: match[0] });
        i += match[0].length;
        continue;
      }
    }
    // String double quote
    if (code[i] === '"' || code[i] === "'") {
      const q = code[i];
      let j = i + 1;
      while (j < code.length && code[j] !== q) {
        if (code[j] === '\\') j++;
        j++;
      }
      tokens.push({ kind: 'string', text: code.slice(i, j + 1) });
      i = j + 1;
      continue;
    }
    // Template literal
    if (code[i] === '`') {
      let j = i + 1;
      while (j < code.length && code[j] !== '`') {
        if (code[j] === '\\') j++;
        j++;
      }
      tokens.push({ kind: 'string', text: code.slice(i, j + 1) });
      i = j + 1;
      continue;
    }
    // Number
    const numMatch = code.slice(i).match(/^\d+(\.\d+)?/);
    if (numMatch) {
      tokens.push({ kind: 'number', text: numMatch[0] });
      i += numMatch[0].length;
      continue;
    }
    // Identifier / keyword
    const idMatch = code.slice(i).match(/^[A-Za-z_$][\w$]*/);
    if (idMatch) {
      const word = idMatch[0];
      if (keywords.has(word)) {
        tokens.push({ kind: 'keyword', text: word });
      } else if (/^[A-Z]/.test(word)) {
        tokens.push({ kind: 'type', text: word });
      } else {
        tokens.push({ kind: 'text', text: word });
      }
      i += word.length;
      continue;
    }
    // Whitespace chunk
    const wsMatch = code.slice(i).match(/^\s+/);
    if (wsMatch) {
      tokens.push({ kind: 'text', text: wsMatch[0] });
      i += wsMatch[0].length;
      continue;
    }
    // Fallback: single char
    tokens.push({ kind: 'text', text: code[i] });
    i++;
  }
  return tokens;
}

const TOKEN_COLOR: Record<TokenKind, string> = {
  keyword: 'var(--vscode-symbolIcon-keywordForeground, #569cd6)',
  string: 'var(--vscode-symbolIcon-stringForeground, #ce9178)',
  comment: 'var(--vscode-editorLineNumber-foreground, #6a9955)',
  number: 'var(--vscode-symbolIcon-numberForeground, #b5cea8)',
  decorator: 'var(--vscode-symbolIcon-colorForeground, #c586c0)',
  type: 'var(--vscode-symbolIcon-classForeground, #4ec9b0)',
  text: 'inherit',
};

function CodeHighlight({ code, lang }: { code: string; lang: 'typescript' | 'python' }) {
  const tokens = tokenize(code, lang);
  return (
    <code>
      {tokens.map((t, i) => (
        <span key={i} style={{ color: TOKEN_COLOR[t.kind] }}>{t.text}</span>
      ))}
    </code>
  );
}

export function CodePreviewPanel({ files, onClose, onApply, onApplyAll }: Props) {
  const [activeTab, setActiveTab] = useState(0);
  const [paths, setPaths] = useState<string[]>(() => files.map(f => f.targetPath));

  const currentFile = files[activeTab];
  const currentPath = paths[activeTab] ?? currentFile?.targetPath ?? '';

  const setPath = (i: number, p: string) => {
    setPaths(prev => { const next = [...prev]; next[i] = p; return next; });
  };

  const copyToClipboard = useCallback(() => {
    if (!currentFile) return;
    navigator.clipboard.writeText(currentFile.content).catch(() => {});
  }, [currentFile]);

  const handleApply = () => {
    if (!currentFile) return;
    onApply(activeTab, currentPath);
  };

  const handleApplyAll = () => {
    const merged = files.map((f, i) => ({ ...f, targetPath: paths[i] ?? f.targetPath }));
    onApplyAll(merged);
  };

  if (!files.length) return null;

  return (
    <div className="code-preview-panel">
      <div className="code-preview-panel__header">
        <div className="code-preview-tabs">
          {files.map((f, i) => (
            <button
              key={i}
              className={`code-preview-tab${i === activeTab ? ' code-preview-tab--active' : ''}`}
              onClick={() => setActiveTab(i)}
            >
              {f.label}
            </button>
          ))}
        </div>
        <button className="code-preview-close" onClick={onClose} title="Close preview">✕</button>
      </div>

      <div className="code-preview-body">
        <pre className="code-preview-pre">
          {currentFile && <CodeHighlight code={currentFile.content} lang={currentFile.language} />}
        </pre>
      </div>

      <div className="code-preview-footer">
        <span className="code-preview-path-label">Path:</span>
        <input
          className="code-preview-path-input"
          value={currentPath}
          onChange={e => setPath(activeTab, e.target.value)}
          spellCheck={false}
        />
        <button className="canvas-btn" onClick={copyToClipboard} title="Copy to clipboard">Copy</button>
        <button className="canvas-btn canvas-btn--primary" onClick={handleApply} title="Write this file">Apply</button>
        <button className="canvas-btn canvas-btn--primary" onClick={handleApplyAll} title="Write all files">Apply All</button>
      </div>
    </div>
  );
}
