DDD Canvas — Class & DTO Modeling Tool: Feature Specification
The Core Problem
The existing tool is read-only: it parses code and visualizes it but cannot design, generate, or write back models. 14 features are needed across 4 phases to complete it.

Phase 1 — Foundation (Weeks 1–3)
FEAT-12 — Parser Enhancements
Extends TsParser.ts and ast_parse.py to extract what the type model can't currently represent: interface declarations, enum declarations, field-level decorators (@IsEmail, @IsString), generic type parameters, abstract/static/readonly modifiers on fields and methods.

FEAT-01 — Extended Type Model
The foundational change: expands every core type in src/types/index.ts. DddArtifact gains isAbstract, isInterface, isEnum, genericParams, implementsInterfaces, module, dtoKind. DddField gains decorators, validationRules, defaultValue, isReadonly, isStatic. DddMethod gains isAbstract, isAsync, isStatic. CanvasEdge gains relationshipType and cardinality. CanvasState bumps to v2 with a migration function.

FEAT-05 — Full UML Relationship Modeling
All canvas edges currently look identical. This adds a RelationshipType union (inheritance | realization | composition | aggregation | dependency | association | maps-to | uses | emits | handles), contextual popup when drawing connections, distinct SVG visuals per type (diamonds, open/closed triangles), cardinality labels on edges, and correct Mermaid arrow syntax per type.

Phase 2 — Modeling Core (Weeks 4–6)
FEAT-02 — DTO-Specific Modeling
Adds ValidationRule[] to DddField, populated from class-validator decorators. Adds dtoKind (request | response | event | generic) to artifacts. The Create Class Dialog gains a "DTO Kind" selector. Validation chips render inline next to fields in DddNode.tsx.

FEAT-10 — Code Preview Panel
A slide-up drawer in the webview with tabs per generated artifact. Uses a minimal regex tokenizer for syntax highlighting (no Monaco to keep bundle lean). Editable target path per tab, "Apply", "Apply All", "Copy" — dismissable without writing any files.

FEAT-03 — Code Generation Engine
The biggest gap. New src/codegen/TypeScriptGenerator.ts and src/codegen/PythonGenerator.ts produce valid source code from canvas designs. Supports NestJS/Express/plain framework targets, Pydantic/dataclass Python styles. GeneratorConfig persisted to ddd.config.json. Node right-click menu: "Generate Code", "Preview Code". "Apply" writes via vscode.workspace.fs.writeFile.

Phase 3 — Sync & Collaboration (Weeks 7–9)
FEAT-04 — Bidirectional Sync
Completes inbound sync (reconcile isAbstract, genericParams, stale node indicator when source file deleted). Adds outbound: a "Sync to File" button on nodes linked to real source files sends changes to src/sync/CodeSyncer.ts, which applies TS compiler factory transforms and opens a vscode.diff editor before writing. MVP scope: add/remove/rename field, change field type.

FEAT-06 — Mapper / Transformer Generation
"Generate Mapper" on maps-to edges in the context menu. TypeScriptMapperGenerator.ts emits toDto() + fromDto() with field matching by exact name, then camel-case suffix match (Order.id ↔ OrderDto.orderId), then // TODO for unresolved fields. Shown in Code Preview Panel before applying.

FEAT-09 — Module / Bounded Context Visual Grouping
New moduleFrame canvas node type (resizable, colored, titled container). Nodes dragged into a frame are assigned via ReactFlow parentId. Mermaid export wraps members in namespace X { }. Canvas state gains modules[]. "Create Module" toolbar button, color picker on double-click.

Phase 4 — Export & Polish (Weeks 10–12)
FEAT-07 — Schema Export (OpenAPI, JSON Schema, Zod, Prisma)
Four new exporters: OpenAPI 3.1 YAML (DTOs → components/schemas with format hints from validators), JSON Schema Draft-07 (per-class), Zod (z.object() with chained validators mapped from validationRules), Prisma (Entity → model, Enum → enum, TS primitives → Prisma scalars).

FEAT-08 — Template Library
"Templates" toolbar button opens a browser of pattern cards. Built-ins: NestJS CRUD Module, CQRS Command, CQRS Query, Entity+Repository Pair, Value Object, Domain Event. Parameterized by root name X. Custom templates saved via "Save Selection as Template" to __spec/templates/.

FEAT-13 — Enhanced Exporters
Updates Mermaid (<<interface>>, <<abstract>>, <<enumeration>>, generic syntax class X~T~, correct arrows from baseClasses/implementsInterfaces) and Markdown (validation rules column, DTO kind sections) to reflect the extended type model.

FEAT-14 — Sidebar Explorer Enhancements
Three grouping modes: By File (current), By Role, By Module. Filter input. Right-click context menu with "Add to Canvas", "Open File", "Copy Class Name". Canvas membership badge.

FEAT-11 — Canvas UX Improvements
Cmd+F search with node fade, alignment toolbar on multi-select, Cmd+Z/Y undo/redo with 50-entry history stack in Zustand, Cmd+D duplicate, F2 rename, node collapse to header-only, MiniMap with role colors.

Dependency Order Summary

FEAT-12 → FEAT-01 (types) → FEAT-05 (UML edges)
                           → FEAT-02 (DTO modeling) → FEAT-10 (preview) → FEAT-03 (codegen)
                                                                         → FEAT-04 (sync)
                                                                         → FEAT-06 (mappers)
                                                     → FEAT-07 (schema export)
                           → FEAT-09 (modules)      → FEAT-08 (templates)
                                                     → FEAT-13 (enhanced exporters)
                                                     → FEAT-14 (sidebar)
FEAT-11 (UX) — independent