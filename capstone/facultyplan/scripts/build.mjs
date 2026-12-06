import fs from 'node:fs/promises';
import path from 'node:path';
import ts from 'typescript';
const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'web/core');
await fs.mkdir(out, {recursive: true});
for (const name of await fs.readdir(path.join(root, 'lib'))) {
  if (!name.endsWith('.ts')) continue;
  const source = await fs.readFile(path.join(root, 'lib', name), 'utf8');
  const result = ts.transpileModule(source, {
    compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022},
    fileName: name, reportDiagnostics: true,
  });
  if (result.diagnostics?.some(x => x.category === ts.DiagnosticCategory.Error)) throw Error(`Transpile failed: ${name}`);
  const code = result.outputText.replace(/\bfrom\s+(['"])(\.[^'"]+)\1/g, (_, q, p) => `from '${p.replace(/\.ts$/, '')}.js'`);
  await fs.writeFile(path.join(out, name.replace(/\.ts$/, '.js')), code);
}
console.log('Compiled the included FacultyPlan TypeScript modules to browser ESM.');
