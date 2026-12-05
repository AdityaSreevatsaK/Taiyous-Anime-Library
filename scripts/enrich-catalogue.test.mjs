import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

test('background enrichment uses metadata-only reads and revision-guarded updates', async t=>{
  const db=new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../migrations/0001_library.sql',import.meta.url),'utf8'));
  const entry={id:'a',title:'Synthetic',aliases:[],metadataSources:[{externalId:42}]};
  const snapshot={entries:[entry,{...entry,id:'archive'}],archivedAnimeIds:['archive'],progress:[{comment:'private note'}],revision:1};
  db.prepare('INSERT INTO anime_library VALUES (?,?,?)').run('test',1,JSON.stringify(snapshot));
  const cwd=process.cwd(),dir=mkdtempSync(join(tmpdir(),'anime-ref-'));
  t.after(()=>{process.chdir(cwd);rmSync(dir,{recursive:true,force:true});db.close();});
  process.chdir(dir);mkdirSync('public/reference',{recursive:true});
  writeFileSync('public/reference/anime-2026-27.json.gz',gzipSync(JSON.stringify([{id:0,title:'Synthetic',aliases:[],year:2020,format:'TV'}])));
  for(const name of ['CF_ACCOUNT_ID','ANIME_D1_ID','ANIME_D1_TOKEN','HF_OWNER_SUBJECT'])process.env[name]='test';
  let conflict=false;
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    if(url.startsWith('https://api.tvmaze.com/'))return Response.json({id:42,image:{medium:'https://static.tvmaze.com/uploads/images/test.jpg'}});
    const {sql,params}=JSON.parse(options.body);
    if(sql.startsWith('SELECT')){
      const results=db.prepare(sql).all(...params);
      assert.ok(!JSON.stringify(results).includes('private note'));
      return Response.json({success:true,result:[{success:true,results}]});
    }
    if(conflict)db.exec("UPDATE anime_library SET revision=revision+1,snapshot=json_set(snapshot,'$.revision',revision+1)");
    const {changes}=db.prepare(sql).run(...params);
    return Response.json({success:true,result:[{success:true,meta:{changes}}]});
  });
  await import('./enrich-catalogue.mjs?first');
  const saved=()=>JSON.parse(db.prepare('SELECT snapshot FROM anime_library').get().snapshot);
  assert.deepEqual(saved().progress,snapshot.progress);
  assert.deepEqual(saved().entries[1],snapshot.entries[1]);
  assert.equal(saved().entries[0].reference202627,0);
  assert.equal(saved().entries[0].releaseYear,2020);
  assert.equal(saved().entries[0].artwork.source,'TVmaze');
  await import('./enrich-catalogue.mjs?retry');
  assert.equal(saved().revision,2);
  db.exec("UPDATE anime_library SET snapshot=json_remove(snapshot,'$.entries[0].releaseYear')");
  conflict=true;
  await assert.rejects(import('./enrich-catalogue.mjs?race'),/Revision changed/);
  assert.equal(saved().entries[0].releaseYear,undefined);
  process.env.HF_OWNER_SUBJECT='missing-owner';
  await assert.rejects(import('./enrich-catalogue.mjs?wrong-owner'),/Configured owner journal was not found/);
});
