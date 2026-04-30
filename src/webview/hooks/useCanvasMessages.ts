import { useEffect, useRef } from 'react';
import type { ExtToWebMsg } from '../../types/index';
import { useCanvasStore } from '../store/canvasStore';
import { useVsCodeApi } from './useVsCodeApi';

export function useCanvasMessages() {
  const vscode = useVsCodeApi();
  const { loadCanvas, updateArtifact, addNodeFromArtifact, setArtifacts, getSnapshot, isDirty, markClean } = useCanvasStore();

  // Send READY on mount
  useEffect(() => {
    vscode.postMessage({ type: 'READY' });
  }, []);

  // Listen for messages from extension
  useEffect(() => {
    const handler = (event: MessageEvent) => {
      const msg = event.data as ExtToWebMsg;
      switch (msg.type) {
        case 'LOAD_CANVAS':
          loadCanvas(msg.canvas, msg.artifacts);
          break;
        case 'ARTIFACT_UPDATED':
          updateArtifact(msg.artifact);
          break;
        case 'ADD_NODE':
          addNodeFromArtifact(msg.artifact, msg.position);
          break;
        case 'ALL_ARTIFACTS':
          setArtifacts(msg.artifacts);
          break;
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [loadCanvas, updateArtifact, addNodeFromArtifact, setArtifacts]);

  // Send CANVAS_CHANGED when dirty (debounced via store's isDirty flag)
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    if (!isDirty) { return; }
    if (timerRef.current) { clearTimeout(timerRef.current); }
    timerRef.current = setTimeout(() => {
      vscode.postMessage({ type: 'CANVAS_CHANGED', canvas: getSnapshot() });
      markClean();
    }, 500);
    return () => { if (timerRef.current) { clearTimeout(timerRef.current); } };
  }, [isDirty, getSnapshot, markClean]);
}
