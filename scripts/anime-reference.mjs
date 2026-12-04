// Build a same-origin search index. The upstream release and row order are pinned.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';

const directory='public/reference';
const output=directory+'/anime-2026-27.json.gz';
if(!existsSync(output)){
  const url='https://github.com/manami-project/anime-offline-database/releases/download/2026-27/anime-offline-database-minified.json';
  const bytes=process.env.ANIME_REFERENCE_FILE?readFileSync(process.env.ANIME_REFERENCE_FILE):execFileSync('curl',['--fail','--location','--retry','3','--max-time','150',url],{maxBuffer:70_000_000});
  if(createHash('sha256').update(bytes).digest('hex')!=='395be786fb2f98f1fca9e963911b9332110098a080e7e2569902bbc5641d1a41')throw new Error('Unexpected anime reference release');
  const {data}=JSON.parse(bytes);
  const ids=new Map(data.flatMap((entry,id)=>entry.sources.map(url=>[url,id])));
  const records=data.map((entry,id)=>({
    id,title:entry.title,aliases:entry.synonyms,format:entry.type,year:entry.animeSeason.year,
    episodes:entry.episodes,studios:entry.studios,score:entry.score?.median,
    related:[...new Set(entry.relatedAnime.map(url=>ids.get(url)).filter(i=>i!==undefined&&i!==id))]
  }));
  mkdirSync(directory,{recursive:true});
  writeFileSync(output+'.tmp',gzipSync(JSON.stringify(records),{level:9}));
  renameSync(output+'.tmp',output);
}

// The grid only needs community scores. Load the full edition for search and review.
const records=JSON.parse(gunzipSync(readFileSync(output)));
writeFileSync(directory+'/scores-2026-27.json.gz',gzipSync(JSON.stringify(records.map(row=>row.score??null))));
