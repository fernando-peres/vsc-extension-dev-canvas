import type { CanvasNodeData, GeneratedFileMsg, GeneratorTsConfig, ValidationRule } from '../types/index';

const ROLE_SUFFIX: Record<string, string> = {
  Dto: '.dto', Entity: '.entity', AggregateRoot: '.aggregate', Aggregate: '.aggregate',
  ValueObject: '.value-object', DomainService: '.service', ApplicationService: '.service',
  Repository: '.repository', Factory: '.factory', DomainEvent: '.event',
  Command: '.command', Query: '.query', Interface: '', Enum: '.enum', Class: '',
};

const DEFAULT_CONFIG: GeneratorTsConfig = { framework: 'nestjs', outputDir: 'src/generated' };

function toKebab(name: string): string {
  return name
    .replace(/([A-Z])/g, (_, c, i) => (i === 0 ? '' : '-') + c.toLowerCase())
    .replace(/^-/, '');
}

function indent(lines: string[], n = 2): string[] {
  const pad = ' '.repeat(n);
  return lines.map(l => (l === '' ? '' : pad + l));
}

function collectValidationImports(rules: ValidationRule[]): string[] {
  return rules
    .map(r => r.decorator.replace(/^@/, '').replace(/\(.*$/, ''))
    .filter(Boolean);
}

export class TypeScriptGenerator {
  generate(node: CanvasNodeData, cfg?: GeneratorTsConfig): GeneratedFileMsg {
    const config = { ...DEFAULT_CONFIG, ...cfg };
    const name = String(node.label);
    const suffix = ROLE_SUFFIX[node.role] ?? '';
    const filename = `${toKebab(name)}${suffix}.ts`;
    const suggestedPath = `${config.outputDir}/${filename}`;

    return {
      label: filename,
      language: 'typescript',
      content: this.generateContent(node, config, name),
      suggestedPath,
    };
  }

  private generateContent(node: CanvasNodeData, config: GeneratorTsConfig, name: string): string {
    if (node.isEnum) return this.generateEnum(node, name);
    if (node.isInterface || node.role === 'Interface') return this.generateInterface(node, name);
    return this.generateClass(node, config, name);
  }

  private generateEnum(node: CanvasNodeData, name: string): string {
    const values = (node.enumValues ?? []) as string[];
    const lines: string[] = [`export enum ${name} {`];
    for (const v of values) {
      lines.push(`  ${v} = '${v}',`);
    }
    if (values.length === 0) lines.push(`  // TODO: add enum values`);
    lines.push('}');
    return lines.join('\n');
  }

  private generateInterface(node: CanvasNodeData, name: string): string {
    const generics = this.genericsStr(node);
    const ext = this.extendsStr(node, 'extends');
    const lines: string[] = [`export interface ${name}${generics}${ext} {`];
    for (const f of (node.fields ?? []) as CanvasNodeData['fields']) {
      lines.push(`  ${f.name}${f.optional ? '?' : ''}: ${f.type};`);
    }
    lines.push('}');
    return lines.join('\n');
  }

  private generateClass(node: CanvasNodeData, config: GeneratorTsConfig, name: string): string {
    const isNestJs = config.framework === 'nestjs';
    const isDto = node.role === 'Dto';

    const imports: string[] = [];
    const classDecorators: string[] = [];
    const bodyLines: string[] = [];

    // Collect validation imports
    if (isNestJs && isDto) {
      const allRules = ((node.fields ?? []) as CanvasNodeData['fields']).flatMap(f => f.validationRules ?? []);
      const validators = [...new Set(collectValidationImports(allRules))];
      if (validators.length) {
        imports.push(`import { ${validators.join(', ')} } from 'class-validator';`);
      }
      imports.push(`import { ApiProperty } from '@nestjs/swagger';`);
    }

    // Abstract / class keyword
    const abstract = node.isAbstract ? 'abstract ' : '';
    const generics = this.genericsStr(node);
    const ext = this.extendsStr(node, 'extends');
    const impl = this.implementsStr(node);
    const classDecl = `export ${abstract}class ${name}${generics}${ext}${impl} {`;

    // Fields
    for (const f of (node.fields ?? []) as CanvasNodeData['fields']) {
      if (isNestJs && isDto) {
        // Add validation decorators
        for (const rule of f.validationRules ?? []) {
          const args = rule.args?.length ? `(${rule.args.join(', ')})` : '()';
          bodyLines.push(`  ${rule.decorator}${args}`);
        }
        bodyLines.push(`  @ApiProperty()`);
      }
      const readonly = f.isReadonly ? 'readonly ' : '';
      const stat = f.isStatic ? 'static ' : '';
      const opt = f.optional ? '?' : '';
      const def = f.defaultValue ? ` = ${f.defaultValue}` : '';
      bodyLines.push(`  ${stat}${readonly}${f.name}${opt}: ${f.type}${def};`);
    }

    // Methods
    for (const m of (node.methods ?? []) as CanvasNodeData['methods']) {
      if (bodyLines.length) bodyLines.push('');
      const vis = m.visibility !== 'public' ? `${m.visibility} ` : '';
      const stat = m.isStatic ? 'static ' : '';
      const abs = m.isAbstract ? 'abstract ' : '';
      const asyncKw = m.isAsync ? 'async ' : '';
      const gen = m.genericParams?.length ? `<${m.genericParams.join(', ')}>` : '';
      const params = m.params.join(', ');
      const sig = `  ${vis}${stat}${abs}${asyncKw}${gen}${m.name}(${params}): ${m.returnType}`;
      if (m.isAbstract) {
        bodyLines.push(`${sig};`);
      } else {
        bodyLines.push(`${sig} {`);
        bodyLines.push(`    throw new Error('not implemented');`);
        bodyLines.push(`  }`);
      }
    }

    const lines: string[] = [];
    if (imports.length) {
      lines.push(...imports);
      lines.push('');
    }
    if (classDecorators.length) {
      lines.push(...classDecorators);
    }
    lines.push(classDecl);
    if (bodyLines.length === 0) {
      lines.push(`  // TODO: add members`);
    } else {
      lines.push(...bodyLines);
    }
    lines.push('}');
    return lines.join('\n');
  }

  private genericsStr(node: CanvasNodeData): string {
    const p = node.genericParams as string[] | undefined;
    return p?.length ? `<${p.join(', ')}>` : '';
  }

  private extendsStr(node: CanvasNodeData, kw: 'extends' | 'implements'): string {
    const bases = node.baseClasses as string[] | undefined;
    if (!bases?.length) return '';
    return ` ${kw} ${bases[0]}`;
  }

  private implementsStr(node: CanvasNodeData): string {
    const ifaces = node.implementsInterfaces as string[] | undefined;
    if (!ifaces?.length) return '';
    return ` implements ${ifaces.join(', ')}`;
  }
}
