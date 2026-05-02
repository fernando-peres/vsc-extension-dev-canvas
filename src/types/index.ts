export type DddRole =
  | 'Class'
  | 'Entity'
  | 'ValueObject'
  | 'Aggregate'
  | 'AggregateRoot'
  | 'DomainService'
  | 'ApplicationService'
  | 'Repository'
  | 'Factory'
  | 'DomainEvent'
  | 'Command'
  | 'Query'
  | 'Dto'
  | 'Interface'
  | 'Enum'
  | 'Unknown';

export type RelationshipType =
  | 'inheritance'
  | 'realization'
  | 'composition'
  | 'aggregation'
  | 'dependency'
  | 'association'
  | 'maps-to'
  | 'uses'
  | 'emits'
  | 'handles';

export interface ValidationRule {
  decorator: string;
  args?: string[];
  message?: string;
}

export interface DddField {
  name: string;
  type: string;
  optional: boolean;
  isReadonly: boolean;
  isStatic: boolean;
  decorators: string[];
  validationRules: ValidationRule[];
  defaultValue?: string;
  genericArgs?: string[];
}

export interface DddMethod {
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

export interface DddRelationship {
  fromId: string;
  toId: string;
  type: RelationshipType;
  label?: string;
}

export interface DddArtifact {
  id: string;
  className: string;
  role: DddRole;
  filePath: string;
  language: 'typescript' | 'javascript' | 'python';
  isAbstract: boolean;
  isInterface: boolean;
  isEnum: boolean;
  genericParams: string[];
  implementsInterfaces: string[];
  enumValues: string[];
  module?: string;
  dtoKind?: 'request' | 'response' | 'event' | 'generic';
  baseClasses: string[];
  decorators: string[];
  fields: DddField[];
  methods: DddMethod[];
  imports: string[];
  relationships: DddRelationship[];
}

export interface CanvasNodeData extends Record<string, unknown> {
  artifactId: string;
  label: string;
  role: DddRole;
  language?: 'typescript' | 'javascript' | 'python';
  fields: DddField[];
  methods: DddMethod[];
  isAbstract?: boolean;
  isInterface?: boolean;
  isEnum?: boolean;
  genericParams?: string[];
  implementsInterfaces?: string[];
  enumValues?: string[];
  module?: string;
  dtoKind?: 'request' | 'response' | 'event' | 'generic';
}

export interface CanvasNode {
  id: string;
  type: 'dddNode';
  position: { x: number; y: number };
  data: CanvasNodeData;
  selected?: boolean;
}

export interface CanvasEdgeData extends Record<string, unknown> {
  relationshipType?: RelationshipType;
  cardinality?: { source?: string; target?: string };
  navigability?: 'unidirectional' | 'bidirectional';
  pathStyle?: 'bezier' | 'straight' | 'smoothstep';
  label?: string;
}

export interface CanvasEdge {
  id: string;
  type?: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
  label?: string;
  data?: CanvasEdgeData;
  selected?: boolean;
}

export interface CanvasState {
  version: 1 | 2;
  name: string;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  viewport: { x: number; y: number; zoom: number };
  updatedAt: string;
}

export interface GeneratorTsConfig {
  framework: 'nestjs' | 'express' | 'plain';
  outputDir: string;
}

export interface GeneratorPyConfig {
  style: 'pydantic' | 'dataclass';
  outputDir: string;
}

export interface GeneratedFileMsg {
  label: string;
  language: 'typescript' | 'python';
  content: string;
  suggestedPath: string;
}

export interface DddConfig {
  language?: ('typescript' | 'javascript' | 'python')[];
  include?: string[];
  exclude?: string[];
  pythonPath?: string;
  roles?: { pattern: string; role: DddRole }[];
  generator?: {
    typescript?: GeneratorTsConfig;
    python?: GeneratorPyConfig;
  };
}

export type ExtToWebMsg =
  | { type: 'LOAD_CANVAS'; canvas: CanvasState; artifacts: DddArtifact[] }
  | { type: 'ARTIFACT_UPDATED'; artifact: DddArtifact }
  | { type: 'ADD_NODE'; artifact: DddArtifact; position?: { x: number; y: number } }
  | { type: 'ALL_ARTIFACTS'; artifacts: DddArtifact[] }
  | { type: 'CODE_PREVIEW'; files: GeneratedFileMsg[] }
  | { type: 'CODE_APPLIED'; paths: string[] };

export type WebToExtMsg =
  | { type: 'CANVAS_CHANGED'; canvas: CanvasState }
  | { type: 'REQUEST_ARTIFACTS' }
  | { type: 'OPEN_FILE'; filePath: string; line?: number }
  | { type: 'EXPORT'; format: 'mermaid' | 'markdown' | 'ctx' }
  | { type: 'READY' }
  | { type: 'GENERATE_CODE'; nodeIds: string[] }
  | { type: 'APPLY_CODE'; files: Array<{ content: string; path: string }> };
