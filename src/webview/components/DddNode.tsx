import React, { useState } from 'react';
import { Handle, Position, NodeResizer, useReactFlow, type NodeProps } from '@xyflow/react';
import type { CanvasNode, DddField, DddMethod, DddRole, ValidationRule } from '../../types/index';
import { useCanvasStore } from '../store/canvasStore';

const ALL_ROLES: DddRole[] = [
  'Class', 'Entity', 'ValueObject', 'Aggregate', 'AggregateRoot',
  'DomainService', 'ApplicationService', 'Repository', 'Factory',
  'DomainEvent', 'Command', 'Query', 'Dto', 'Interface', 'Enum', 'Unknown',
];

const ROLE_CLASS: Record<string, string> = {
  Class: 'badge-class',
  AggregateRoot: 'badge-aggregateroot', Aggregate: 'badge-aggregateroot',
  Entity: 'badge-entity', ValueObject: 'badge-valueobject',
  Repository: 'badge-repository', DomainService: 'badge-domainservice',
  ApplicationService: 'badge-domainservice', DomainEvent: 'badge-domainevent',
  Factory: 'badge-factory', Command: 'badge-command', Query: 'badge-command',
  Dto: 'badge-dto', Interface: 'badge-interface', Enum: 'badge-enum',
  Unknown: 'badge-unknown',
};

const LANG_BADGE: Record<string, { label: string; cls: string }> = {
  typescript: { label: 'TS', cls: 'lang-ts' },
  javascript: { label: 'JS', cls: 'lang-js' },
  python:     { label: 'PY', cls: 'lang-py' },
};

const VIS_PREFIX: Record<string, string> = { public: '+', protected: '#', private: '-' };

const DTO_KIND_LABEL: Record<string, string> = {
  request: 'req', response: 'res', event: 'evt', generic: 'gen',
};
const DTO_KIND_CLASS: Record<string, string> = {
  request: 'dto-badge--req', response: 'dto-badge--res', event: 'dto-badge--evt', generic: 'dto-badge--gen',
};

const nodrag = { onMouseDown: (e: React.MouseEvent) => e.stopPropagation() };

const EMPTY_FIELD: DddField = {
  name: 'field', type: 'string', optional: false,
  isReadonly: false, isStatic: false, decorators: [], validationRules: [],
};

const EMPTY_METHOD: DddMethod = {
  name: 'method', params: [], returnType: 'void', visibility: 'public',
  isAbstract: false, isStatic: false, isAsync: false, isOverride: false,
  genericParams: [], decorators: [],
};

export function DddNode({ id, data, selected }: NodeProps<CanvasNode>) {
  const updateNodeData = useCanvasStore(s => s.updateNodeData);
  const { deleteElements } = useReactFlow();
  const badgeClass = ROLE_CLASS[data.role] ?? 'badge-unknown';
  const langInfo = data.language ? LANG_BADGE[data.language] : undefined;

  const [editingLabel, setEditingLabel]   = useState(false);
  const [labelDraft, setLabelDraft]       = useState('');
  const [editingRole, setEditingRole]     = useState(false);
  const [editingLang, setEditingLang]     = useState(false);
  const [editingField, setEditingField]   = useState<number | null>(null);
  const [editingMethod, setEditingMethod] = useState<number | null>(null);

  const openLabelEdit = () => {
    setLabelDraft(data.label as string);
    setEditingLabel(true);
  };
  const commitLabel = () => {
    const trimmed = labelDraft.trim();
    if (trimmed) updateNodeData(id, { label: trimmed });
    setEditingLabel(false);
  };

  const patchField = (i: number, patch: Partial<DddField>) => {
    const fields = (data.fields as DddField[]).map((f, idx) => idx === i ? { ...f, ...patch } : f);
    updateNodeData(id, { fields });
  };
  const removeField = (i: number) => {
    updateNodeData(id, { fields: (data.fields as DddField[]).filter((_, idx) => idx !== i) });
    setEditingField(null);
  };
  const addField = () => {
    const fields: DddField[] = [...(data.fields as DddField[]), { ...EMPTY_FIELD }];
    updateNodeData(id, { fields });
    setEditingField(fields.length - 1);
  };

  const patchMethod = (i: number, patch: Partial<DddMethod>) => {
    const methods = (data.methods as DddMethod[]).map((m, idx) => idx === i ? { ...m, ...patch } : m);
    updateNodeData(id, { methods });
  };
  const removeMethod = (i: number) => {
    updateNodeData(id, { methods: (data.methods as DddMethod[]).filter((_, idx) => idx !== i) });
    setEditingMethod(null);
  };
  const addMethod = () => {
    const methods: DddMethod[] = [...(data.methods as DddMethod[]), { ...EMPTY_METHOD }];
    updateNodeData(id, { methods });
    setEditingMethod(methods.length - 1);
  };

  const isEnum = data.isEnum as boolean | undefined;
  const isInterface = data.isInterface as boolean | undefined;
  const isAbstract = data.isAbstract as boolean | undefined;
  const dtoKind = data.dtoKind as string | undefined;
  const genericSuffix = (data.genericParams as string[] | undefined)?.length
    ? `<${(data.genericParams as string[]).join(', ')}>`
    : '';

  const removeValidationRule = (fieldIdx: number, ruleIdx: number) => {
    const fields = (data.fields as DddField[]).map((f, fi) => {
      if (fi !== fieldIdx) return f;
      return { ...f, validationRules: f.validationRules.filter((_, ri) => ri !== ruleIdx) };
    });
    updateNodeData(id, { fields });
  };

  const addValidationRule = (fieldIdx: number, decorator: string) => {
    const trimmed = decorator.trim();
    if (!trimmed) return;
    const rule: ValidationRule = { decorator: trimmed.startsWith('@') ? trimmed : `@${trimmed}` };
    const fields = (data.fields as DddField[]).map((f, fi) => {
      if (fi !== fieldIdx) return f;
      return { ...f, validationRules: [...f.validationRules, rule] };
    });
    updateNodeData(id, { fields });
  };

  return (
    <div className={`ddd-node${selected ? ' ddd-node--selected' : ''}${isAbstract ? ' ddd-node--abstract' : ''}`}>
      <NodeResizer minWidth={200} minHeight={80} isVisible={selected === true} />
      <Handle type="source" position={Position.Top}    id="top" />
      <Handle type="target" position={Position.Top}    id="top-t" />
      <Handle type="source" position={Position.Bottom} id="bottom" />
      <Handle type="target" position={Position.Bottom} id="bottom-t" />
      <Handle type="source" position={Position.Left}   id="left" />
      <Handle type="target" position={Position.Left}   id="left-t" />
      <Handle type="source" position={Position.Right}  id="right" />
      <Handle type="target" position={Position.Right}  id="right-t" />

      {/* Header */}
      <div className="ddd-node__header">
        {editingRole ? (
          <select
            className="ddd-node__role-select"
            value={data.role}
            autoFocus
            {...nodrag}
            onChange={e => {
              updateNodeData(id, { role: e.target.value as DddRole });
              setEditingRole(false);
            }}
            onBlur={() => setEditingRole(false)}
          >
            {ALL_ROLES.map(r => <option key={r} value={r}>{r}</option>)}
          </select>
        ) : (
          <span
            className={`ddd-node__badge ${badgeClass}`}
            title="Click to change role"
            style={{ cursor: 'pointer' }}
            onClick={() => setEditingRole(true)}
          >{data.role}</span>
        )}
        {editingLabel ? (
          <input
            className="ddd-node__classname-input"
            value={labelDraft}
            autoFocus
            {...nodrag}
            onChange={e => setLabelDraft(e.target.value)}
            onBlur={commitLabel}
            onKeyDown={e => {
              if (e.key === 'Enter') commitLabel();
              if (e.key === 'Escape') setEditingLabel(false);
            }}
          />
        ) : (
          <span
            className="ddd-node__classname ddd-node__classname--editable"
            title="Click to rename"
            onClick={openLabelEdit}
          >
            {isAbstract && <em style={{ opacity: 0.7, marginRight: 2 }}>«abstract»</em>}
            {data.label as string}{genericSuffix}
          </span>
        )}
        <div className="ddd-node__header-right">
          {editingLang ? (
            <select
              className="ddd-node__lang-select"
              value={(data.language as string) ?? ''}
              autoFocus
              {...nodrag}
              onChange={e => {
                updateNodeData(id, { language: e.target.value as 'typescript' | 'javascript' | 'python' });
                setEditingLang(false);
              }}
              onBlur={() => setEditingLang(false)}
            >
              <option value="typescript">TS</option>
              <option value="javascript">JS</option>
              <option value="python">PY</option>
            </select>
          ) : langInfo ? (
            <span
              className={`ddd-node__lang ${langInfo.cls}`}
              title="Click to change language"
              style={{ cursor: 'pointer' }}
              {...nodrag}
              onClick={() => setEditingLang(true)}
            >{langInfo.label}</span>
          ) : (
            <span
              className="ddd-node__lang ddd-node__lang--placeholder"
              title="Click to set language"
              {...nodrag}
              onClick={() => setEditingLang(true)}
            >lang?</span>
          )}
          {dtoKind && (
            <span className={`ddd-node__dto-badge ${DTO_KIND_CLASS[dtoKind] ?? ''}`}>
              {DTO_KIND_LABEL[dtoKind] ?? dtoKind}
            </span>
          )}
          <button
            className="ddd-node__delete-btn"
            title="Delete node"
            {...nodrag}
            onClick={e => { e.stopPropagation(); deleteElements({ nodes: [{ id }] }); }}
          >✕</button>
        </div>
      </div>

      {/* Enum values */}
      {isEnum && (data.enumValues as string[] | undefined)?.length ? (
        <div className="ddd-node__section">
          <div className="ddd-node__label">values</div>
          {(data.enumValues as string[]).map((v, i) => (
            <div key={i} className="ddd-node__row">{v}</div>
          ))}
        </div>
      ) : null}

      {/* Fields (skip for pure enums) */}
      {!isEnum && (
        <div className="ddd-node__section">
          <div className="ddd-node__label">fields</div>
          {(data.fields as DddField[]).map((f, i) =>
            editingField === i ? (
              <div key={i} className="ddd-node__edit-row" {...nodrag}
                onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setEditingField(null); }}
              >
                <input
                  className="ddd-node__input"
                  value={f.name}
                  placeholder="name"
                  autoFocus
                  onChange={e => patchField(i, { name: e.target.value })}
                  onKeyDown={e => e.key === 'Enter' && setEditingField(null)}
                />
                <input
                  className="ddd-node__input"
                  value={f.type}
                  placeholder="type"
                  list="ddd-types"
                  onChange={e => patchField(i, { type: e.target.value })}
                  onKeyDown={e => e.key === 'Enter' && setEditingField(null)}
                />
                <label className="ddd-node__opt-label" title="optional">
                  <input type="checkbox" checked={f.optional} onChange={e => patchField(i, { optional: e.target.checked })} />
                  ?
                </label>
                <button className="ddd-node__rm-btn" title="Remove" onClick={() => removeField(i)}>✕</button>
                {f.validationRules.length > 0 && (
                  <span className="ddd-node__chips">
                    {f.validationRules.map((r, ri) => (
                      <span key={ri} className="validation-chip">
                        {r.decorator}
                        <button
                          className="validation-chip__rm"
                          onClick={e => { e.stopPropagation(); removeValidationRule(i, ri); }}
                        >✕</button>
                      </span>
                    ))}
                  </span>
                )}
                <input
                  className="ddd-node__input ddd-node__input--rule"
                  placeholder="@Rule"
                  title="Type decorator name and press Enter to add validation rule"
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      addValidationRule(i, (e.target as HTMLInputElement).value);
                      (e.target as HTMLInputElement).value = '';
                    }
                  }}
                />
              </div>
            ) : (
              <div key={i} className="ddd-node__row ddd-node__row--clickable" onClick={() => setEditingField(i)} title="Click to edit">
                <span>
                  {f.isReadonly ? '~' : f.optional ? '?' : '+'} {f.name}:
                </span>
                <span className="ddd-node__type"> {f.type}</span>
                {f.validationRules.length > 0 && (
                  <span className="ddd-node__chips">
                    {f.validationRules.map((r, ri) => (
                      <span key={ri} className="validation-chip">
                        {r.decorator}{r.args?.length ? `(${r.args.join(',')})` : ''}
                        <button
                          className="validation-chip__rm"
                          onClick={e => { e.stopPropagation(); removeValidationRule(i, ri); }}
                          title="Remove rule"
                        >✕</button>
                      </span>
                    ))}
                  </span>
                )}
                <button className="ddd-node__rm-btn ddd-node__rm-btn--hover" onClick={e => { e.stopPropagation(); removeField(i); }} title="Remove">✕</button>
              </div>
            )
          )}
          {!isInterface && <button className="ddd-node__add-btn" {...nodrag} onClick={addField}>+ field</button>}
        </div>
      )}

      {/* Methods */}
      {!isEnum && (
        <div className="ddd-node__section">
          <div className="ddd-node__label">methods</div>
          {(data.methods as DddMethod[]).map((m, i) =>
            editingMethod === i ? (
              <div key={i} className="ddd-node__edit-row" {...nodrag}
                onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setEditingMethod(null); }}
              >
                <input
                  className="ddd-node__input"
                  value={m.name}
                  placeholder="name"
                  autoFocus
                  onChange={e => patchMethod(i, { name: e.target.value })}
                  onKeyDown={e => e.key === 'Enter' && setEditingMethod(null)}
                />
                <input
                  className="ddd-node__input ddd-node__input--sm"
                  value={m.returnType}
                  placeholder="return"
                  list="ddd-types"
                  onChange={e => patchMethod(i, { returnType: e.target.value })}
                  onKeyDown={e => e.key === 'Enter' && setEditingMethod(null)}
                />
                <select
                  className="ddd-node__select"
                  value={m.visibility}
                  onChange={e => patchMethod(i, { visibility: e.target.value as DddMethod['visibility'] })}
                >
                  <option value="public">+</option>
                  <option value="protected">#</option>
                  <option value="private">-</option>
                </select>
                <button className="ddd-node__rm-btn" title="Remove" onClick={() => removeMethod(i)}>✕</button>
              </div>
            ) : (
              <div key={i} className="ddd-node__row ddd-node__row--clickable" onClick={() => setEditingMethod(i)} title="Click to edit">
                <span>
                  {m.isAbstract ? '«' : ''}{VIS_PREFIX[m.visibility] ?? '+'} {m.name}(){m.isAbstract ? '»' : ''}
                </span>
                <span className="ddd-node__type"> {m.returnType}</span>
                <button className="ddd-node__rm-btn ddd-node__rm-btn--hover" onClick={e => { e.stopPropagation(); removeMethod(i); }} title="Remove">✕</button>
              </div>
            )
          )}
          <button className="ddd-node__add-btn" {...nodrag} onClick={addMethod}>+ method</button>
        </div>
      )}
    </div>
  );
}
