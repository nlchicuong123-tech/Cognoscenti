import { readdir,readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
async function walk(dir){let out=[];for(const ent of await readdir(dir,{withFileTypes:true})){const p=path.join(dir,ent.name);if(ent.isDirectory())out.push(...await walk(p));else if(p.endsWith('.js')||p.endsWith('.mjs'))out.push(p)}return out}
const files=[];for(const d of ['shared','backend/src','frontend/src'])files.push(...await walk(d));let failed=false;for(const f of files){const r=spawnSync(process.execPath,['--check',f],{encoding:'utf8'});if(r.status!==0){failed=true;console.error(r.stderr||r.stdout);}}
JSON.parse(await readFile('backend/data/hrm1118e.seed.json','utf8'));if(failed)process.exit(1);console.log('Syntax OK: '+files.length+' JavaScript files; seed JSON valid.');
