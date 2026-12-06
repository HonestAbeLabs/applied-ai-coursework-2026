import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
const root = path.resolve(import.meta.dirname, '..');
const checks = ['verify-optimizer.mjs','verify-workspace-safety.mjs','verify-reoptimization.mjs','verify-assistant-route.mjs','verify-pending-changes.mjs'];
let failures=0;
for (const check of checks) {
  console.log(`\n=== ${check} ===`);
  const r=spawnSync(process.execPath,[path.join(root,'scripts',check)],{cwd:root,encoding:'utf8'});
  process.stdout.write(r.stdout || '');process.stderr.write(r.stderr || '');
  if(r.status!==0) failures++;
}
const cache=new Map();
function compile(file) {
  if(cache.has(file)) return cache.get(file);
  let code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText;
  code=code.replace(/\bfrom\s+(['"])(\.[^'"]+)\1/g,(_,q,p)=>`from ${JSON.stringify(compile(path.resolve(path.dirname(file),p.endsWith('.ts')?p:`${p}.ts`)))}`);
  const url=`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;cache.set(file,url);return url;
}
for(const name of ['verify-planner-domain.ts','verify-faculty-profiles.ts','verify-degree-plans.ts']) {
  console.log(`\n=== ${name} ===`);
  try {await import(compile(path.join(root,'scripts',name)));} catch(e){console.error(e.stack);failures++;}
}
console.log(`\nTest scripts: ${8-failures}/8 passed.`);
process.exitCode=failures?1:0;
