# Code Quality Strategy

> **Project:** Design-Thoughts (`dev-canvas`) VSCode Extension
> **Stack:** TypeScript 5.9 + React 18 + Zustand 5 + @xyflow/react · Python 3 · esbuild
> **Last updated:** 2026-05-05
> **Status:** Living document — update when tooling or thresholds change

This document defines the non-negotiable quality bar for all contributions to `dev-canvas`. It is opinionated by design — follow it unless you have a written rationale for an exception. The goal is a codebase that stays maintainable as the full feature roadmap (see [FEATURES.md](FEATURES.md)) is delivered.

---

## Table of Contents

1. [Architecture of Quality](#1-architecture-of-quality)
2. [Code Review Process](#2-code-review-process)
3. [Quality Metrics](#3-quality-metrics)
4. [Tooling Recommendations](#4-tooling-recommendations)
5. [Implementation Roadmap](#5-implementation-roadmap)
6. [Pass/Fail Threshold Summary](#6-passfail-threshold-summary)
7. [Developer Quick Reference](#7-developer-quick-reference)

---

## 1. Architecture of Quality

This project has three distinct compile targets. Each requires its own quality lens because they run in different runtimes, have different security surfaces, and are bundled differently.

| Layer | Language | Config | Bundler output |
|---|---|---|---|
| Extension host | TypeScript | `tsconfig.json` (Node16, strict) | `out/extension.js` (CJS) |
| Webview | TypeScript + React JSX | `tsconfig.webview.json` (ESNext, bundler) | `out/webview/index.js` (IIFE) |
| Parser helper | Python 3 | `pyproject.toml` (to be created) | copied verbatim to `out/scripts/` |

**Extension host** (`src/extension.ts`, `src/canvas/`, `src/parser/`, `src/codegen/`, `src/export/`, `src/sidebar/`, `src/config/`) — bundled as CJS for Node16. The `vscode` API is external (not bundled). This layer includes the TypeScript Compiler API (`ts.createProgram`) used in `TsParser.ts`, which explains the ~9.5 MB dev bundle size. The `typescript` package must remain in `dependencies`, not `devDependencies`, since it is loaded at runtime for parsing.

**Webview** (`src/webview/**`) — bundled as an IIFE for the VS Code webview panel. Current dev size: ~1.5 MB. Target production gzip: ≤ 300 KB. No `vscode` API access; communication only via typed message passing.

**Python scripts** (`src/parser/scripts/ast_parse.py`) — invoked as a Node child process by `PythonParser.ts`. Not bundled. Must be independently testable and linted without running through Node.

---

## 2. Code Review Process

### 2.1 Branch and PR Model

- All work on feature branches: `feat/<slug>`, `fix/<slug>`, `chore/<slug>`, `refactor/<slug>`, `docs/<slug>`
- Direct pushes to `main` are blocked; every change goes through a PR
- PRs targeting a roadmap phase must reference the relevant feature identifier in the PR title (e.g., `feat: [FEAT-03] schema exporter`)

### 2.2 Review Stages

| Stage | Gate | Owner | Required? |
|---|---|---|---|
| **Automated CI** | Lint, type-check, tests, bundle-size assertion | GitHub Actions | Always — PR cannot merge if red |
| **Peer review** | Code walkthrough against checklist below | Any team member | 1 approval required |
| **Author self-check** | Author completes checklist before requesting review | PR author | Mandatory |

### 2.3 PR Checklist

Copy this into `.github/pull_request_template.md`:

```markdown
## Pre-merge checklist

### Automated gates (must all pass in CI)
- [ ] `npm run lint` exits 0 (zero ESLint errors)
- [ ] `npx tsc --noEmit -p tsconfig.json` exits 0
- [ ] `npx tsc --noEmit -p tsconfig.webview.json` exits 0
- [ ] `npm run format:check` exits 0
- [ ] `npm run test:unit` passes
- [ ] `npm run test:webview` passes
- [ ] `npm run lint:py` exits 0
- [ ] `npm run typecheck:py` exits 0
- [ ] Bundle size gate passes (webview ≤ 300 KB gzip in production build)

### Code quality
- [ ] No new `any` without a `// eslint-disable-next-line @typescript-eslint/no-explicit-any` comment explaining why
- [ ] New public functions and classes have TSDoc comments
- [ ] Cyclomatic complexity ≤ 10 per function (enforced by ESLint `complexity` rule)
- [ ] No file introduced exceeds 300 lines
- [ ] No new unreferenced exports (`npm run knip` clean)

### Architecture invariants
- [ ] No `vscode` imports in `src/webview/`
- [ ] No `window` / `document` access in `src/extension.ts`, `src/parser/`, `src/codegen/`, `src/export/`
- [ ] Webview ↔ extension communication only via typed `ExtToWebMsg` / `WebToExtMsg` union types
- [ ] Zustand store mutations go through named actions, not bare `set()` calls from components

### Testing
- [ ] New pure logic (parsers, exporters, generators) has unit tests
- [ ] New React components with non-trivial state have at least a render + interaction test
- [ ] Coverage delta: new code does not drop overall coverage below the current threshold

### Python
- [ ] `ast_parse.py` changes accompanied by a test in `src/parser/scripts/tests/`
- [ ] All functions have type annotations; mypy strict passes
```

### 2.4 Review SLA

| PR size | Review SLA |
|---|---|
| ≤ 100 lines changed | 1 business day |
| 101–400 lines | 2 business days |
| > 400 lines | Break it up; if truly unavoidable, 3 business days + prior notice |

### 2.5 Commit Message Convention

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```
feat: add Mermaid C4 context diagram export
fix: handle empty class body in ast_parse.py
chore: upgrade @xyflow/react to 12.7
refactor: split CanvasManager into load and save concerns
test: add DddRoleDetector branch coverage for value-object
docs: document code quality strategy
```

Enforced by `commitlint` + `husky` in Phase 3.

---

## 3. Quality Metrics

### 3.1 TypeScript / React

| Metric | Tool | Target | Gate level |
|---|---|---|---|
| Cyclomatic complexity | ESLint `complexity` rule | ≤ 10 per function | Error |
| Cognitive complexity | `eslint-plugin-sonarjs` | ≤ 15 per function | Warn (Ph2) → Error (Ph3) |
| Line coverage — overall | vitest `--coverage` (v8) | ≥ 80% | CI gate (Ph3) |
| Line coverage — `src/parser/`, `src/codegen/` | vitest `--coverage` (v8) | ≥ 90% | CI gate (Ph3) |
| Branch coverage — overall | vitest `--coverage` (v8) | ≥ 75% | CI gate (Ph3) |
| Code duplication | `jscpd` | ≤ 3% token duplication | Warn (Ph2) → Error (Ph3) |
| Webview bundle size (gzip, production) | esbuild metafile + CI assertion | ≤ 300 KB | CI gate (Ph1) |
| `any` usage | `@typescript-eslint/no-explicit-any` | 0 new without suppression comment | Error (Ph1) |
| Type-only imports | `@typescript-eslint/consistent-type-imports` | All type-only imports use `import type` | Error (Ph1) |
| Floating promises | `@typescript-eslint/no-floating-promises` | 0 violations | Error (Ph1) |
| Dead exports | `knip` | 0 unreferenced exports in `src/` | Warn (Ph2) → Error (Ph3) |

> **Note on bundle size:** The ~9.5 MB extension dev bundle is expected — it is dominated by the TypeScript Compiler API. Track the extension minified production size separately (informational only); the hard gate applies only to the webview IIFE.

### 3.2 Python

| Metric | Tool | Target | Gate level |
|---|---|---|---|
| Style + lint violations | ruff (E, W, F, C901, D, I rule sets) | 0 violations | Error (Ph1) |
| Type annotation completeness | mypy (`--strict`) | 0 errors | Error (Ph1) |
| Cyclomatic complexity | ruff C901 (`max-complexity = 10`) | ≤ 10 per function | Error (Ph1) |
| Test coverage — lines | pytest-cov | ≥ 85% for `ast_parse.py` | CI gate (Ph2) |
| Docstring presence | ruff D rules (google convention) | All public functions documented | Warn (Ph2) → Error (Ph3) |

### 3.3 Cross-Cutting

| Metric | Tool | Target | Notes |
|---|---|---|---|
| ESLint warnings (TS) | ESLint 9 | Tracked, not blocking | Review quarterly; convert to errors when density drops |
| Tech debt index | SonarCloud (Ph3) | A rating (≤ 5% debt ratio) | Optional dashboard |
| PR review turnaround | GitHub Insights | ≤ SLA from §2.4 | Manual review |
| Full CI pipeline time | GitHub Actions | ≤ 3 minutes | Informational; split jobs in parallel to keep under limit |

---

## 4. Tooling Recommendations

### 4.1 ESLint — Extend the Existing Flat Config

The current `eslint.config.mjs` has four rules and no React or complexity coverage. Add the following:

**Install:**
```bash
npm i -D eslint-plugin-react eslint-plugin-react-hooks eslint-plugin-sonarjs eslint-plugin-simple-import-sort
```

**Updated `eslint.config.mjs`:**
```js
import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactPlugin from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import sonarjs from 'eslint-plugin-sonarjs';
import simpleImportSort from 'eslint-plugin-simple-import-sort';
import prettierConfig from 'eslint-config-prettier'; // add in Phase 1

export default tseslint.config(
  { ignores: ['out/**', 'node_modules/**', 'scripts/**'] },

  // Extension host — TypeScript files
  {
    files: ['src/**/*.ts'],
    ignores: ['src/webview/**'],
    extends: [eslint.configs.recommended, ...tseslint.configs.recommended],
    plugins: { sonarjs, 'simple-import-sort': simpleImportSort },
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/naming-convention': [
        'warn',
        { selector: 'import', format: ['camelCase', 'PascalCase'] },
      ],
      curly: 'error',
      eqeqeq: 'error',
      'no-throw-literal': 'error',
      semi: 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': ['error', { prefer: 'type-imports' }],
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      complexity: ['error', 10],
      'sonarjs/cognitive-complexity': ['warn', 15],
      'sonarjs/no-duplicate-string': 'warn',
      'simple-import-sort/imports': 'error',
      'simple-import-sort/exports': 'error',
    },
  },

  // Webview — TypeScript + React JSX
  {
    files: ['src/webview/**/*.{ts,tsx}'],
    extends: [eslint.configs.recommended, ...tseslint.configs.recommended],
    plugins: {
      react: reactPlugin,
      'react-hooks': reactHooks,
      sonarjs,
      'simple-import-sort': simpleImportSort,
    },
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
        ecmaFeatures: { jsx: true },
      },
    },
    settings: { react: { version: '18' } },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'react/jsx-no-useless-fragment': 'warn',
      'react/display-name': 'warn',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': ['error', { prefer: 'type-imports' }],
      complexity: ['error', 10],
      'sonarjs/cognitive-complexity': ['warn', 15],
      'simple-import-sort/imports': 'error',
      'simple-import-sort/exports': 'error',
    },
  },

  prettierConfig, // must be last — disables formatting rules
);
```

### 4.2 Prettier — Formatter

**Rationale:** Prettier eliminates all style discussions in code review. It does not conflict with `typescript-eslint` when `eslint-config-prettier` is added as the last ESLint config entry (which disables ESLint formatting rules).

**Install:**
```bash
npm i -D prettier eslint-config-prettier
```

**`.prettierrc.json`:**
```json
{
  "semi": true,
  "singleQuote": true,
  "trailingComma": "es5",
  "printWidth": 100,
  "tabWidth": 2,
  "bracketSpacing": true,
  "arrowParens": "avoid",
  "endOfLine": "lf"
}
```

**`.prettierignore`:**
```
out/
node_modules/
*.canvas.json
```

**npm scripts to add to `package.json`:**
```json
"format": "prettier --write \"src/**/*.{ts,tsx}\"",
"format:check": "prettier --check \"src/**/*.{ts,tsx}\""
```

**One-time migration:** Run `npx prettier --write "src/**/*.{ts,tsx}"` as a standalone commit (title: `chore: apply prettier formatting`) before any other Phase 1 changes. This isolates the formatting diff.

### 4.3 Knip — Dead Code Detection

**Rationale:** As features are added and refactored, orphaned exports accumulate silently. Knip statically traces all entry points and reports unreachable exports.

**Install:**
```bash
npm i -D knip
```

**`knip.json`:**
```json
{
  "entry": ["src/extension.ts", "src/webview/index.tsx"],
  "project": ["src/**/*.{ts,tsx}"],
  "ignore": ["src/test/**", "scripts/**"],
  "ignoreDependencies": ["@types/vscode"]
}
```

**npm script:**
```json
"knip": "knip"
```

Phase 2: warning-only CI (`continue-on-error: true`). Phase 3: hard failure.

### 4.4 Vitest + @testing-library/react — Unit and Component Testing

**Rationale:** `vscode-test` launches a full Electron instance — too heavy for unit-testing pure logic. Vitest runs in Node/jsdom and is 10–50x faster, making TDD practical.

**Install:**
```bash
npm i -D vitest @vitest/coverage-v8 @testing-library/react @testing-library/user-event @testing-library/jest-dom jsdom @vitejs/plugin-react
```

**`vitest.config.ts`** (extension-side, Node environment):
```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.unit.test.ts'],
    exclude: ['src/test/**', 'src/webview/**'],
    coverage: {
      provider: 'v8',
      include: [
        'src/parser/**',
        'src/codegen/**',
        'src/export/**',
        'src/config/**',
      ],
      thresholds: { lines: 80, branches: 75, functions: 80 },
    },
  },
});
```

**`vitest.config.webview.ts`** (webview, jsdom environment):
```ts
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['src/webview/**/*.test.tsx'],
    setupFiles: ['src/webview/test/setup.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/webview/**'],
      thresholds: { lines: 70, branches: 65 },
    },
  },
});
```

**`src/webview/test/setup.ts`:**
```ts
import '@testing-library/jest-dom';
```

**Priority test targets** (implement in this order):

| File | Test type | Why first |
|---|---|---|
| `src/parser/DddRoleDetector.ts` | Unit | Pure function, covers all role branches, zero mocking needed |
| `src/export/MermaidExporter.ts` | Unit | Pure `toMermaid()`, fixture-based, high business value |
| `src/export/MarkdownExporter.ts` | Unit | Pure |
| `src/codegen/TypeScriptGenerator.ts` | Unit | Pure `generate()`, snapshot-friendly |
| `src/codegen/PythonGenerator.ts` | Unit | Pure |
| `src/webview/store/canvasStore.ts` | Unit | Zustand actions testable via `useCanvasStore.getState()` without render |
| `src/parser/TsParser.ts` | Unit | Mock `ts.createProgram` with fixture `.ts` strings |
| `src/webview/components/DddNode.tsx` | Component | Render + field editing interaction |

**npm scripts to add:**
```json
"test:unit": "vitest run --config vitest.config.ts",
"test:webview": "vitest run --config vitest.config.webview.ts",
"test:coverage": "vitest run --coverage --config vitest.config.ts",
"test:watch": "vitest --config vitest.config.ts"
```

Keep `"test": "vscode-test"` for full integration tests. Do not remove it.

### 4.5 Bundle Size Analysis

**Rationale:** The webview bundle will grow as new features land. Catching regressions in CI costs nothing.

**Add to `scripts/build.mjs`** (production build path only):
```js
if (isProduction) {
  webviewConfig.metafile = true;
  const result = await esbuild.build(webviewConfig);
  fs.writeFileSync('out/webview/metafile.json', JSON.stringify(result.metafile));
}
```

**CI assertion** (see §4.7):
```bash
GZIP_SIZE=$(gzip -c out/webview/index.js | wc -c)
echo "Webview gzip size: ${GZIP_SIZE} bytes"
test "$GZIP_SIZE" -le 307200
```

**Interactive analysis (local):**
```bash
npm i -D esbuild-bundle-analyzer
npx esbuild-bundle-analyzer out/webview/metafile.json
```

### 4.6 Python Tooling

#### 4.6.1 ruff — Linter and Formatter

**Rationale:** `ast_parse.py` currently has no linting. ruff replaces flake8 + isort + black in a single binary and is the community standard for new Python projects.

**`pyproject.toml`** (create at project root):
```toml
[tool.ruff]
target-version = "py311"
line-length = 100

[tool.ruff.lint]
select = ["E", "W", "F", "C901", "D", "I"]
ignore = ["D203", "D213"]

[tool.ruff.lint.mccabe]
max-complexity = 10

[tool.ruff.lint.pydocstyle]
convention = "google"

[tool.ruff.format]
quote-style = "double"
indent-style = "space"
```

**npm scripts:**
```json
"lint:py": "ruff check src/parser/scripts/",
"format:py": "ruff format src/parser/scripts/"
```

#### 4.6.2 mypy — Static Type Checking

**Rationale:** Several functions in `ast_parse.py` lack annotations. mypy strict surfaces these gaps before they reach production.

**Add to `pyproject.toml`:**
```toml
[tool.mypy]
python_version = "3.11"
strict = true
files = ["src/parser/scripts/"]
```

**npm script:**
```json
"typecheck:py": "mypy src/parser/scripts/"
```

#### 4.6.3 pytest + pytest-cov — Testing

**Install:**
```bash
pip install pytest pytest-cov
```

Or add to `pyproject.toml`:
```toml
[project.optional-dependencies]
dev = ["pytest", "pytest-cov", "mypy", "ruff"]
```

**Test location:** `src/parser/scripts/tests/test_ast_parse.py`

**Example test structure:**
```python
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))
from ast_parse import extract_classes


def test_extracts_simple_class():
    source = "class Order:\n    id: str\n    def place(self) -> None: ..."
    result = extract_classes(source, "order.py")
    assert result["classes"][0]["className"] == "Order"
    assert result["classes"][0]["fields"][0]["name"] == "id"


def test_detects_enum():
    source = (
        "from enum import Enum\n"
        "class Status(Enum):\n"
        "    ACTIVE = 'active'\n"
        "    INACTIVE = 'inactive'"
    )
    result = extract_classes(source, "status.py")
    cls = result["classes"][0]
    assert cls["isEnum"] is True
    assert "ACTIVE" in cls["enumValues"]


def test_detects_abstract_class():
    source = (
        "from abc import ABC, abstractmethod\n"
        "class Repository(ABC):\n"
        "    @abstractmethod\n"
        "    def find_by_id(self, id: str) -> None: ..."
    )
    result = extract_classes(source, "repo.py")
    assert result["classes"][0]["isAbstract"] is True
```

**npm script:**
```json
"test:py": "pytest src/parser/scripts/tests/ --cov=src/parser/scripts --cov-report=term-missing"
```

### 4.7 GitHub Actions CI/CD Workflow

Create `.github/workflows/ci.yml`:

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  quality:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '22'
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: TypeScript type-check (extension)
        run: npx tsc --noEmit -p tsconfig.json

      - name: TypeScript type-check (webview)
        run: npx tsc --noEmit -p tsconfig.webview.json

      - name: ESLint
        run: npm run lint

      - name: Prettier format check
        run: npm run format:check

      - name: Unit tests (extension-side)
        run: npm run test:unit

      - name: Unit tests (webview components)
        run: npm run test:webview

      - name: Coverage report
        run: npm run test:coverage

      - name: Knip — dead code check
        run: npm run knip
        continue-on-error: true  # Phase 2: warning only; set to false in Phase 3

      - name: Production build
        run: npm run vscode:prepublish

      - name: Bundle size gate (webview ≤ 300 KB gzip)
        run: |
          GZIP_SIZE=$(gzip -c out/webview/index.js | wc -c)
          echo "Webview gzip: ${GZIP_SIZE} bytes"
          test "$GZIP_SIZE" -le 307200

  python-quality:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Setup Python
        uses: actions/setup-python@v5
        with:
          python-version: '3.11'

      - name: Install Python dev dependencies
        run: pip install ruff mypy pytest pytest-cov

      - name: ruff lint
        run: ruff check src/parser/scripts/

      - name: ruff format check
        run: ruff format --check src/parser/scripts/

      - name: mypy type-check
        run: mypy src/parser/scripts/

      - name: pytest with coverage
        run: pytest src/parser/scripts/tests/ --cov=src/parser/scripts --cov-fail-under=85
```

### 4.8 Optional: SonarCloud (Phase 3)

Free for public repositories. Provides a persistent dashboard for tech debt trends, duplication, and security hotspots.

**`.sonarcloud.properties`:**
```properties
sonar.projectKey=dev-canvas
sonar.organization=<your-org>
sonar.sources=src
sonar.exclusions=src/test/**,out/**,node_modules/**
sonar.javascript.lcov.reportPaths=coverage/lcov.info
sonar.python.coverage.reportPaths=coverage-py.xml
sonar.coverage.exclusions=src/test/**,src/webview/test/**
```

Add a `SonarCloud Scan` step to `.github/workflows/ci.yml` after coverage runs. Set the Quality Gate to A on Reliability, Security, and Maintainability. Use as informational signal in Phase 2; block PRs in Phase 3 only after the baseline is established.

---

## 5. Implementation Roadmap

### Phase 0 — Housekeeping (Day 1)

Non-blocking changes that every subsequent commit benefits from immediately.

| Task | Action | Effort |
|---|---|---|
| Create `pyproject.toml` | New file with ruff + mypy config | 15 min |
| Install ruff + mypy locally | `pip install ruff mypy` | 5 min |
| Run ruff autofix on `ast_parse.py` | `ruff check --fix src/parser/scripts/` | 10 min |
| Add Python npm scripts | `package.json`: `lint:py`, `format:py`, `typecheck:py`, `test:py` | 5 min |
| Create test directory | `src/parser/scripts/tests/__init__.py` + first test file | 30 min |

### Phase 1 — Formatting + ESLint Hardening (Week 1)

Establish canonical style and harden the lint baseline.

| Task | File(s) | Notes |
|---|---|---|
| Install Prettier + `eslint-config-prettier` | `package.json` | Single formatting commit first |
| Prettier one-time migration | All `src/**/*.{ts,tsx}` | Standalone commit, isolated diff |
| Add `format` and `format:check` scripts | `package.json` | |
| Add new ESLint plugins | `eslint.config.mjs` | react-hooks, sonarjs, simple-import-sort |
| Enable type-aware linting | `eslint.config.mjs` | `parserOptions.projectService: true` |
| Upgrade `warn` rules to `error` | `eslint.config.mjs` | `curly`, `eqeqeq`, `no-throw-literal`, `semi` |
| Add `no-explicit-any`, `consistent-type-imports`, `no-floating-promises` | `eslint.config.mjs` | Fix all surfaced errors (budget: 2–3 hrs) |
| Add `complexity` and `sonarjs/cognitive-complexity` | `eslint.config.mjs` | |
| Create `.github/workflows/ci.yml` | New file | Includes ESLint, Prettier, type-check, bundle size gate |
| Add bundle size metafile to build | `scripts/build.mjs` | Production build only |

**Acceptance criteria:** `npm run lint` and `npm run format:check` both exit 0 on CI. Bundle size gate is green.

### Phase 2 — Testing Foundation (Weeks 2–4)

Vitest infrastructure + first test surface.

| Task | Priority |
|---|---|
| Install vitest + @testing-library | High |
| Create `vitest.config.ts` and `vitest.config.webview.ts` | High |
| Tests for `DddRoleDetector.detectRole()` | Critical |
| Tests for `MermaidExporter.toMermaid()` | Critical |
| Tests for `TypeScriptGenerator.generate()` and `PythonGenerator.generate()` | High |
| Tests for `canvasStore` Zustand actions | High |
| pytest for `ast_parse.py` | Critical |
| `DddNode` component render test | Medium |
| Add `test:unit` and `test:py` to CI | High |
| Add `knip` as `continue-on-error: true` CI step | Medium |

**Coverage milestone:** ≥ 60% lines on `src/parser/**`, `src/codegen/**`, `src/export/**` by end of phase.

### Phase 3 — Coverage Gates + Tech Debt Dashboard (Weeks 5–8)

Enforce final thresholds and close remaining gaps.

| Task | Notes |
|---|---|
| Raise vitest coverage thresholds to final targets | 80% lines / 75% branches overall; 90% for parser+codegen |
| Upgrade `sonarjs/cognitive-complexity` from warn to error | `eslint.config.mjs` |
| Set `knip` CI step to `continue-on-error: false` | `.github/workflows/ci.yml` |
| Add `commitlint` + `husky` pre-commit hook | `npm i -D @commitlint/cli @commitlint/config-conventional husky` |
| Add `jscpd` for duplication reporting | `npm i -D jscpd`; CI step warns if > 3% |
| SonarCloud integration | `.sonarcloud.properties` + workflow step |
| Tests for remaining webview components | `CreateClassDialog`, `ComponentPalette`, `CodePreviewPanel` |
| mypy coverage gate | `--cov-fail-under=85` already in CI from Phase 2; verify mypy strict passes cleanly |

---

## 6. Pass/Fail Threshold Summary

| Metric | Threshold | Fails CI? | Phase Active |
|---|---|---|---|
| ESLint errors (TS) | 0 | Yes | Phase 1 |
| Prettier format violations | 0 | Yes | Phase 1 |
| TypeScript errors (both tsconfigs) | 0 | Yes | Phase 1 |
| Webview bundle size (gzip, production) | ≤ 300 KB | Yes | Phase 1 |
| ruff lint errors (Python) | 0 | Yes | Phase 1 |
| mypy errors (Python) | 0 | Yes | Phase 1 |
| Cyclomatic complexity | ≤ 10 per function | Yes (ESLint error) | Phase 1 |
| Unit test pass rate | 100% | Yes | Phase 2 |
| Python test coverage | ≥ 85% | Yes | Phase 2 |
| Dead exports (knip) | 0 | Warning only | Phase 2 |
| TS line coverage — overall | ≥ 80% | Yes | Phase 3 |
| TS branch coverage — overall | ≥ 75% | Yes | Phase 3 |
| TS line coverage — parser/codegen | ≥ 90% | Yes | Phase 3 |
| Cognitive complexity | ≤ 15 per function | Yes (ESLint error) | Phase 3 |
| Dead exports (knip) | 0 | Yes (hard failure) | Phase 3 |
| Code duplication (jscpd) | ≤ 3% | Warning → Error | Phase 3 |
| SonarCloud quality gate | A rating | Warning only | Phase 3 (optional) |
| ESLint warnings (TS) | Tracked | No | Ongoing |

---

## 7. Developer Quick Reference

| Task | Command |
|---|---|
| Format all TS/TSX | `npm run format` |
| Check format without writing | `npm run format:check` |
| Lint TypeScript | `npm run lint` |
| Lint Python | `npm run lint:py` |
| Format Python | `npm run format:py` |
| Type-check Python | `npm run typecheck:py` |
| Type-check TS (extension) | `npx tsc --noEmit -p tsconfig.json` |
| Type-check TS (webview) | `npx tsc --noEmit -p tsconfig.webview.json` |
| Run extension unit tests | `npm run test:unit` |
| Run webview component tests | `npm run test:webview` |
| Run Python tests | `npm run test:py` |
| Run all TS unit tests with coverage | `npm run test:coverage` |
| Watch mode (TS unit tests) | `npm run test:watch` |
| Run VSCode integration tests | `npm test` |
| Check for dead exports | `npm run knip` |
| Analyze webview bundle | `npx esbuild-bundle-analyzer out/webview/metafile.json` |
| Production build | `npm run vscode:prepublish` |
| Full pre-commit check | `npm run lint && npm run format:check && npx tsc --noEmit && npm run test:unit` |
