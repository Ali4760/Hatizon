import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import ts from "typescript";

const root = fileURLToPath(new URL("../", import.meta.url));
export function resolve(specifier, context, nextResolve) {
  let candidate;
  if (specifier.startsWith("@/")) candidate = path.join(root, specifier.slice(2));
  else if (specifier.startsWith(".") && context.parentURL?.startsWith("file:") && /\.tsx?$/.test(context.parentURL)) {
    candidate = fileURLToPath(new URL(specifier, context.parentURL));
  }
  if (candidate && !path.extname(candidate)) {
    const extension = [".ts", ".tsx"].find((value) => existsSync(candidate + value));
    if (extension) candidate += extension;
  }
  return nextResolve(candidate && /\.tsx?$/.test(candidate) && existsSync(candidate) ? pathToFileURL(candidate).href : specifier, context);
}

export function load(url, context, nextLoad) {
  if (url.startsWith("file:") && /\.tsx?$/.test(url) && !url.includes("/node_modules/")) {
    const source = ts.transpileModule(readFileSync(new URL(url), "utf8"), { fileName: fileURLToPath(url), compilerOptions: {
      module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
    } }).outputText;
    return { format: "module", source, shortCircuit: true };
  }
  return nextLoad(url, context);
}
