import * as ts from 'typescript';
import * as path from 'path';
import type { DddArtifact, DddField, DddMethod } from '../types/index';

function visibilityOf(modifiers: readonly ts.ModifierLike[] | undefined): 'public' | 'private' | 'protected' {
  if (!modifiers) { return 'public'; }
  for (const mod of modifiers) {
    if (mod.kind === ts.SyntaxKind.PrivateKeyword) { return 'private'; }
    if (mod.kind === ts.SyntaxKind.ProtectedKeyword) { return 'protected'; }
  }
  return 'public';
}

function hasModifier(modifiers: readonly ts.ModifierLike[] | undefined, kind: ts.SyntaxKind): boolean {
  return modifiers?.some(m => m.kind === kind) ?? false;
}

function typeText(node: ts.TypeNode | undefined, src: ts.SourceFile): string {
  if (!node) { return 'any'; }
  return node.getText(src);
}

function isOptionalProp(node: ts.PropertyDeclaration | ts.PropertySignature): boolean {
  return node.questionToken !== undefined;
}

function memberName(name: ts.PropertyName, src: ts.SourceFile): string {
  if (ts.isIdentifier(name)) { return name.text; }
  if (ts.isStringLiteral(name)) { return name.text; }
  if (ts.isNumericLiteral(name)) { return name.text; }
  return name.getText(src);
}

function extractDecorators(node: ts.Node): string[] {
  if (!ts.canHaveDecorators(node)) { return []; }
  const decorators = ts.getDecorators(node);
  if (!decorators) { return []; }
  return decorators.map(d => {
    const expr = d.expression;
    if (ts.isIdentifier(expr)) { return expr.text; }
    if (ts.isCallExpression(expr) && ts.isIdentifier(expr.expression)) { return expr.expression.text; }
    return expr.getText();
  });
}

function extractBaseClasses(node: ts.ClassDeclaration): string[] {
  const bases: string[] = [];
  if (!node.heritageClauses) { return bases; }
  for (const clause of node.heritageClauses) {
    if (clause.token === ts.SyntaxKind.ExtendsKeyword) {
      for (const type of clause.types) {
        bases.push(type.expression.getText());
      }
    }
  }
  return bases;
}

function extractInterfaceExtends(node: ts.InterfaceDeclaration): string[] {
  const bases: string[] = [];
  if (!node.heritageClauses) { return bases; }
  for (const clause of node.heritageClauses) {
    if (clause.token === ts.SyntaxKind.ExtendsKeyword) {
      for (const type of clause.types) {
        bases.push(type.expression.getText());
      }
    }
  }
  return bases;
}

function extractImplementsInterfaces(node: ts.ClassDeclaration): string[] {
  const ifaces: string[] = [];
  if (!node.heritageClauses) { return ifaces; }
  for (const clause of node.heritageClauses) {
    if (clause.token === ts.SyntaxKind.ImplementsKeyword) {
      for (const type of clause.types) {
        ifaces.push(type.expression.getText());
      }
    }
  }
  return ifaces;
}

function extractGenericParams(
  typeParams: ts.NodeArray<ts.TypeParameterDeclaration> | undefined,
  src: ts.SourceFile
): string[] {
  if (!typeParams) { return []; }
  return typeParams.map(tp => tp.getText(src));
}

function extractImports(sourceFile: ts.SourceFile): string[] {
  const imports: string[] = [];
  ts.forEachChild(sourceFile, node => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      imports.push(node.moduleSpecifier.text);
    }
  });
  return imports;
}

function extractMembers(
  members: readonly ts.Node[],
  sourceFile: ts.SourceFile,
  isInterfaceContext: boolean
): { fields: DddField[]; methods: DddMethod[] } {
  const fields: DddField[] = [];
  const methods: DddMethod[] = [];

  for (const member of members) {
    if ((ts.isPropertyDeclaration(member) || ts.isPropertySignature(member)) && member.name) {
      const fieldDecorators = ts.isPropertyDeclaration(member) ? extractDecorators(member) : [];
      const isReadonly = hasModifier(member.modifiers, ts.SyntaxKind.ReadonlyKeyword);
      const isStatic = ts.isPropertyDeclaration(member)
        ? hasModifier(member.modifiers, ts.SyntaxKind.StaticKeyword)
        : false;
      const defaultValue = ts.isPropertyDeclaration(member) && member.initializer
        ? member.initializer.getText(sourceFile)
        : undefined;

      const field: DddField = {
        name: memberName(member.name, sourceFile),
        type: typeText(member.type, sourceFile),
        optional: isOptionalProp(member),
        isReadonly,
        isStatic,
        decorators: fieldDecorators,
        validationRules: [],
      };
      if (defaultValue !== undefined) { field.defaultValue = defaultValue; }
      fields.push(field);

    } else if ((ts.isMethodDeclaration(member) || ts.isMethodSignature(member)) && member.name) {
      const methodDecorators = ts.isMethodDeclaration(member) ? extractDecorators(member) : [];
      const isAbstractMethod = ts.isMethodDeclaration(member)
        ? hasModifier(member.modifiers, ts.SyntaxKind.AbstractKeyword)
        : isInterfaceContext;
      const isStaticMethod = ts.isMethodDeclaration(member)
        ? hasModifier(member.modifiers, ts.SyntaxKind.StaticKeyword)
        : false;
      const isAsyncMethod = ts.isMethodDeclaration(member)
        ? hasModifier(member.modifiers, ts.SyntaxKind.AsyncKeyword)
        : false;
      const isOverrideMethod = ts.isMethodDeclaration(member)
        ? hasModifier(member.modifiers, ts.SyntaxKind.OverrideKeyword)
        : false;
      const methodGenericParams = ts.isMethodDeclaration(member)
        ? extractGenericParams(member.typeParameters, sourceFile)
        : [];

      const params = member.parameters.map(p => {
        const pName = p.name.getText(sourceFile);
        const pType = typeText(p.type, sourceFile);
        return pType !== 'any' ? `${pName}: ${pType}` : pName;
      });

      methods.push({
        name: memberName(member.name, sourceFile),
        params,
        returnType: typeText(member.type, sourceFile),
        visibility: ts.isMethodDeclaration(member) ? visibilityOf(member.modifiers) : 'public',
        isAbstract: isAbstractMethod,
        isStatic: isStaticMethod,
        isAsync: isAsyncMethod,
        isOverride: isOverrideMethod,
        genericParams: methodGenericParams,
        decorators: methodDecorators,
      });
    }
  }

  return { fields, methods };
}

export function parseTypeScriptFile(
  filePath: string,
  language: 'typescript' | 'javascript'
): Omit<DddArtifact, 'id' | 'role' | 'relationships'>[] {
  const program = ts.createProgram([filePath], {
    allowJs: true,
    checkJs: false,
    target: ts.ScriptTarget.ESNext,
    noEmit: true,
  });
  const sourceFile = program.getSourceFile(filePath);
  if (!sourceFile) { return []; }

  const imports = extractImports(sourceFile);
  const results: Omit<DddArtifact, 'id' | 'role' | 'relationships'>[] = [];

  ts.forEachChild(sourceFile, node => {
    if (ts.isClassDeclaration(node) && node.name) {
      const genericParams = extractGenericParams(node.typeParameters, sourceFile);
      const implementsInterfaces = extractImplementsInterfaces(node);
      const isAbstract = hasModifier(node.modifiers, ts.SyntaxKind.AbstractKeyword);
      const { fields, methods } = extractMembers(node.members, sourceFile, false);

      results.push({
        className: node.name.text,
        filePath, language,
        isAbstract, isInterface: false, isEnum: false,
        genericParams, implementsInterfaces, enumValues: [],
        baseClasses: extractBaseClasses(node),
        decorators: extractDecorators(node),
        fields, methods, imports,
      });

    } else if (ts.isInterfaceDeclaration(node) && node.name) {
      const genericParams = extractGenericParams(node.typeParameters, sourceFile);
      const { fields, methods } = extractMembers(node.members, sourceFile, true);

      results.push({
        className: node.name.text,
        filePath, language,
        isAbstract: false, isInterface: true, isEnum: false,
        genericParams, implementsInterfaces: [], enumValues: [],
        baseClasses: extractInterfaceExtends(node),
        decorators: [],
        fields, methods, imports,
      });

    } else if (ts.isEnumDeclaration(node) && node.name) {
      const enumValues = node.members.map(m => m.name.getText(sourceFile));
      results.push({
        className: node.name.text,
        filePath, language,
        isAbstract: false, isInterface: false, isEnum: true,
        genericParams: [], implementsInterfaces: [], enumValues,
        baseClasses: [], decorators: extractDecorators(node),
        fields: [], methods: [], imports,
      });
    }
  });

  return results;
}

export function inferLanguage(filePath: string): 'typescript' | 'javascript' {
  const ext = path.extname(filePath).toLowerCase();
  return ext === '.ts' || ext === '.tsx' ? 'typescript' : 'javascript';
}
