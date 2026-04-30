# DDD Canvas — Feature Specification

> **Version:** 1.0 | **Last updated:** 2026-04-30

---

## Overview

DDD Canvas is a VSCode extension that parses TypeScript, JavaScript, and Python source files, detects Domain-Driven Design roles, and visualises artifacts on an interactive React Flow canvas.

**The core problem:** the current tool is _read-only_. It imports code and visualises it, but cannot design, generate, or write back models. To serve as a genuine class and DTO modelling workstation, 14 features must be built across four phases.

### Technology stack

| Layer | Technology |
|---|---|
| Extension host | TypeScript, VSCode Extension API |
| UI canvas | React 18, `@xyflow/react` (React Flow v12) |
| State | Zustand 5 |
| Parsers | TypeScript Compiler API, Python `ast` module |
| Build | esbuild (extension + webview bundles) |

---

## Dependency Order

```
FEAT-12 → FEAT-01 → FEAT-05
                  → FEAT-02 → FEAT-10 → FEAT-03
                                       → FEAT-04
                                       → FEAT-06
                           → FEAT-07
                  → FEAT-09 → FEAT-08
                            → FEAT-13
                            → FEAT-14
FEAT-11 — independent
```

---

## Phase 1 — Foundation

> **Weeks 1–3** | Goal: extend the type model, parsers, and canvas edges so every downstream feature has a complete data foundation.

---

### FEAT-12 — Parser Enhancements

**Priority:** Core MVP · **Depends on:** none · **Required by:** FEAT-01

#### Problem

`TsParser.ts` visits only `ClassDeclaration` nodes. It does not extract interfaces, enums, field-level decorators, or generics. `ast_parse.py` does not detect Python enums, abstract methods, or dataclasses.

#### What it does

- **TypeScript parser** (`src/parser/TsParser.ts`): visits `InterfaceDeclaration`, `EnumDeclaration`, and `TypeAliasDeclaration` in addition to classes. Extracts `typeParameters` → `genericParams[]`, `heritageClauses` with `ImplementsKeyword` → `implementsInterfaces[]`, the `AbstractKeyword` modifier on classes. Per-field: `ts.getDecorators()`, `ReadonlyKeyword`, `StaticKeyword`, and `initializer` text → `defaultValue`. Per-method: `AsyncKeyword`, `AbstractKeyword`, `StaticKeyword`, `OverrideKeyword`, and `typeParameters` (method-level generics).
- **Python parser** (`src/parser/scripts/ast_parse.py`): detects `enum.Enum` subclasses → `is_enum`; detects `ABC`/`ABCMeta` base and `@abstractmethod` → `is_abstract`; detects `@dataclass`; extracts `Generic[T]` base classes → `generic_params`; detects `Protocol` subclasses → `is_interface`; adds `is_static`, `is_async`, `is_override`, `decorators` to each method output; adds `decorators`, `validationRules`, `isReadonly`, `isStatic` to each field output.
- **ID collision fix** (`src/parser/index.ts`): `makeId` changes from `className` to `${className}@${relativePath}` to prevent cross-file collisions.

#### Acceptance criteria

| Scenario | Expected |
|---|---|
| `interface IRepository<T>` | `isInterface=true`, `genericParams=['T']` |
| `abstract class X<TId> extends Base<TId>` | `isAbstract=true`, `genericParams=['TId']`, `baseClasses=['Base<TId>']` |
| `enum OrderStatus { Pending, Confirmed }` | `isEnum=true`, `enumValues=['Pending','Confirmed']` |
| Python `class PaymentMethod(Enum)` | `isEnum=true` |
| Python `@staticmethod def create()` | `isStatic=true` on the method |
| Python `@dataclass class CreateOrderDto` | `isDataclass=true`, `decorators=['dataclass']` |

#### Technical notes

- `ts.forEachChild` is widened from class-only to also call `ts.isInterfaceDeclaration` and `ts.isEnumDeclaration`.
- Field decorators are accessed via `ts.getDecorators(member)` on each `PropertyDeclaration`.
- `OverrideKeyword` requires TypeScript ≥ 4.3 — already satisfied by the project's TS version.
- Python `Generic[T, V]` is detected via a regex match on `ast.unparse(base)`.

#### Files changed

- `src/parser/TsParser.ts`
- `src/parser/scripts/ast_parse.py`
- `src/parser/PythonParser.ts` — updated `PyClass` interface
- `src/parser/index.ts` — `makeId` fix

---

### FEAT-01 — Extended Type Model

**Priority:** Core MVP · **Depends on:** FEAT-12 · **Blocks:** all other features

#### Problem

`DddField`, `DddMethod`, and `DddArtifact` model only the simplest class shape. Generic types, abstract classes, interfaces, enums, field decorators, and validation rules are invisible to the tool — which blocks every downstream feature from code generation to schema export.

#### What it does

Expands every core type definition in `src/types/index.ts`:

**`DddRole`** adds `'Interface'` and `'Enum'`.

**`RelationshipType`** (new union):
```
'inheritance' | 'realization' | 'composition' | 'aggregation' |
'dependency' | 'association' | 'maps-to' | 'uses' | 'emits' | 'handles'
```

**`ValidationRule`** (new interface):
```typescript
{ decorator: string; args?: string[]; message?: string }
```

**`DddField`** gains:

| New field | Type | Description |
|---|---|---|
| `isReadonly` | `boolean` | `readonly` modifier |
| `isStatic` | `boolean` | `static` modifier |
| `decorators` | `string[]` | raw decorator names on the field |
| `validationRules` | `ValidationRule[]` | parsed `class-validator` rules |
| `defaultValue` | `string?` | initialiser expression text |
| `genericArgs` | `string[]?` | resolved generic arguments of the field type |

**`DddMethod`** gains:

| New field | Type | Description |
|---|---|---|
| `isAbstract` | `boolean` | `abstract` modifier |
| `isStatic` | `boolean` | `static` modifier |
| `isAsync` | `boolean` | `async` modifier |
| `isOverride` | `boolean` | `override` modifier |
| `genericParams` | `string[]` | method-level type parameters |
| `decorators` | `string[]` | raw decorator names on the method |

**`DddArtifact`** gains:

| New field | Type | Description |
|---|---|---|
| `isAbstract` | `boolean` | abstract class flag |
| `isInterface` | `boolean` | interface flag |
| `isEnum` | `boolean` | enum flag |
| `genericParams` | `string[]` | class-level type parameters |
| `implementsInterfaces` | `string[]` | names from `implements` clause |
| `enumValues` | `string[]` | member names (enums only) |
| `module` | `string?` | bounded context / module name |
| `dtoKind` | `'request'\|'response'\|'event'\|'generic'?` | DTO classification |

**`CanvasEdgeData`** (new interface, stored in `CanvasEdge.data`):
```typescript
{ relationshipType?: RelationshipType; cardinality?: { source?: string; target?: string }; navigability?: 'unidirectional' | 'bidirectional' }
```

**`CanvasState.version`** bumps from `1` to `1 | 2`. `CanvasPersistence.load()` runs `migrateV1toV2()` automatically for existing files, back-filling all new fields with safe defaults.

**`DddRoleDetector`** now checks `isInterface`/`isEnum` flags _before_ any heuristic — they take unconditional precedence.

**`buildRelationships`** in `parser/index.ts` now emits typed relationships:
- `baseClasses` → `inheritance`
- `implementsInterfaces` → `realization`
- field types → `composition`
- method return types → `dependency`
- imports → `uses`

#### Acceptance criteria

| Scenario | Expected |
|---|---|
| `abstract class X<TId> implements IFoo` | `isAbstract=true`, `genericParams=['TId']`, `implementsInterfaces=['IFoo']` |
| `enum OrderStatus { Pending }` | `role='Enum'`, `enumValues=['Pending']` |
| `interface IRepo<T>` | `role='Interface'`, `isInterface=true`, `genericParams=['T']` |
| v1 canvas JSON loaded at runtime | Returns valid `CanvasState` v2 with no errors |
| Field `@IsEmail() email: string` | `decorators=['IsEmail']`, `validationRules=[]` (populated in FEAT-02) |

#### Files changed

- `src/types/index.ts`
- `src/parser/DddRoleDetector.ts`
- `src/parser/index.ts`
- `src/canvas/CanvasPersistence.ts`
- `src/webview/store/canvasStore.ts` — `addNodeFromArtifact`, `updateArtifact`, `getSnapshot` updated
- `src/webview/components/DddNode.tsx` — new `EMPTY_FIELD`/`EMPTY_METHOD` constants, Interface/Enum badge classes
- `src/webview/components/CreateClassDialog.tsx` — `Interface`/`Enum` added to role list; `cleanFields`/`cleanMethods` produce complete objects

---

### FEAT-05 — Full UML Relationship Modeling

**Priority:** Core MVP · **Depends on:** FEAT-01

#### Problem

All canvas edges look identical — no visual distinction between inheritance, composition, dependency, or any other relationship. Mermaid export uses `..>` for every edge regardless of semantics.

#### What it does

- **`UmlEdge` component** (`src/webview/components/UmlEdge.tsx`): a custom ReactFlow edge that reads `data.relationshipType` and applies a distinct stroke style per type. Clicking the edge label opens an inline `<select>` to change the type without leaving the canvas.
- **SVG marker defs** (`UmlMarkerDefs` in `src/webview/App.tsx`): a hidden `<svg>` at the app root injects three reusable markers into the document: open triangle (`uml-open-tri`), open arrowhead (`uml-arrow-open`), and closed arrowhead (`uml-arrow-closed`). All edge paths reference them via `url(#id)`.
- **Visual styles per type:**

| Type | Stroke | Marker |
|---|---|---|
| `inheritance` | solid, width 2 | open triangle (`<\|--`) |
| `realization` | dashed `6 3`, width 1.5 | open triangle (`<\|..`) |
| `composition` | solid, width 1.5 | closed arrowhead |
| `aggregation` | solid, width 1.5 | closed arrowhead |
| `association` | solid, width 1.5 | closed arrowhead |
| `dependency` | dashed `4 3`, width 1 | open arrowhead |
| `uses / emits / handles / maps-to` | dashed `4 3`, width 1 | open arrowhead |

- **Default on connect:** `onConnect` in the Zustand store creates every new edge with `data.relationshipType: 'dependency'` — users change it by clicking the label.
- **Mermaid exporter updated:** full `RelationshipType → Mermaid arrow` mapping; `<<interface>>`, `<<abstract>>`, `<<enumeration>>` stereotypes; generic syntax `class X~T~`; auto-renders `inheritance` and `realization` from `baseClasses`/`implementsInterfaces` (not from canvas edges, to avoid duplication).
- **`updateEdgeData` store action:** allows the edge component to write `relationshipType` back to the Zustand store.

#### Acceptance criteria

| Scenario | Expected |
|---|---|
| Drawing a new connection | Edge created with `dependency` type and dashed stroke |
| Clicking the edge label | Inline `<select>` appears with all 10 relationship types |
| Changing type to `inheritance` | Stroke becomes solid, width 2, open-triangle marker |
| Mermaid export of a `composition` edge | `ClassA *-- ClassB` |
| Mermaid export of an `aggregation` edge | `ClassA o-- ClassB` |
| Parsing `class X extends Y` | Canvas edge with `inheritance` rendered between X and Y |

#### Files changed

- `src/webview/components/UmlEdge.tsx` (new)
- `src/webview/App.tsx` — `UmlMarkerDefs`, `edgeTypes`, `defaultEdgeOptions`
- `src/webview/store/canvasStore.ts` — `updateEdgeData`, `onConnect` with typed edge
- `src/export/MermaidExporter.ts`
- `media/canvas.css` — `.uml-edge-label`, `.uml-edge-select`, `.ddd-node--abstract`, `.badge-interface`, `.badge-enum`

---

## Phase 2 — Modeling Core

> **Weeks 4–6** | Goal: add DTO-specific semantics, a code preview panel, and the code generation engine.

---

### FEAT-02 — DTO-Specific Modeling

**Priority:** Core MVP · **Depends on:** FEAT-01

#### Problem

The `Dto` role is a plain label with no DTO-specific semantics: no validation decorators, no request/response classification, no serialisation hints.

#### What it does

- Populates `DddField.validationRules[]` by parsing `class-validator` decorators from source files (`@IsString`, `@IsEmail`, `@Min`, `@Max`, `@IsOptional`, etc.). Each rule includes decorator name, arguments, and optional message.
- Populates `DddField.serializationHint` from `class-transformer` decorators (`@Expose`, `@Exclude`, `@Transform`).
- Adds `DddArtifact.dtoKind` detection: name suffix `Request` → `request`, `Response` → `response`, `Event` → `event`.
- **Create Class Dialog** gains a "DTO Kind" dropdown when role is `Dto`, `Command`, or `Query`.
- **DddNode** renders validation rules as small inline chips (e.g. `@IsEmail`) next to each field on DTO nodes.
- Auto-creates a `maps-to` canvas edge when a request/response DTO pair is linked via "Pair with" selector.
- **Markdown exporter** gains a "Validation Rules" column in the fields table for Dto-role artifacts.

#### Acceptance criteria

| Scenario | Expected |
|---|---|
| `@IsEmail() email: string` on a DTO | `validationRules: [{ decorator: 'IsEmail' }]` |
| `@Min(0) @Max(100) score: number` | `validationRules: [{ decorator: 'Min', args: ['0'] }, { decorator: 'Max', args: ['100'] }]` |
| Canvas renders a DTO node | `@IsEmail` chip shown inline next to the `email` field |
| Markdown export | Fields table includes `| email | string | No | @IsEmail |` |
| `CreateOrderRequest` parsed | `dtoKind: 'request'` |

#### Files changed

- `src/types/index.ts` — `ValidationRule`, `serializationHint` on `DddField`
- `src/parser/TsParser.ts` — field-level decorator → `validationRules` conversion
- `src/webview/components/DddNode.tsx` — validation chips
- `src/webview/components/CreateClassDialog.tsx` — DTO Kind selector
- `src/export/MarkdownExporter.ts`

---

### FEAT-10 — Code Preview Panel

**Priority:** Core MVP · **Depends on:** none · **Required by:** FEAT-03, FEAT-06

#### Problem

Code generation without a preview step is dangerous. Users must be able to see exactly what will be written to disk before committing.

#### What it does

- **`CodePreviewPanel` component**: a slide-up drawer occupying the bottom ~40% of the canvas. Rendered above the ReactFlow canvas via absolute positioning.
- One tab per generated artifact; tabs show the artifact class name and language.
- Each tab contains: a monospaced, syntax-highlighted `<pre>` block (minimal regex tokeniser — keywords, decorators, strings, comments — no Monaco dependency), an editable target file path input, and a "Copy" button.
- **"Apply"** sends `{ type: 'APPLY_CODE'; artifactId; targetPath; code }` to the extension host, which writes the file via `vscode.workspace.fs.writeFile` and opens it in the editor.
- **"Apply All"** processes all pending tabs sequentially.
- Dismissable at any time without writing any files.
- Zustand store gains `codePreviewItems: CodePreviewItem[]` and `setCodePreview` / `clearCodePreview` actions.
- `CodePreviewItem = { artifactId, code, language, targetPath, status: 'pending' | 'applied' | 'error' }`.
- Extension sends `{ type: 'CODE_PREVIEW'; items: CodePreviewItem[] }` to populate the panel.

#### Acceptance criteria

| Scenario | Expected |
|---|---|
| Code generation triggered | Panel slides up within 500 ms |
| User edits target path and clicks Apply | File written to edited path, not default |
| Panel closed without clicking Apply | No files written to disk |
| Multiple artifacts generated | Multiple tabs, each independently applicable |

#### Files changed

- `src/webview/components/CodePreviewPanel.tsx` (new)
- `src/webview/store/canvasStore.ts` — `codePreviewItems`, `setCodePreview`
- `src/webview/App.tsx` — panel rendered in layout
- `src/types/index.ts` — `CodePreviewItem`, new message variants
- `src/canvas/CanvasManager.ts` — `APPLY_CODE` handler

---

### FEAT-03 — Code Generation Engine

**Priority:** Core MVP · **Depends on:** FEAT-01, FEAT-02, FEAT-10

#### Problem

The largest single gap: the tool cannot materialise canvas designs into source files. Users who design classes on the canvas have no path to actual code.

#### What it does

- **`TypeScriptGenerator.ts`** (`src/codegen/`): emits well-formed `.ts` source from any `DddArtifact`:
  - Class, interface, enum, abstract class declarations
  - Generic type parameters on class and method signatures
  - Field decorators (`@IsString()`, `@ApiProperty()`, etc.) as configured
  - Method bodies as `// TODO: implement` stubs
  - Auto-derived import block from field types, return types, and decorator packages via a `DECORATOR_IMPORT_MAP` record
- **`PythonGenerator.ts`**: emits `.py` in three styles:
  - `plain` — standard class with `__init__` and type annotations
  - `dataclass` — `@dataclass` with annotated fields
  - `pydantic` — `BaseModel` subclass with validators
- **`GeneratorConfig`** type: `{ framework: 'none' | 'nestjs' | 'express'; pythonStyle: 'plain' | 'dataclass' | 'pydantic'; addValidationDecorators: boolean; addApiDecorators: boolean; addSwaggerAnnotations: boolean }` — persisted to `__spec/ddd.config.json` under a `codegen` key.
- **Node right-click context menu** gains "Generate Code" and "Preview Code" actions.
- **Message flow:** webview sends `{ type: 'GENERATE_CODE'; artifactId; generatorConfig }` → `CanvasManager` calls the generator → sends `{ type: 'CODE_PREVIEW'; items }` back → `CodePreviewPanel` opens.
- If the target file already exists, the user is prompted to overwrite or cancel before writing.

#### Acceptance criteria

| Scenario | Expected |
|---|---|
| Design `CreateOrderDto` with `@IsEmail email`, click "Generate Code" | Valid NestJS DTO with `@IsEmail()`, `@ApiProperty()`, correct `class-validator` import |
| Click "Apply" | File written to `src/order/dto/CreateOrderDto.ts`, opened in editor |
| Generate Python Pydantic model | Valid `BaseModel` subclass with field validators |
| Target file already exists | Prompt shown: "Overwrite / Cancel" |
| `addSwaggerAnnotations: false` | `@ApiProperty()` not included in output |

#### Files changed

- `src/codegen/TypeScriptGenerator.ts` (new)
- `src/codegen/PythonGenerator.ts` (new)
- `src/codegen/DecoratorImportMap.ts` (new)
- `src/types/index.ts` — `GeneratorConfig`, new message variants
- `src/canvas/CanvasManager.ts` — `GENERATE_CODE`, `APPLY_CODE` handlers
- `src/config/ConfigManager.ts` — `codegen` config section
- `src/webview/components/DddNode.tsx` — right-click context menu

---

## Phase 3 — Sync & Collaboration

> **Weeks 7–9** | Goal: make changes flow in both directions between canvas and source files, generate mappers, and add module grouping.

---

### FEAT-04 — Bidirectional Sync

**Priority:** Core MVP · **Depends on:** FEAT-01, FEAT-03

#### Problem

Inbound sync (code changes → canvas) partially works but does not reconcile the new fields added in FEAT-01. Outbound sync (canvas changes → code) does not exist at all.

#### What it does

**Inbound (code → canvas):**
- Extends the `ARTIFACT_UPDATED` handler to reconcile `isAbstract`, `genericParams`, `implementsInterfaces`, `module`, and all new field/method properties.
- When a watched source file is deleted, marks corresponding canvas nodes with `syncStatus: 'stale'` — shown as a warning border on the node.

**Outbound (canvas → code):**
- Nodes linked to a real source file (`filePath` is not a `manual-` prefix) show a **"Sync to File"** button when their data diverges from disk.
- Clicking "Sync to File" sends `{ type: 'SYNC_TO_FILE'; artifactId; artifact }` to `src/sync/CodeSyncer.ts`.
- `CodeSyncer` reads the original source file, applies field-level transforms using the TypeScript compiler's `ts.factory` API (add field, remove field, rename field, change field type), and emits the patched file text.
- A VSCode diff editor (`vscode.diff`) shows the before/after diff; the user confirms before writing.
- `CanvasNodeData.syncStatus: 'synced' | 'local-ahead' | 'file-ahead' | 'stale'` tracks state visually.
- Canvas toolbar "Sync All" button processes all `local-ahead` nodes at once.
- Manual nodes show **"Generate & Link"** instead of "Sync to File".

#### Acceptance criteria

| Scenario | Expected |
|---|---|
| Rename field on canvas → "Sync to File" | Diff editor shows exactly the field rename |
| User confirms sync | File updated, `syncStatus` returns to `synced` |
| Source file deleted | Canvas node shows stale indicator within 1 s |
| Manual node | Shows "Generate & Link", not "Sync to File" |

#### Technical notes

- MVP scope: add field, remove field, rename field, change field type. Method body changes are out of scope.
- `ts.visitEachChild` with a `PropertyDeclaration` visitor + `ts.createPrinter` for output.
- Temp file for diff: `vscode.Uri.parse('untitled:...')` for the before state.

#### Files changed

- `src/sync/CodeSyncer.ts` (new)
- `src/canvas/CanvasManager.ts` — `SYNC_TO_FILE` handler
- `src/types/index.ts` — `syncStatus`, new message variants
- `src/webview/components/DddNode.tsx` — sync status indicator, "Sync to File" button
- `src/webview/store/canvasStore.ts` — `syncStatus` on node data

---

### FEAT-06 — Mapper / Transformer Generation

**Priority:** High Value · **Depends on:** FEAT-03, FEAT-05

#### Problem

Entity↔DTO mappers are purely mechanical. Every bounded context needs them; they're always the same pattern. The canvas holds exactly the information needed to auto-generate them.

#### What it does

- A **"Generate Mapper"** action appears in the right-click context menu of any `maps-to` canvas edge.
- **`TypeScriptMapperGenerator.ts`** emits a mapper class with:
  - `static toDto(entity: EntityType): DtoType` — maps entity fields to DTO fields
  - `static fromDto(dto: DtoType): EntityType` — inverse (skipped if entity has a private constructor pattern)
  - Field matching algorithm (in priority order): exact name match → camel-case suffix match (`Order.id` ↔ `OrderDto.orderId`) → type-compatible assignment → `// TODO: map ${fieldName}` for unresolved fields
  - Recursive mapping for nested types that also have a `maps-to` edge on canvas
- **NestJS variant**: emits an `@Injectable()` service instead of a static class.
- **`PythonMapperGenerator.ts`**: follows the same algorithm for Python output.
- The generated mapper is shown in the `CodePreviewPanel` before applying.
- "Regenerate Mapper" re-runs generation and diffs against the current file content.

#### Acceptance criteria

| Scenario | Expected |
|---|---|
| `Order.id` ↔ `OrderDto.orderId` | Matched by suffix — no `// TODO` comment |
| Fully matched fields | Generated mapper compiles without TS errors |
| Nested mapped type | Recursive mapper call emitted inline |
| Python mapper | Valid Python function with field assignments |

#### Files changed

- `src/codegen/TypeScriptMapperGenerator.ts` (new)
- `src/codegen/PythonMapperGenerator.ts` (new)
- `src/canvas/CanvasManager.ts` — `GENERATE_MAPPER` handler
- `src/types/index.ts` — new message variant
- `src/webview/components/UmlEdge.tsx` — edge context menu

---

### FEAT-09 — Module / Bounded Context Visual Grouping

**Priority:** High Value · **Depends on:** FEAT-01

#### Problem

Large canvases with dozens of classes have no way to visually delineate bounded contexts or modules — everything is a flat soup of nodes.

#### What it does

- **`moduleFrame` node type**: resizable rectangular container with a title, configurable border color, and translucent background fill. ReactFlow's native `parentId` mechanism is used for containment.
- `CanvasState` gains `modules: CanvasModule[]` where `CanvasModule = { id; name; color; nodeIds[] }`.
- Dragging a node into a frame assigns it to that module (ReactFlow `onNodeDrag` + bounding-box hit test). Dragging out removes it.
- **"Create Module"** toolbar button opens a dialog for name and color.
- Double-clicking the frame header opens an inline `<input type="color">` color picker.
- Module membership propagates to `DddArtifact.module` during code generation and sync.
- **Mermaid export** wraps module members in `namespace X { ... }` (Mermaid v10+ classDiagram).
- **`.ctx.md` export** adds a module-level section header.
- **Sidebar explorer** gains a "Group by Module" view mode.
- Deleting a frame removes the grouping without deleting member nodes.

#### Acceptance criteria

| Scenario | Expected |
|---|---|
| Create "Order Context" frame, drag 3 nodes in | All 3 shown inside colored frame |
| Move node out of frame | Node removed from module |
| Mermaid export | `namespace OrderContext { class Order ... }` |
| Save and reload canvas | All module assignments preserved |

#### Files changed

- `src/webview/components/ModuleFrame.tsx` (new)
- `src/webview/store/canvasStore.ts` — `modules[]`, `createModule`, `assignToModule`
- `src/types/index.ts` — `CanvasModule`, `moduleFrame` node type
- `src/webview/App.tsx` — `nodeTypes` registration, "Create Module" button
- `src/canvas/CanvasPersistence.ts` — `modules` in save/load
- `src/export/MermaidExporter.ts` — `namespace` wrapping
- `src/export/CtxExporter.ts` — module sections
- `src/sidebar/ComponentExplorerProvider.ts` — "Group by Module" mode

---

## Phase 4 — Export & Polish

> **Weeks 10–12** | Goal: add machine-readable schema exports, a template library, enhanced exporters, sidebar improvements, and canvas UX polish.

---

### FEAT-07 — Schema Export (OpenAPI, JSON Schema, Zod, Prisma)

**Priority:** High Value · **Depends on:** FEAT-01, FEAT-02

#### Problem

The three existing exporters (Mermaid, Markdown, `.ctx.md`) target documentation consumers. Developers building APIs and data layers need machine-readable schemas they can plug directly into their toolchain.

#### What it does

Four new exporters under `src/export/`:

**OpenAPI 3.1 YAML**
- Emits `components/schemas` entries for all `Dto`-role nodes on the active canvas.
- `required` array derived from non-optional fields.
- `format` hints from validator decorators: `@IsEmail → format: email`, `@IsUUID → format: uuid`, `@IsUrl → format: uri`.
- DTOs grouped under `tags` by `module` when modules exist.
- Output: `__spec/exports/<canvasName>/<canvasName>.openapi.yaml`

**JSON Schema Draft-07**
- One standalone file per class.
- `$schema`, `type: object`, `properties`, `required` array.
- Output: `__spec/exports/<canvasName>/schemas/*.json`

**Zod (TypeScript)**
- Emits `z.object({ ... })` with chained validator chain derived from `validationRules`:
  - `@IsString` → `z.string()`
  - `@IsEmail` → `z.string().email()`
  - `@IsInt` → `z.number().int()`
  - `@Min(n)` → `.min(n)`, `@Max(n)` → `.max(n)`
  - `@IsOptional` → `.optional()`
- Output: `__spec/exports/<canvasName>/<canvasName>.zod.ts`

**Prisma Schema**
- `model` blocks for `Entity`-role nodes; `enum` blocks for `Enum`-role nodes.
- TypeScript → Prisma scalar mapping: `string → String`, `number → Int`, `boolean → Boolean`, `Date → DateTime`.
- `@PrimaryKey` decorator hint → `@id` Prisma attribute.
- Output: `__spec/exports/<canvasName>/<canvasName>.prisma`

New toolbar buttons: "Export → OpenAPI", "Export → Zod", "Export → Prisma", "Export → JSON Schema".

#### Acceptance criteria

| Scenario | Expected |
|---|---|
| `@IsEmail() email: string`, `@IsOptional() @IsInt() age?: number` → Zod | `z.object({ email: z.string().email(), age: z.number().int().optional() })` |
| Same DTO → OpenAPI | `email: { type: string, format: email }`, `age` absent from `required` |
| Entity with `status: OrderStatus` (Enum on canvas) → Prisma | `model Order { status OrderStatus }` + `enum OrderStatus { ... }` |

#### Files changed

- `src/export/OpenApiExporter.ts` (new)
- `src/export/JsonSchemaExporter.ts` (new)
- `src/export/ZodExporter.ts` (new)
- `src/export/PrismaExporter.ts` (new)
- `src/export/ExportManager.ts` — route new format variants
- `src/types/index.ts` — extended `WebToExtMsg` export format union
- `src/webview/App.tsx` — new export buttons

---

### FEAT-08 — Template Library

**Priority:** High Value · **Depends on:** FEAT-01, FEAT-05

#### Problem

Even experienced users must create every node individually for well-known architectural patterns like NestJS CRUD modules or CQRS handlers — repetitive, error-prone manual work.

#### What it does

- **"Templates"** toolbar button opens a template browser panel (card grid, grouped by category).
- **Built-in templates (MVP):**

| Template | Category | Nodes created |
|---|---|---|
| NestJS CRUD Module | NestJS | `Create{X}Dto`, `Update{X}Dto`, `{X}ResponseDto`, `{X}Service`, `{X}Repository` |
| CQRS Command | CQRS | `Create{X}Command`, `Create{X}CommandHandler` |
| CQRS Query | CQRS | `Get{X}Query`, `Get{X}QueryHandler`, `{X}Dto` |
| Entity + Repository | Domain | `{X}`, `I{X}Repository`, `{X}Repository` |
| Value Object | Domain | `{X}` (ValueObject) |
| Domain Event | Domain | `{X}CreatedEvent`, handler stub |

- Each template is parameterised by a root name `X` entered before instantiation.
- `TemplateDefinition = { name; category; description; nodes: TemplateNodeDef[]; edges: TemplateEdgeDef[] }`.
- Built-ins are a `const` array in `src/codegen/templates/builtins.ts`.
- **"Save Selection as Template"**: select 2+ nodes → right-click → "Save as Template" → saves to `__spec/templates/<name>.template.json`.
- Custom templates appear in the browser alongside built-ins; a file watcher keeps the list live.
- Nodes are placed in a tidy grid centred on the current viewport.

#### Acceptance criteria

| Scenario | Expected |
|---|---|
| Apply "NestJS CRUD Module" with `X=Order` | 5 correctly-named nodes with edges in < 2 s |
| Save 3 selected nodes as template | Appears in browser, re-applying recreates the structure |
| `Create${X}Dto` with `X=Product` | Node named `CreateProductDto` |

#### Files changed

- `src/codegen/templates/builtins.ts` (new)
- `src/codegen/templates/TemplateEngine.ts` (new)
- `src/webview/components/TemplateBrowser.tsx` (new)
- `src/types/index.ts` — `TemplateDefinition`, new message variants
- `src/canvas/CanvasManager.ts` — template apply handler
- `src/webview/App.tsx` — "Templates" button

---

### FEAT-13 — Enhanced Exporters

**Priority:** High Value · **Depends on:** FEAT-01, FEAT-02, FEAT-05

#### Problem

The existing Mermaid and Markdown exporters were designed for the original flat type model. With interfaces, enums, generics, abstract classes, and validation rules now present, the exporters produce incomplete output.

#### What it does

**`MermaidExporter.ts`:**
- `<<interface>>` stereotype for Interface-role artifacts.
- `<<enumeration>>` + member list for Enum-role artifacts.
- `<<abstract>>` for abstract classes.
- Generic parameters in class names: `class OrderRepository~T~` (Mermaid generic syntax).
- `<|--` from `baseClasses` (inheritance); `<|..` from `implementsInterfaces` (realization) — auto-rendered from artifact data, not requiring canvas edges.
- Full `RelationshipType → Mermaid arrow` mapping for canvas edges.
- `namespace X { }` wrapping when modules are present (Mermaid v10+).

**`MarkdownExporter.ts`:**
- "Validation Rules" column in the fields table for `Dto`/`Command`/`Query`-role artifacts.
- "Implements" row for artifacts with `implementsInterfaces`.
- "Generic Parameters" row for generic classes/interfaces.
- Sections by `dtoKind` (Request / Response / Event / Generic) within DTO sections.

**`CtxExporter.ts`:**
- Grouped sections by `module` when modules are present.

#### Acceptance criteria

| Scenario | Expected |
|---|---|
| `abstract class X~TId~ extends Base~TId~` | `class X~TId~ { <<abstract>> }` + `Base~TId~ <\|-- X~TId~` |
| DTO field with `@IsEmail` | Markdown table includes `\| email \| string \| No \| @IsEmail \|` |
| Interface `IRepo<T>` | `class IRepo~T~ { <<interface>> }` |
| Enum `OrderStatus` | `class OrderStatus { <<enumeration>> Pending Confirmed }` |

#### Files changed

- `src/export/MermaidExporter.ts`
- `src/export/MarkdownExporter.ts`
- `src/export/CtxExporter.ts`

---

### FEAT-14 — Sidebar Explorer Enhancements

**Priority:** Enhancement · **Depends on:** FEAT-01, FEAT-09

#### Problem

The sidebar only groups artifacts by file path. With modules, DDD roles, and dozens of artifacts, users need more navigation options and richer context per item.

#### What it does

- **Three grouping modes** (toggle at sidebar top): "By File" (current), "By Role", "By Module".
- **"By Role"** groups: `Aggregates & Entities`, `Value Objects`, `DTOs / Commands / Queries`, `Repositories & Services`, `Events`, `Interfaces & Enums`, `Unknown`.
- **"By Module"** groups by `DddArtifact.module`; artifacts without a module go under `(unassigned)`.
- **Filter input** below the toggle — case-insensitive, filters displayed artifacts by name.
- **Tree item tooltip**: role, file path, field count, method count.
- **Right-click context menu**: "Add to Active Canvas", "Open File", "Preview Code", "Copy Class Name".
- **Canvas membership badge**: shows how many of a file/group's artifacts are currently on the active canvas.
- Grouping mode persisted via `context.workspaceState`.

#### Acceptance criteria

| Scenario | Expected |
|---|---|
| Switch to "By Role" | All Entities under "Aggregates & Entities" group |
| Type "Order" in filter | Only artifacts matching "Order" shown |
| Right-click → "Copy Class Name" | Class name in system clipboard |

#### Files changed

- `src/sidebar/ComponentExplorerProvider.ts` — `buildGroups(mode)` replacing `buildFileGroups()`
- `src/sidebar/ArtifactTreeItem.ts` — tooltip, context menu items
- `src/extension.ts` — grouping mode command registration

---

### FEAT-11 — Canvas UX Improvements

**Priority:** High Value · **Depends on:** none (independent)

#### Problem

Beyond ReactFlow's defaults (drag, connect, zoom), there is no search, no alignment tools, no undo/redo, and no keyboard shortcuts. For canvases with 50+ nodes, this makes effective use impractical.

#### What it does

**Search / Filter**
- `Cmd/Ctrl+F` opens a search bar in the toolbar.
- Non-matching nodes fade to 30% opacity; matching nodes remain full opacity.
- Clears on `Escape`.

**Alignment toolbar**
- Appears when 2+ nodes are selected (rubber-band or `Shift+click`).
- Actions: Align Left, Align Center (H), Align Right, Align Top, Align Middle (V), Align Bottom, Distribute Horizontally, Distribute Vertically.
- Implementation: get bounding boxes via `useNodes()` filtered to `selected: true`; dispatch position-change mutations.

**Keyboard shortcuts**

| Key | Action |
|---|---|
| `Cmd/Ctrl+F` | Open search |
| `Cmd/Ctrl+D` | Duplicate selected node(s) |
| `Cmd/Ctrl+G` | Group selected nodes into a new module frame |
| `Cmd/Ctrl+Z` | Undo |
| `Cmd/Ctrl+Y` | Redo |
| `F2` | Rename selected node's class name |
| `Escape` | Clear selection / close dialogs |
| `Shift+F` | Fit viewport to selection |

**Undo / Redo**
- Zustand store gains `history: CanvasSnapshot[]` and `historyIndex: number`.
- Every mutation that sets `isDirty: true` pushes a snapshot of `{ nodes, edges }` to the history stack.
- Stack capped at 50 entries.

**MiniMap enhancements**
- MiniMap node colours match the role badge colours (e.g. purple for AggregateRoot, blue for Entity).

**Node collapse**
- Collapse button on the node header hides fields and methods sections, reducing the node to header-only.
- Collapsed state persisted in `CanvasNodeData.collapsed`.

#### Acceptance criteria

| Scenario | Expected |
|---|---|
| Type "Order" in search bar | Non-matching nodes at 30% opacity |
| Select 4 nodes → "Align Left" | All moved to leftmost node's X coordinate |
| `Cmd+Z` after a node move | Move undone |
| Collapse a node | Collapses to header; persists on save/load |
| `Shift+F` with 3 nodes selected | Viewport fits to those 3 nodes |

#### Files changed

- `src/webview/App.tsx` — search bar, alignment toolbar, keyboard handlers
- `src/webview/store/canvasStore.ts` — `history`, `historyIndex`, `undo`, `redo`, `collapsed`
- `src/webview/components/DddNode.tsx` — collapse button, collapsed render mode
- `media/canvas.css` — alignment toolbar, search input styles

---

## Implementation Phases Summary

| Phase | Weeks | Features | Key Outcome |
|---|---|---|---|
| 1 — Foundation | 1–3 | FEAT-12, FEAT-01, FEAT-05 | Type model complete; parsers extract all OOP constructs; UML edges on canvas |
| 2 — Modeling Core | 4–6 | FEAT-02, FEAT-10, FEAT-03 | DTO validation modeling; code generation from canvas; preview before write |
| 3 — Sync & Collaboration | 7–9 | FEAT-04, FEAT-06, FEAT-09 | Canvas↔code bidirectional; mapper generation; bounded-context grouping |
| 4 — Export & Polish | 10–12 | FEAT-07, FEAT-08, FEAT-13, FEAT-14, FEAT-11 | Machine-readable schemas; templates; full UX polish |

---

## Cross-Cutting Concerns

**Canvas versioning:** `CanvasPersistence.ts` applies sequential migrations (`migrateV1toV2`, `migrateV2toV3`, …) each time a canvas is loaded. Every migration is a pure function `(prev: any) => CanvasState`.

**Message bus discipline:** every new `WebToExtMsg` or `ExtToWebMsg` variant must be added to `src/types/index.ts` first. The discriminated union enforces at compile time that all variants are handled in `CanvasManager.handleMessage`.

**Bundle size:** code generation, sync, and schema export run entirely in the extension host process (no size constraints). Avoid adding Monaco, full YAML parsers, or large libraries to the webview bundle.

**Testing:** parsers, generators, and exporters are pure functions — unit-testable with fixture data. Canvas state migrations must be tested with v1 fixture JSON files. The existing `src/test/extension.test.ts` is the integration test entry point.
