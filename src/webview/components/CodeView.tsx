import React, { useMemo } from 'react';
import { useCanvasStore } from '../store/canvasStore';

type Token = { kind: 'key' | 'str' | 'num' | 'bool' | 'null' | 'punct' | 'ws'; text: string };

function tokenize(json: string): Token[] {
  const tokens: Token[] = [];
  const re = /("(?:[^"\\]|\\.)*")\s*(:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|(true|false)|(null)|([{}\[\],:])|(\s+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(json)) !== null) {
    if (m[1] !== undefined) {
      tokens.push({ kind: m[2] !== undefined ? 'key' : 'str', text: m[1] });
      if (m[2]) { tokens.push({ kind: 'punct', text: ':' }); }
    } else if (m[3] !== undefined) {
      tokens.push({ kind: 'num', text: m[3] });
    } else if (m[4] !== undefined) {
      tokens.push({ kind: 'bool', text: m[4] });
    } else if (m[5] !== undefined) {
      tokens.push({ kind: 'null', text: m[5] });
    } else if (m[6] !== undefined) {
      tokens.push({ kind: 'punct', text: m[6] });
    } else if (m[7] !== undefined) {
      tokens.push({ kind: 'ws', text: m[7] });
    }
  }
  return tokens;
}

export function CodeView() {
  const getSnapshot = useCanvasStore(s => s.getSnapshot);
  const nodes = useCanvasStore(s => s.nodes);
  const edges = useCanvasStore(s => s.edges);

  const json = useMemo(() => JSON.stringify(getSnapshot(), null, 2), [getSnapshot, nodes, edges]);
  const tokens = useMemo(() => tokenize(json), [json]);

  return (
    <div className="code-view">
      <pre className="code-view__pre">
        {tokens.map((tok, i) =>
          tok.kind === 'ws'
            ? tok.text
            : <span key={i} className={`tok-${tok.kind}`}>{tok.text}</span>
        )}
      </pre>
    </div>
  );
}
