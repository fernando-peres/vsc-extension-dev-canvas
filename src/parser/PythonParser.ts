import { execFile, execFileSync } from 'child_process';
import * as path from 'path';
import * as vscode from 'vscode';
import type { DddArtifact, DddField, DddMethod } from '../types/index';

interface PyField {
  name: string;
  type: string;
  optional: boolean;
  isReadonly: boolean;
  isStatic: boolean;
  decorators: string[];
  validationRules: [];
}

interface PyMethod {
  name: string;
  params: string[];
  returnType: string;
  visibility: 'public' | 'private' | 'protected';
  isAbstract: boolean;
  isStatic: boolean;
  isAsync: boolean;
  isOverride: boolean;
  genericParams: string[];
  decorators: string[];
}

interface PyClass {
  className: string;
  baseClasses: string[];
  decorators: string[];
  fields: PyField[];
  methods: PyMethod[];
  imports: string[];
  isAbstract: boolean;
  isInterface: boolean;
  isEnum: boolean;
  isDataclass: boolean;
  genericParams: string[];
  implementsInterfaces: string[];
  enumValues: string[];
}

interface PyResult {
  filePath: string;
  classes: PyClass[];
  error?: string;
}

function resolvePython(configuredPath: string | undefined): string {
  if (configuredPath) { return configuredPath; }
  const envPath = process.env['PYTHON_PATH'] || process.env['PYTHON'];
  if (envPath) { return envPath; }
  try {
    const result = execFileSync('which', ['python3'], { encoding: 'utf-8', timeout: 3000 }).trim();
    if (result) { return result; }
  } catch { /* fall through */ }
  return 'python3';
}

export class PythonParser {
  private pythonPath: string;
  private scriptPath: string;
  private outputChannel: vscode.OutputChannel;

  constructor(
    configuredPythonPath: string | undefined,
    extensionPath: string,
    outputChannel: vscode.OutputChannel
  ) {
    this.pythonPath = resolvePython(configuredPythonPath);
    this.scriptPath = path.join(extensionPath, 'out', 'scripts', 'ast_parse.py');
    this.outputChannel = outputChannel;
  }

  parse(filePath: string): Promise<Omit<DddArtifact, 'id' | 'role' | 'relationships'>[]> {
    return new Promise(resolve => {
      execFile(
        this.pythonPath,
        [this.scriptPath, filePath],
        { timeout: 10_000, encoding: 'utf-8' },
        (err, stdout, stderr) => {
          if (stderr) {
            this.outputChannel.appendLine(`[PythonParser] stderr: ${stderr}`);
          }
          if (err && !stdout) {
            this.outputChannel.appendLine(`[PythonParser] error parsing ${filePath}: ${err.message}`);
            resolve([]);
            return;
          }
          try {
            const result: PyResult = JSON.parse(stdout);
            if (result.error) {
              this.outputChannel.appendLine(`[PythonParser] ${filePath}: ${result.error}`);
              resolve([]);
              return;
            }
            resolve(result.classes.map(cls => ({
              className: cls.className,
              filePath,
              language: 'python' as const,
              isAbstract: cls.isAbstract ?? false,
              isInterface: cls.isInterface ?? false,
              isEnum: cls.isEnum ?? false,
              genericParams: cls.genericParams ?? [],
              implementsInterfaces: cls.implementsInterfaces ?? [],
              enumValues: cls.enumValues ?? [],
              baseClasses: cls.baseClasses,
              decorators: cls.decorators,
              fields: cls.fields.map((f): DddField => ({
                name: f.name,
                type: f.type,
                optional: f.optional,
                isReadonly: f.isReadonly ?? false,
                isStatic: f.isStatic ?? false,
                decorators: f.decorators ?? [],
                validationRules: [],
              })),
              methods: cls.methods.map((m): DddMethod => ({
                name: m.name,
                params: m.params,
                returnType: m.returnType,
                visibility: m.visibility,
                isAbstract: m.isAbstract ?? false,
                isStatic: m.isStatic ?? false,
                isAsync: m.isAsync ?? false,
                isOverride: m.isOverride ?? false,
                genericParams: m.genericParams ?? [],
                decorators: m.decorators ?? [],
              })),
              imports: cls.imports,
            })));
          } catch (e) {
            this.outputChannel.appendLine(`[PythonParser] JSON parse error for ${filePath}: ${e}`);
            resolve([]);
          }
        }
      );
    });
  }
}
