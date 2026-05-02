import { useEffect, useRef } from 'react';

interface Props {
  nodeId: string;
  nodeLabel: string;
  hasSourceFile: boolean;
  position: { x: number; y: number };
  onGenerateCode: () => void;
  onOpenFile: () => void;
  onDelete: () => void;
  onClose: () => void;
}

export function NodeContextMenu({
  nodeLabel, hasSourceFile,
  position, onGenerateCode, onOpenFile, onDelete, onClose,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [onClose]);

  return (
    <div
      ref={ref}
      className="node-context-menu"
      style={{ left: position.x, top: position.y }}
    >
      <div className="node-context-menu__title">{nodeLabel}</div>
      <button className="node-context-menu__item" onClick={() => { onGenerateCode(); onClose(); }}>
        ⬡ Preview Code
      </button>
      <button
        className={`node-context-menu__item${hasSourceFile ? '' : ' node-context-menu__item--disabled'}`}
        disabled={!hasSourceFile}
        onClick={() => { if (hasSourceFile) { onOpenFile(); onClose(); } }}
        title={hasSourceFile ? 'Open source file' : 'No source file linked'}
      >
        ↗ Open File
      </button>
      <div className="node-context-menu__separator" />
      <button
        className="node-context-menu__item node-context-menu__item--danger"
        onClick={() => { onDelete(); onClose(); }}
      >
        ✕ Delete
      </button>
    </div>
  );
}
