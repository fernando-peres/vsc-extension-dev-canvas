import { useState } from 'react';
import type { DddRole, DddField, DddMethod, CanvasNodeData } from '../../types/index';

const ALL_ROLES: DddRole[] = [
  'Class', 'Entity', 'ValueObject', 'Aggregate', 'AggregateRoot',
  'DomainService', 'ApplicationService', 'Repository', 'Factory',
  'DomainEvent', 'Command', 'Query', 'Dto',
  'Interface', 'Enum', 'Unknown',
];

type Language = 'typescript' | 'javascript' | 'python';
type DtoKind = 'request' | 'response' | 'event' | 'generic';

interface Props {
  onClose: () => void;
  onAdd: (className: string, role: DddRole, language: Language, fields: DddField[], methods: DddMethod[], dtoKind?: DtoKind) => void;
}

interface FieldRow { name: string; type: string; optional: boolean }
interface MethodRow { name: string; returnType: string; visibility: 'public' | 'protected' | 'private' }

export function CreateClassDialog({ onClose, onAdd }: Props) {
  const [className, setClassName] = useState('');
  const [role, setRole] = useState<DddRole>('Class');
  const [language, setLanguage] = useState<Language>('typescript');
  const [dtoKind, setDtoKind] = useState<DtoKind>('generic');
  const [fields, setFields] = useState<FieldRow[]>([{ name: '', type: '', optional: false }]);
  const [methods, setMethods] = useState<MethodRow[]>([{ name: '', returnType: 'void', visibility: 'public' }]);
  const [error, setError] = useState('');

  const updateField = (i: number, patch: Partial<FieldRow>) =>
    setFields(rows => rows.map((r, idx) => idx === i ? { ...r, ...patch } : r));
  const removeField = (i: number) => setFields(rows => rows.filter((_, idx) => idx !== i));
  const addField = () => setFields(rows => [...rows, { name: '', type: '', optional: false }]);

  const updateMethod = (i: number, patch: Partial<MethodRow>) =>
    setMethods(rows => rows.map((r, idx) => idx === i ? { ...r, ...patch } : r));
  const removeMethod = (i: number) => setMethods(rows => rows.filter((_, idx) => idx !== i));
  const addMethod = () => setMethods(rows => [...rows, { name: '', returnType: 'void', visibility: 'public' }]);

  const handleSubmit = () => {
    if (!className.trim()) { setError('Class name is required.'); return; }
    const cleanFields: DddField[] = fields
      .filter(f => f.name.trim())
      .map(f => ({
        name: f.name.trim(), type: f.type.trim() || 'any', optional: f.optional,
        isReadonly: false, isStatic: false, decorators: [], validationRules: [],
      }));
    const cleanMethods: DddMethod[] = methods
      .filter(m => m.name.trim())
      .map(m => ({
        name: m.name.trim(), params: [], returnType: m.returnType.trim() || 'void',
        visibility: m.visibility,
        isAbstract: false, isStatic: false, isAsync: false, isOverride: false,
        genericParams: [], decorators: [],
      }));
    onAdd(className.trim(), role, language, cleanFields, cleanMethods, role === 'Dto' ? dtoKind : undefined);
  };

  return (
    <div className="dialog-overlay" onClick={e => { if (e.target === e.currentTarget) { onClose(); } }}>
      <div className="dialog-card">
        <div className="dialog-title">Create Class</div>

        <div className="dialog-field">
          <label className="dialog-label">Class Name *</label>
          <input
            className="dialog-input"
            value={className}
            onChange={e => { setClassName(e.target.value); setError(''); }}
            placeholder="e.g. OrderAggregate"
            autoFocus
          />
          {error && <div style={{ color: 'var(--vscode-errorForeground)', fontSize: 11, marginTop: 3 }}>{error}</div>}
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <div className="dialog-field" style={{ flex: 1 }}>
            <label className="dialog-label">Role</label>
            <select className="dialog-select" value={role} onChange={e => setRole(e.target.value as DddRole)}>
              {ALL_ROLES.map(r => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          <div className="dialog-field" style={{ width: 130 }}>
            <label className="dialog-label">Language</label>
            <select className="dialog-select" value={language} onChange={e => setLanguage(e.target.value as Language)}>
              <option value="typescript">TypeScript</option>
              <option value="javascript">JavaScript</option>
              <option value="python">Python</option>
            </select>
          </div>
        </div>

        {role === 'Dto' && (
          <div className="dialog-field">
            <label className="dialog-label">DTO Kind</label>
            <select className="dialog-select" value={dtoKind} onChange={e => setDtoKind(e.target.value as DtoKind)}>
              <option value="request">Request</option>
              <option value="response">Response</option>
              <option value="event">Event</option>
              <option value="generic">Generic</option>
            </select>
          </div>
        )}

        <div className="dialog-field">
          <label className="dialog-label">Fields</label>
          {fields.map((f, i) => (
            <div key={i} className="dialog-row">
              <input className="dialog-input" placeholder="name" value={f.name} onChange={e => updateField(i, { name: e.target.value })} />
              <input className="dialog-input" placeholder="type" value={f.type} onChange={e => updateField(i, { type: e.target.value })} />
              <label style={{ display: 'flex', alignItems: 'center', gap: 3, fontSize: 11, whiteSpace: 'nowrap' }}>
                <input type="checkbox" checked={f.optional} onChange={e => updateField(i, { optional: e.target.checked })} />
                opt
              </label>
              <button className="dialog-row-btn" onClick={() => removeField(i)}>✕</button>
            </div>
          ))}
          <button className="dialog-add-btn" onClick={addField}>+ Add field</button>
        </div>

        <div className="dialog-field">
          <label className="dialog-label">Methods</label>
          {methods.map((m, i) => (
            <div key={i} className="dialog-row">
              <input className="dialog-input" placeholder="name" value={m.name} onChange={e => updateMethod(i, { name: e.target.value })} />
              <input className="dialog-input" placeholder="return type" value={m.returnType} onChange={e => updateMethod(i, { returnType: e.target.value })} />
              <select className="dialog-select" style={{ width: 90, flexShrink: 0 }} value={m.visibility} onChange={e => updateMethod(i, { visibility: e.target.value as MethodRow['visibility'] })}>
                <option value="public">public</option>
                <option value="protected">protected</option>
                <option value="private">private</option>
              </select>
              <button className="dialog-row-btn" onClick={() => removeMethod(i)}>✕</button>
            </div>
          ))}
          <button className="dialog-add-btn" onClick={addMethod}>+ Add method</button>
        </div>

        <div className="dialog-actions">
          <button className="canvas-btn" onClick={onClose}>Cancel</button>
          <button className="canvas-btn canvas-btn--primary" onClick={handleSubmit}>Add to Canvas</button>
        </div>
      </div>
    </div>
  );
}
