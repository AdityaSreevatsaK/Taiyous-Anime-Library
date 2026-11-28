import { decodeLibrary, type LibrarySnapshot } from './library';
export interface MetadataCandidate{externalId:number;title:string;releaseYear?:number;genres:string[];language?:string}
const object=(value:unknown):Record<string,unknown>|null=>value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:null;
export function normaliseTvmazeResults(value:unknown):MetadataCandidate[]{
  if(!Array.isArray(value))throw new Error('Malformed provider response');
  const seen=new Set<number>(),results:MetadataCandidate[]=[];
  for(const raw of value.slice(0,50)){
    const s=object(object(raw)?.show);
    if(!s||s.type!=='Animation'||typeof s.id!=='number'||!Number.isSafeInteger(s.id)||s.id<1||typeof s.name!=='string'||!s.name.trim()||s.name.length>200||seen.has(s.id))continue;
    seen.add(s.id);
    const year=typeof s.premiered==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s.premiered)?Number(s.premiered.slice(0,4)):undefined;
    const genres=Array.isArray(s.genres)?[...new Set(s.genres.filter((g):g is string=>typeof g==='string'&&!!g.trim()&&g.length<=100))].slice(0,20):[];
    results.push({externalId:s.id,title:s.name,releaseYear:year!==undefined&&year>=1800&&year<=2200?year:undefined,genres,language:typeof s.language==='string'&&s.language.length<=80?s.language:undefined});
    if(results.length>=10)break;
  }
  return results;
}
export function sourceUrl(externalId:number){if(!Number.isSafeInteger(externalId)||externalId<1)throw new Error('Invalid TVmaze identity');return 'https://www.tvmaze.com/shows/'+externalId;}
/** Only explicitly confirmed provider facts fill blanks. Never overwrite owner data or infer progress. */
export function applyMetadata(snapshot:LibrarySnapshot,animeId:string,candidate:MetadataCandidate,now:string):LibrarySnapshot{
  if(!snapshot.entries.some(a=>a.id===animeId))throw new Error('Unknown franchise');
  sourceUrl(candidate.externalId);
  return decodeLibrary({...snapshot,entries:snapshot.entries.map(a=>a.id!==animeId?a:{
    ...a,releaseYear:a.releaseYear??candidate.releaseYear,genres:a.genres.length?a.genres:candidate.genres,
    metadataSources:[...(a.metadataSources??[]).filter(s=>s.externalId!==candidate.externalId),{provider:'tvmaze',externalId:candidate.externalId,retrievedAt:now}]
  })});
}
