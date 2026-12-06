import {readdirSync,readFileSync} from 'node:fs';
import {join,basename} from 'node:path';
import assert from 'node:assert/strict';
const privateNames=/^(?:\.env(?:\..*)?|\.dev\.vars|wrangler\.(?:toml|jsonc?)|.*(?:\.pem|\.key|\.p12|\.pfx|\.sqlite3?|\.db|\.xlsx?|\.csv|\.sql|\.map|\.zip))$/i;
function inspect(dir){
 for(const e of readdirSync(dir,{withFileTypes:true})){
  const p=join(dir,e.name);
  assert.ok(!e.isSymbolicLink(),'Unexpected symlink in public build');
  assert.ok(!privateNames.test(basename(p)),'Forbidden file type in public build');
  if(e.isDirectory()){inspect(p);continue;}
  if(e.name.endsWith('.json')&&!e.name.endsWith('.webmanifest')){
    const data=JSON.parse(readFileSync(p,'utf8'));
    assert.ok(!(data?.mediaKind==='anime'&&Array.isArray(data?.progress)),'Private snapshot in public build');
  }
 }
}
inspect('dist');console.log('Public build file policy passed.');
