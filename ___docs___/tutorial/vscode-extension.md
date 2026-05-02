## Creating a VS Code Extension — Step by Step

Here's a complete walkthrough from zero to a working extension.

---

### 1. Prerequisites

Make sure you have:
- **Node.js** (v18+)
- **npm** or **yarn**
- **VS Code** itself
- Install the scaffolding tool globally:

```bash
npm install -g yo generator-code
```

---

### 2. Scaffold the Project

```bash
yo code
```

The generator will ask you a few questions:

| Prompt | Typical Answer |
|---|---|
| What type of extension? | `New Extension (TypeScript)` |
| Name | `my-extension` |
| Identifier | `my-extension` |
| Description | Short description |
| Initialize git repo? | `Yes` |
| Bundle with webpack? | `No` (for simplicity) |
| Package manager | `npm` |

This generates a ready-to-run project structure.

---

### 3. Understand the Project Structure

```
my-extension/
├── .vscode/
│   └── launch.json          # Debug config
├── src/
│   └── extension.ts         # 🔑 Your main entry point
├── package.json             # Extension manifest + contributions
├── tsconfig.json
└── README.md
```

The two most important files are `src/extension.ts` and `package.json`.

---

### 4. The Extension Entry Point (`extension.ts`)

Every extension exports two lifecycle functions:

```typescript
import * as vscode from 'vscode';

// Called when the extension is activated
export function activate(context: vscode.ExtensionContext) {
  console.log('Extension activated!');

  // Register a command
  const disposable = vscode.commands.registerCommand(
    'my-extension.helloWorld',  // must match package.json
    () => {
      vscode.window.showInformationMessage('Hello from My Extension!');
    }
  );

  context.subscriptions.push(disposable);
}

// Called when the extension is deactivated
export function deactivate() {}
```

---

### 5. The Manifest (`package.json`)

This is where you declare everything VS Code needs to know:

```json
{
  "name": "my-extension",
  "displayName": "My Extension",
  "version": "0.0.1",
  "engines": { "vscode": "^1.90.0" },
  "activationEvents": [],          // [] = activated on demand (VS Code 1.74+)
  "main": "./out/extension.js",
  "contributes": {
    "commands": [
      {
        "command": "my-extension.helloWorld",  // must match registerCommand()
        "title": "Hello World"
      }
    ]
  }
}
```

The `contributes` block is where you add commands, keybindings, menus, settings, languages, themes, etc.

---

### 6. Run and Debug

Press **F5** inside VS Code. This opens an **Extension Development Host** — a fresh VS Code window with your extension loaded.

Inside that window:
1. Open the Command Palette (`Cmd+Shift+P` / `Ctrl+Shift+P`)
2. Type **Hello World** and run it
3. You'll see the info message pop up

Any changes you make → recompile → **Reload Window** in the host to see them.

---

### 7. Common Extension Capabilities

| What you want | API to use |
|---|---|
| Show a message | `vscode.window.showInformationMessage()` |
| Read/write files | `vscode.workspace.fs` |
| Open a text document | `vscode.workspace.openTextDocument()` |
| Modify editor content | `TextEditor.edit()` |
| Add a sidebar panel | `vscode.window.registerWebviewViewProvider()` |
| React to file saves | `vscode.workspace.onDidSaveTextDocument()` |
| Add status bar item | `vscode.window.createStatusBarItem()` |
| Read settings | `vscode.workspace.getConfiguration()` |

---

### 8. Package and Publish

**Install the packaging tool:**
```bash
npm install -g @vscode/vsce
```

**Package locally (generates a `.vsix` file):**
```bash
vsce package
```

**Install the `.vsix` locally to test:**
```bash
code --install-extension my-extension-0.0.1.vsix
```

**Publish to the Marketplace** (requires a Personal Access Token from [marketplace.visualstudio.com](https://marketplace.visualstudio.com)):
```bash
vsce publish
```

---

### Summary Flow

```
yo code → edit extension.ts → F5 to debug → vsce package → vsce publish
```

The official docs at [code.visualstudio.com/api](https://code.visualstudio.com/api) are excellent and go deep on every API surface — worth bookmarking once you go beyond the basics.