import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { indexRecords } from '../src/domain/animeReference.ts';
import { linkedSeasonCounts } from './season-counts.mjs';

const { CF_ACCOUNT_ID, ANIME_D1_ID, ANIME_D1_TOKEN, HF_OWNER_SUBJECT } = process.env;
const missing = Object.entries({ CF_ACCOUNT_ID, ANIME_D1_ID, ANIME_D1_TOKEN, HF_OWNER_SUBJECT }).filter(([,value])=>!value).map(([name])=>name);
if (missing.length) {
  throw new Error('Configure missing anime enrichment secrets: '+missing.join(', '));
}
const endpoint = 'https://api.cloudflare.com/client/v4/accounts/'+encodeURIComponent(CF_ACCOUNT_ID)+'/d1/database/'+encodeURIComponent(ANIME_D1_ID)+'/query';
async function query(sql, params) {
  const response = await fetch(endpoint, {
    method:'POST', redirect:'error', signal:AbortSignal.timeout(30000),
    headers:{Authorization:'Bearer '+ANIME_D1_TOKEN,'Content-Type':'application/json'},
    body:JSON.stringify({sql,params})
  });
  if (!response.ok) throw new Error('D1 request failed ('+response.status+').');
  const data = await response.json();
  if (!data.success || !data.result?.[0]?.success) throw new Error('D1 query failed.');
  return data.result[0];
}
const reference = indexRecords(JSON.parse(gunzipSync(readFileSync('public/reference/anime-2026-27.json.gz'))));
// Validate the intended owner before treating an empty result as a successful run.
const owner=(await query('SELECT revision FROM anime_library WHERE owner_subject=?',[HF_OWNER_SUBJECT])).results;
if(owner.length!==1)throw new Error('Configured owner journal was not found. No changes made.');
// Project only metadata required for matching. Personal fields never leave D1.
const rows = (await query(`SELECT revision, e.key AS idx,
  e.value ->> '$.title' AS title, e.value -> '$.aliases' AS aliases,
  e.value ->> '$.reference202627' AS ref, e.value ->> '$.releaseYear' AS year,
  e.value ->> '$.artwork.url' AS artwork, e.value ->> '$.metadataSources[#-1].externalId' AS provider,
  e.value -> '$.metadataSources[#-1].seasonCounts' AS season_counts,
  json_array_length(e.value,'$.metadataSources') AS source_count
  FROM anime_library, json_each(snapshot,'$.entries') e WHERE owner_subject=?
  AND NOT EXISTS (SELECT 1 FROM json_each(snapshot,'$.archivedAnimeIds') a WHERE a.value=e.value ->> '$.id')`,[HF_OWNER_SUBJECT])).results;
let revision=owner[0].revision;
if(rows.some(row=>row.revision!==revision))throw new Error('Revision changed during catalogue read. No changes made.');
let updated=0, seasonGuides=0;
for (const row of rows) {
  const changes=[];
  const matches=row.ref===null?reference.lookup([row.title,...JSON.parse(row.aliases??'[]')],row.year):[];
  const record=row.ref===null?(matches.length===1?matches[0]:undefined):reference.records[row.ref];
  if (row.ref===null && record) changes.push(['reference202627',record.id]);
  if (row.year===null && record?.year>=1800 && record.year<=2200) changes.push(['releaseYear',record.year]);
  if (!row.artwork && Number.isSafeInteger(row.provider) && row.provider>0) {
    const response=await fetch('https://api.tvmaze.com/shows/'+row.provider,{redirect:'error',signal:AbortSignal.timeout(15000)});
    if (!response.ok && response.status!==404) throw new Error('TVmaze request failed ('+response.status+').');
    if (response.ok) {
      const show=await response.json();
      const url=show.image?.medium??show.image?.original;
      if (show.id===row.provider && typeof url==='string' && /^https:\/\/static\.tvmaze\.com\/uploads\/images\/[a-zA-Z0-9/_-]+\.(jpg|jpeg|png|webp)$/i.test(url)) {
        changes.push(['artwork',{url,source:'TVmaze',licence:'Provider-hosted artwork; direct link',attribution:'https://www.tvmaze.com/shows/'+row.provider}]);
      }
    }
    await new Promise(resolve=>setTimeout(resolve,600));
  }
  if(Number.isSafeInteger(row.provider)&&row.provider>0&&Number.isSafeInteger(row.source_count)&&row.source_count>0&&(!row.season_counts||row.season_counts==='null'||row.season_counts==='[]')){
    const response=await fetch('https://api.tvmaze.com/shows/'+row.provider+'?embed=episodes',{redirect:'error',signal:AbortSignal.timeout(15000)});
    if(!response.ok&&response.status!==404)throw new Error('TVmaze season guide request failed ('+response.status+').');
    if(response.ok){
      const counts=linkedSeasonCounts(await response.json(),row.provider);
      if(counts){const source='metadataSources['+(row.source_count-1)+'].';changes.push([source+'seasonCounts',counts.seasonCounts],[source+'listedEpisodeCount',counts.listedEpisodeCount]);seasonGuides++;}
    }
    await new Promise(resolve=>setTimeout(resolve,600));
  }
  if (!changes.length) continue;
  if (!Number.isSafeInteger(row.idx)||row.idx<0) throw new Error('Invalid entry index.');
  const pairs=changes.map(()=>', ?, json(?)').join('');
  const params=changes.flatMap(([field,value])=>['$.entries['+row.idx+'].'+field,JSON.stringify(value)]);
  const result=await query(`WITH candidate AS MATERIALIZED (
    SELECT json_set(snapshot,'$.revision',revision+1 ${pairs}) AS value FROM anime_library WHERE owner_subject=? AND revision=?
  ) UPDATE anime_library SET snapshot=(SELECT value FROM candidate), revision=revision+1
    WHERE owner_subject=? AND revision=? AND length(CAST((SELECT value FROM candidate) AS BLOB))<=1500000`,
    [...params,HF_OWNER_SUBJECT,revision,HF_OWNER_SUBJECT,revision]);
  if(result.meta.changes!==1) throw new Error('Revision changed or snapshot size limit reached. Stopped before overwriting.');
  revision++; updated++;
}
console.log('Catalogue entries checked:',rows.length,'; enriched:',updated,'; season guides filled:',seasonGuides);
