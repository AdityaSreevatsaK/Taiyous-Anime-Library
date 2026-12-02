import { decodeLibrary, type LibrarySnapshot } from './library';
export interface MetadataCandidate{externalId:number;title:string;releaseYear?:number;genres:string[];language?:string;communityRating?:number;poster?:string;synopsis?:string;episodeGuide?:{title:string;date?:string;season:number}[];listedEpisodeCount?:number;seasonCounts?:{season:number;episodes:number}[]}
const object=(value:unknown):Record<string,unknown>|null=>value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:null;
export function safePoster(value:unknown):string|undefined{
  if(typeof value!=='string'||value.length>2048)return;
  try{const u=new URL(value);if(u.origin==='https://static.tvmaze.com'&&!u.username&&!u.password&&!u.search&&!u.hash&&/^\/uploads\/images\/[a-zA-Z0-9/_-]+\.(?:jpg|jpeg|png|webp)$/i.test(u.pathname))return u.href;}catch{/* Invalid external URL */}
}
const score=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=10?v:undefined;
export function normaliseTvmazeResults(value:unknown):MetadataCandidate[]{
  if(!Array.isArray(value))throw new Error('Malformed provider response');
  const seen=new Set<number>(),results:MetadataCandidate[]=[];
  for(const raw of value.slice(0,50)){
    const s=object(object(raw)?.show);
    if(!s||s.type!=='Animation'||typeof s.id!=='number'||!Number.isSafeInteger(s.id)||s.id<1||typeof s.name!=='string'||!s.name.trim()||s.name.length>200||seen.has(s.id))continue;
    seen.add(s.id);
    const year=typeof s.premiered==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s.premiered)?Number(s.premiered.slice(0,4)):undefined;
    const genres=Array.isArray(s.genres)?[...new Set(s.genres.filter((g):g is string=>typeof g==='string'&&!!g.trim()&&g.length<=100))].slice(0,20):[];
    results.push({externalId:s.id,title:s.name,releaseYear:year!==undefined&&year>=1800&&year<=2200?year:undefined,genres,language:typeof s.language==='string'&&s.language.length<=80?s.language:undefined,communityRating:score(object(s.rating)?.average),poster:safePoster(object(s.image)?.medium)??safePoster(object(s.image)?.original)});
    if(results.length>=10)break;
  }
  return results;
}
/** Listed episodes are not official totals or watched progress. */
export function normaliseTvmazeDetail(value:unknown,id:number):MetadataCandidate{
  const s=object(value),candidate=normaliseTvmazeResults([{show:s}])[0];
  if(!candidate||candidate.externalId!==id)throw new Error('Unexpected provider identity');
  const episodes=object(s?._embedded)?.episodes;
  if(!Array.isArray(episodes)||episodes.length>100000)throw new Error('Missing or oversized episode listing');
  const seen=new Set<number>(),counts=new Map<number,number>();
  for(const raw of episodes){
    const e=object(raw);if(!e||typeof e.id!=='number'||!Number.isSafeInteger(e.id)||e.id<1||seen.has(e.id)||typeof e.season!=='number'||!Number.isInteger(e.season)||e.season<0||e.season>10000)throw new Error('Malformed episode listing');
    seen.add(e.id);counts.set(e.season,(counts.get(e.season)??0)+1);
  }
  const episodeGuide=episodes.flatMap(raw=>{
    const e=object(raw);
    return e&&typeof e.name==='string'&&typeof e.season==='number' ? [{title:e.name.slice(0,200),season:e.season,date:typeof e.airdate==='string'?e.airdate.slice(0,10):undefined}] : [];
  });
  const synopsis=typeof s?.summary==='string'?s.summary.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,2000):undefined;
  return {...candidate,synopsis,episodeGuide,listedEpisodeCount:seen.size,seasonCounts:[...counts].sort((a,b)=>a[0]-b[0]).map(([season,episodes])=>({season,episodes}))};
}
const norm=(s:string)=>s.normalize('NFKC').trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');
export function exactCandidate(titles:string[],matches:MetadataCandidate[]){
  const keys=titles.map(norm).filter(Boolean);
  const exact=matches.filter(m=>m.language?.toLowerCase()==='japanese'&&keys.includes(norm(m.title)));
  return exact.length===1?exact[0]:undefined;
}
export function sourceUrl(externalId:number){if(!Number.isSafeInteger(externalId)||externalId<1)throw new Error('Invalid TVmaze identity');return 'https://www.tvmaze.com/shows/'+externalId;}
/** Only explicitly confirmed provider facts fill blanks. Never overwrite owner data or infer progress. */
export function applyMetadata(snapshot:LibrarySnapshot,animeId:string,candidate:MetadataCandidate,now:string):LibrarySnapshot{
  if(!snapshot.entries.some(a=>a.id===animeId))throw new Error('Unknown franchise');
  sourceUrl(candidate.externalId);
  if(snapshot.entries.some(a=>a.id!==animeId&&a.metadataSources?.some(s=>s.externalId===candidate.externalId)))throw new Error('Provider record already linked to another anime');
  const poster=safePoster(candidate.poster);
  return decodeLibrary({...snapshot,entries:snapshot.entries.map(a=>a.id!==animeId?a:{
    ...a,needsMetadataReview:undefined,synopsis:a.synopsis||candidate.synopsis||'',releaseYear:a.releaseYear??candidate.releaseYear,genres:a.genres.length?a.genres:candidate.genres,
    artwork:a.artwork&&a.artwork.source!=='TVmaze'?a.artwork:
      poster?{url:poster,source:'TVmaze',licence:'Provider-hosted artwork; direct link',attribution:sourceUrl(candidate.externalId)}:
      a.artwork?.attribution===sourceUrl(candidate.externalId)?a.artwork:undefined,
    metadataSources:[{...a.metadataSources?.find(s=>s.externalId===candidate.externalId),provider:'tvmaze',externalId:candidate.externalId,retrievedAt:now,...(candidate.communityRating!==undefined?{communityRating:candidate.communityRating}:{}),...(candidate.listedEpisodeCount!==undefined?{listedEpisodeCount:candidate.listedEpisodeCount,seasonCounts:candidate.seasonCounts}:{})}]
  })});
}
