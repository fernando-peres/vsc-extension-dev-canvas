import type { CanvasNodeData, GeneratedFileMsg, GeneratorPyConfig } from '../types/index';

const DEFAULT_CONFIG: GeneratorPyConfig = { style: 'pydantic', outputDir: 'app/generated' };

function toSnake(name: string): string {
  return name
    .replace(/([A-Z])/g, (_, c, i) => (i === 0 ? '' : '_') + c.toLowerCase())
    .replace(/^_/, '');
}

function tsPrimToPy(type: string): string {
  const map: Record<string, string> = {
    string: 'str', number: 'float', boolean: 'bool',
    any: 'Any', void: 'None', unknown: 'Any', null: 'None',
    Date: 'datetime', 'string[]': 'List[str]', 'number[]': 'List[float]',
  };
  return map[type] ?? type;
}

export class PythonGenerator {
  generate(node: CanvasNodeData, cfg?: GeneratorPyConfig): GeneratedFileMsg {
    const config = { ...DEFAULT_CONFIG, ...cfg };
    const name = String(node.label);
    const filename = `${toSnake(name)}.py`;
    const suggestedPath = `${config.outputDir}/${filename}`;

    return {
      label: filename,
      language: 'python',
      content: this.generateContent(node, config, name),
      suggestedPath,
    };
  }

  private generateContent(node: CanvasNodeData, config: GeneratorPyConfig, name: string): string {
    if (node.isEnum) return this.generateEnum(node, name);
    return config.style === 'pydantic'
      ? this.generatePydantic(node, name)
      : this.generateDataclass(node, name);
  }

  private generateEnum(node: CanvasNodeData, name: string): string {
    const values = (node.enumValues ?? []) as string[];
    const lines: string[] = ['from enum import Enum', '', `class ${name}(Enum):`];
    if (values.length === 0) {
      lines.push('    pass  # TODO: add enum values');
    } else {
      for (const v of values) {
        lines.push(`    ${v} = '${v}'`);
      }
    }
    return lines.join('\n');
  }

  private generatePydantic(node: CanvasNodeData, name: string): string {
    const imports = ['from pydantic import BaseModel'];
    const fields = (node.fields ?? []) as CanvasNodeData['fields'];
    const needsOptional = fields.some(f => f.optional);
    const needsAny = fields.some(f => f.type === 'any' || f.type === 'unknown');
    const needsDatetime = fields.some(f => f.type === 'Date');
    const needsList = fields.some(f => f.type.endsWith('[]'));

    const typingImports: string[] = [];
    if (needsOptional) typingImports.push('Optional');
    if (needsAny) typingImports.push('Any');
    if (needsList) typingImports.push('List');
    if (typingImports.length) imports.push(`from typing import ${typingImports.join(', ')}`);
    if (needsDatetime) imports.push('from datetime import datetime');

    const lines: string[] = [...imports, ''];
    const bases = (node.baseClasses as string[] | undefined) ?? [];
    const parent = bases.length ? bases[0] : 'BaseModel';
    lines.push(`class ${name}(${parent}):`);

    if (fields.length === 0) {
      lines.push('    pass  # TODO: add fields');
    } else {
      for (const f of fields) {
        const pyType = tsPrimToPy(f.type);
        const annotation = f.optional ? `Optional[${pyType}]` : pyType;
        const default_ = f.optional ? ' = None' : (f.defaultValue ? ` = ${f.defaultValue}` : '');
        lines.push(`    ${f.name}: ${annotation}${default_}`);
      }
    }

    // Methods
    for (const m of (node.methods ?? []) as CanvasNodeData['methods']) {
      lines.push('');
      const params = ['self', ...m.params].join(', ');
      const retType = tsPrimToPy(m.returnType);
      lines.push(`    def ${m.name}(${params}) -> ${retType}:`);
      lines.push(`        raise NotImplementedError`);
    }

    return lines.join('\n');
  }

  private generateDataclass(node: CanvasNodeData, name: string): string {
    const imports = ['from dataclasses import dataclass, field'];
    const fields = (node.fields ?? []) as CanvasNodeData['fields'];
    const needsOptional = fields.some(f => f.optional);
    const needsAny = fields.some(f => f.type === 'any' || f.type === 'unknown');
    const needsDatetime = fields.some(f => f.type === 'Date');
    const needsList = fields.some(f => f.type.endsWith('[]'));

    const typingImports: string[] = [];
    if (needsOptional) typingImports.push('Optional');
    if (needsAny) typingImports.push('Any');
    if (needsList) typingImports.push('List');
    if (typingImports.length) imports.push(`from typing import ${typingImports.join(', ')}`);
    if (needsDatetime) imports.push('from datetime import datetime');

    const lines: string[] = [...imports, '', '@dataclass'];
    const bases = (node.baseClasses as string[] | undefined) ?? [];
    const parent = bases.length ? `(${bases[0]})` : '';
    lines.push(`class ${name}${parent}:`);

    if (fields.length === 0) {
      lines.push('    pass  # TODO: add fields');
    } else {
      for (const f of fields) {
        const pyType = tsPrimToPy(f.type);
        const annotation = f.optional ? `Optional[${pyType}]` : pyType;
        const default_ = f.optional ? ' = None' : (f.defaultValue ? ` = ${f.defaultValue}` : '');
        lines.push(`    ${f.name}: ${annotation}${default_}`);
      }
    }

    return lines.join('\n');
  }
}
