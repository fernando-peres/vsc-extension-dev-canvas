#!/usr/bin/env python3
"""Parse a Python source file and extract DDD artifact metadata as JSON."""

import ast
import json
import re
import sys
from pathlib import Path


def _unparse(node):
    try:
        return ast.unparse(node)
    except Exception:
        return "Any"


def _decorator_name(node):
    if isinstance(node, ast.Name):
        return node.id
    if isinstance(node, ast.Attribute):
        return f"{_unparse(node.value)}.{node.attr}"
    if isinstance(node, ast.Call):
        return _decorator_name(node.func)
    return _unparse(node)


def _visibility(name: str) -> str:
    if name.startswith("__") and not name.endswith("__"):
        return "private"
    if name.startswith("_") and not name.startswith("__"):
        return "protected"
    return "public"


def _param_str(arg: ast.arg) -> str:
    if arg.annotation:
        return f"{arg.arg}: {_unparse(arg.annotation)}"
    return arg.arg


_ENUM_BASES = {"Enum", "IntEnum", "StrEnum", "Flag", "IntFlag",
               "enum.Enum", "enum.IntEnum", "enum.StrEnum", "enum.Flag"}
_ABC_BASES = {"ABC", "abc.ABC", "ABCMeta", "abc.ABCMeta"}
_PROTOCOL_BASES = {"Protocol", "typing.Protocol"}


def _extract_generic_params(bases):
    """Extract type params from Generic[T, V] base classes."""
    for base in bases:
        base_str = _unparse(base)
        m = re.match(r"Generic\[(.+)\]$", base_str)
        if m:
            return [p.strip() for p in m.group(1).split(",")]
    return []


def extract_classes(source: str, file_path: str):
    try:
        tree = ast.parse(source, filename=file_path)
    except SyntaxError as e:
        return {"error": f"SyntaxError: {e}"}

    module_imports = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                module_imports.append(alias.name)
        elif isinstance(node, ast.ImportFrom):
            if node.module:
                module_imports.append(node.module)

    classes = []
    for node in tree.body:
        if not isinstance(node, ast.ClassDef):
            continue

        base_classes = [_unparse(b) for b in node.bases]
        decorators = [_decorator_name(d) for d in node.decorator_list]

        base_strs = set(base_classes)
        is_enum = bool(base_strs & _ENUM_BASES)
        is_interface = bool(base_strs & _PROTOCOL_BASES) and not is_enum
        is_abstract = bool(base_strs & _ABC_BASES)
        is_dataclass = any(d in ("dataclass", "dataclasses.dataclass") for d in decorators)
        generic_params = _extract_generic_params(node.bases)

        enum_values = []
        if is_enum:
            for item in node.body:
                if isinstance(item, ast.Assign):
                    for target in item.targets:
                        if isinstance(target, ast.Name):
                            enum_values.append(target.id)
                elif isinstance(item, ast.AnnAssign) and isinstance(item.target, ast.Name):
                    # Skip ClassVar annotations that aren't enum members
                    type_str = _unparse(item.annotation)
                    if "ClassVar" not in type_str:
                        enum_values.append(item.target.id)

        fields = []
        methods = []

        for item in node.body:
            if isinstance(item, ast.AnnAssign) and isinstance(item.target, ast.Name):
                if is_enum:
                    continue  # enum members handled above
                optional = False
                type_str = _unparse(item.annotation)
                if type_str.startswith("Optional[") or type_str.startswith("typing.Optional["):
                    optional = True
                fields.append({
                    "name": item.target.id,
                    "type": type_str,
                    "optional": optional,
                    "isReadonly": False,
                    "isStatic": False,
                    "decorators": [],
                    "validationRules": [],
                })

            elif isinstance(item, (ast.FunctionDef, ast.AsyncFunctionDef)):
                name = item.name
                vis = _visibility(name)
                method_decorators = [_decorator_name(d) for d in item.decorator_list]
                is_abstract_method = any(d in ("abstractmethod", "abc.abstractmethod") for d in method_decorators)
                is_static_method = "staticmethod" in method_decorators
                is_async_method = isinstance(item, ast.AsyncFunctionDef)
                is_override_method = any(d in ("override", "typing_extensions.override", "typing.override") for d in method_decorators)

                if is_abstract_method:
                    is_abstract = True

                # Extract self.x = ... fields from __init__
                if name == "__init__":
                    for stmt in ast.walk(item):
                        if (
                            isinstance(stmt, ast.Assign)
                            and len(stmt.targets) == 1
                            and isinstance(stmt.targets[0], ast.Attribute)
                            and isinstance(stmt.targets[0].value, ast.Name)
                            and stmt.targets[0].value.id == "self"
                        ):
                            field_name = stmt.targets[0].attr
                            if not any(f["name"] == field_name for f in fields):
                                fields.append({
                                    "name": field_name,
                                    "type": "Any",
                                    "optional": False,
                                    "isReadonly": False,
                                    "isStatic": False,
                                    "decorators": [],
                                    "validationRules": [],
                                })
                        elif (
                            isinstance(stmt, ast.AnnAssign)
                            and isinstance(stmt.target, ast.Attribute)
                            and isinstance(stmt.target.value, ast.Name)
                            and stmt.target.value.id == "self"
                        ):
                            field_name = stmt.target.attr
                            type_str = _unparse(stmt.annotation)
                            optional = type_str.startswith("Optional[") or type_str.startswith("typing.Optional[")
                            if not any(f["name"] == field_name for f in fields):
                                fields.append({
                                    "name": field_name,
                                    "type": type_str,
                                    "optional": optional,
                                    "isReadonly": False,
                                    "isStatic": False,
                                    "decorators": [],
                                    "validationRules": [],
                                })

                all_args = item.args.args + item.args.kwonlyargs
                if item.args.vararg:
                    all_args = [item.args.vararg] + all_args
                params = [_param_str(a) for a in all_args if a.arg != "self"]
                return_type = _unparse(item.returns) if item.returns else "None"

                methods.append({
                    "name": name,
                    "params": params,
                    "returnType": return_type,
                    "visibility": vis,
                    "isAbstract": is_abstract_method,
                    "isStatic": is_static_method,
                    "isAsync": is_async_method,
                    "isOverride": is_override_method,
                    "genericParams": [],
                    "decorators": method_decorators,
                })

        classes.append({
            "className": node.name,
            "baseClasses": base_classes,
            "decorators": decorators,
            "fields": fields,
            "methods": methods,
            "imports": module_imports,
            "isAbstract": is_abstract,
            "isInterface": is_interface,
            "isEnum": is_enum,
            "isDataclass": is_dataclass,
            "genericParams": generic_params,
            "implementsInterfaces": [],
            "enumValues": enum_values,
        })

    return {"filePath": file_path, "classes": classes}


def main():
    if len(sys.argv) < 2:
        print(json.dumps({"error": "Usage: ast_parse.py <filepath>"}))
        sys.exit(1)

    file_path = sys.argv[1]
    try:
        source = Path(file_path).read_text(encoding="utf-8")
    except Exception as e:
        print(json.dumps({"error": str(e)}))
        sys.exit(1)

    result = extract_classes(source, file_path)
    print(json.dumps(result))


if __name__ == "__main__":
    main()
