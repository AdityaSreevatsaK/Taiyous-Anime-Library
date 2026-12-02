import type { AnimeEntry, AnimeProgress, AnimeCollection, AnimeSeason, AnimeEpisode, AnimeWatchStatus } from './types';

export interface SeasonAnnotation {
  animeId: string;
  seasonId: string;
  status: AnimeWatchStatus;
  rating?: number;
}
export interface LibrarySnapshot {
  schemaVersion: 1;
  mediaKind: 'anime';
  revision: number;
  entries: AnimeEntry[];
  progress: AnimeProgress[];
  seasonAnnotations: SeasonAnnotation[];
  collections: AnimeCollection[];
  archivedAnimeIds?: string[];
}
export const emptyLibrary = (): LibrarySnapshot => ({
  schemaVersion: 1, mediaKind: 'anime', revision: 0,
  entries: [], progress: [], seasonAnnotations: [], collections: [],
});
export const MAX_IMPORT_BYTES = 1_500_000;
const MAX_ITEMS = 20_000;
const statuses = ['planned', 'watching', 'paused', 'completed', 'dropped'];
type Obj = Record<string, unknown>;
function fail(path: string, reason: string): never { throw new Error(path + ': ' + reason); }
function obj(v: unknown, p: string, allowed: readonly string[]): Obj {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return fail(p, 'expected object');
  const o = v as Obj;
  for (const k of Object.keys(o)) if (!allowed.includes(k)) fail(p, 'unknown field ' + k);
  return o;
}
function str(v: unknown, p: string, max = 4096, empty = false): string {
  if (typeof v !== 'string' || v.length > max || (!empty && !v.trim())) return fail(p, 'invalid text');
  return v;
}
function id(v: unknown, p: string) { return str(v, p, 200); }
function int(v: unknown, p: string, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < min || v > max) return fail(p, 'invalid integer');
  return v;
}
function opt<T>(v: unknown, f: (value: unknown) => T): T | undefined { return v === undefined ? undefined : f(v); }
function arr<T>(v: unknown, p: string, f: (v: unknown, p: string) => T, max = MAX_ITEMS): T[] {
  if (!Array.isArray(v) || v.length > max) return fail(p, 'invalid array or size limit exceeded');
  return v.map((x, i) => f(x, p + '[' + i + ']'));
}
function unique<T>(values: T[], p: string): T[] {
  if (new Set(values).size !== values.length) fail(p, 'duplicate identity');
  return values;
}
function strings(v: unknown, p: string) { return arr(v, p, (x, q) => str(x, q, 500), 500); }
function ids(v: unknown, p: string) { return unique(arr(v, p, id), p); }
function status(v: unknown, p: string): AnimeWatchStatus {
  if (typeof v !== 'string' || !statuses.includes(v)) return fail(p, 'invalid status');
  return v as AnimeWatchStatus;
}
function rating(v: unknown, p: string) { return opt(v, x => int(x, p, 1, 10)); }
function episode(v: unknown, p: string): AnimeEpisode {
  const o = obj(v, p, ['id','seasonId','title','kind','sequence','episodeNumber','editionOfEpisodeId','releasedOn','runtimeMinutes']);
  if (o.kind !== 'regular' && o.kind !== 'special' && o.kind !== 'ova') return fail(p, 'invalid episode kind');
  return { id: id(o.id,p), seasonId: id(o.seasonId,p), title: str(o.title,p), kind: o.kind,
    sequence: int(o.sequence,p), episodeNumber: opt(o.episodeNumber,x=>int(x,p)),
    editionOfEpisodeId: opt(o.editionOfEpisodeId,x=>id(x,p)),
    releasedOn: opt(o.releasedOn,x=>str(x,p,40)), runtimeMinutes: opt(o.runtimeMinutes,x=>int(x,p,1,1440)) };
}
function season(v: unknown,p: string): AnimeSeason {
  const o = obj(v,p,['id','title','regularEpisodeTotal','episodes','format']);
  if(o.format!==undefined&&(typeof o.format!=='string'||!['tv','film','special','ova','ona','other'].includes(o.format)))return fail(p,'invalid season format');
  return { id:id(o.id,p), title:str(o.title,p), format:o.format as AnimeSeason['format'], regularEpisodeTotal:o.regularEpisodeTotal===null?null:int(o.regularEpisodeTotal,p), episodes:arr(o.episodes,p,episode) };
}
function entry(v: unknown,p: string): AnimeEntry {
  const o = obj(v,p,['kind','id','title','aliases','genres','synopsis','releaseYear','artwork','seasons','metadataSources','needsMetadataReview','reference202627']);
  if(o.kind!=='anime') return fail(p,'invalid media kind');
  const artwork=opt(o.artwork,x=>{
    const a=obj(x,p,['url','source','licence','attribution']);
    const url=str(a.url,p,2048);
    let parsed: URL;
    try { parsed=new URL(url); } catch { return fail(p,'invalid artwork URL'); }
    if(parsed.protocol!=='https:' || parsed.username || parsed.password) return fail(p,'unsafe artwork URL');
    return {url,source:str(a.source,p),licence:str(a.licence,p),attribution:str(a.attribution,p)};
  });
  const metadataSources=opt(o.metadataSources,x=>arr(x,p,(v,q)=>{
    const s=obj(v,q,['provider','externalId','retrievedAt','communityRating','listedEpisodeCount','seasonCounts']);
    if(s.provider!=='tvmaze')return fail(q,'unsupported metadata source');
    return {provider:'tvmaze' as const,externalId:int(s.externalId,q,1),retrievedAt:str(s.retrievedAt,q,40),communityRating:opt(s.communityRating,v=>{if(typeof v!=='number'||!Number.isFinite(v)||v<0||v>10)return fail(q,'invalid community rating');return v;}),listedEpisodeCount:opt(s.listedEpisodeCount,v=>int(v,q,0,100000)),seasonCounts:opt(s.seasonCounts,v=>{const counts=arr(v,q,(x,r)=>{const count=obj(x,r,['season','episodes']);return {season:int(count.season,r,0,10000),episodes:int(count.episodes,r,0,100000)};},500);unique(counts.map(x=>x.season),q);return counts;})};
  },100));
  if(o.needsMetadataReview!==undefined && typeof o.needsMetadataReview!=='boolean')return fail(p,'invalid metadata review flag');
  if(metadataSources)unique(metadataSources.map(s=>s.externalId),p);
  return {kind:'anime',id:id(o.id,p),title:str(o.title,p),aliases:strings(o.aliases,p),genres:strings(o.genres,p),metadataSources,reference202627:opt(o.reference202627,x=>int(x,p,0,41536)),needsMetadataReview:o.needsMetadataReview as boolean|undefined,
    synopsis:str(o.synopsis,p,20000,true),releaseYear:opt(o.releaseYear,x=>int(x,p,1800,2200)),artwork,seasons:arr(o.seasons,p,season)};
}
function progress(v: unknown,p: string): AnimeProgress {
  const o=obj(v,p,['animeId','watchedEpisodeIds','status','updatedAt','rating','comment','tags','collectionIds','favourite','rewatchValue','ending','romance','romanceSource']);
  if(o.romance!==undefined&&typeof o.romance!=='boolean')return fail(p,'invalid romance tag');
  if(o.favourite!==undefined&&typeof o.favourite!=='boolean')return fail(p,'invalid favourite');
  return {animeId:id(o.animeId,p),watchedEpisodeIds:ids(o.watchedEpisodeIds,p),status:status(o.status,p),
    updatedAt:str(o.updatedAt,p,40,true),rating:rating(o.rating,p),comment:opt(o.comment,x=>str(x,p,20000,true)),
    tags:strings(o.tags,p),collectionIds:ids(o.collectionIds,p),favourite:o.favourite as boolean|undefined,rewatchValue:opt(o.rewatchValue,x=>str(x,p,4096)),ending:opt(o.ending,x=>str(x,p,4096)),romance:o.romance as boolean|undefined,romanceSource:opt(o.romanceSource,x=>str(x,p,4096))};
}
function annotation(v: unknown,p: string): SeasonAnnotation {
  const o=obj(v,p,['animeId','seasonId','status','rating']);
  return {animeId:id(o.animeId,p),seasonId:id(o.seasonId,p),status:status(o.status,p),rating:rating(o.rating,p)};
}
function collection(v: unknown,p: string): AnimeCollection {
  const o=obj(v,p,['id','title','parentId']);
  return {id:id(o.id,p),title:str(o.title,p),parentId:opt(o.parentId,x=>id(x,p))};
}
function acyclic(parents: Map<string,string|undefined>, p: string) {
  const done=new Set<string>();
  for(const start of parents.keys()) {
    const path=new Set<string>();
    let next: string|undefined=start;
    while(next!==undefined && !done.has(next)) {
      if(!parents.has(next)) fail(p,'missing reference');
      if(path.has(next)) fail(p,'reference cycle');
      path.add(next); next=parents.get(next);
    }
    for(const key of path) done.add(key);
  }
}
export function decodeLibrary(value: unknown): LibrarySnapshot {
  const o=obj(value,'library',['schemaVersion','mediaKind','revision','entries','progress','seasonAnnotations','collections','archivedAnimeIds']);
  if(o.schemaVersion!==1 || o.mediaKind!=='anime') return fail('library','unsupported schema or media kind');
  const snapshot:LibrarySnapshot={schemaVersion:1,mediaKind:'anime',revision:int(o.revision,'revision'),
    entries:arr(o.entries,'entries',entry),progress:arr(o.progress,'progress',progress),
    seasonAnnotations:arr(o.seasonAnnotations,'seasonAnnotations',annotation),collections:arr(o.collections,'collections',collection),archivedAnimeIds:opt(o.archivedAnimeIds,x=>ids(x,'archivedAnimeIds'))};
  const animeIds=new Set(unique(snapshot.entries.map(x=>x.id),'entries'));
  for(const archived of snapshot.archivedAnimeIds??[])if(!animeIds.has(archived))fail('archivedAnimeIds','missing franchise');
  const seasonOwners=new Map<string,string>();
  const episodeOwners=new Map<string,string>();
  for(const anime of snapshot.entries) {
    const refs=new Map<string,string|undefined>();
    for(const s of anime.seasons) {
      if(seasonOwners.has(s.id)) fail('seasons','duplicate identity');
      seasonOwners.set(s.id,anime.id);
      for(const ep of s.episodes) {
        if(ep.seasonId!==s.id) fail('episodes','season mismatch');
        if(episodeOwners.has(ep.id)) fail('episodes','duplicate identity');
        episodeOwners.set(ep.id,anime.id); refs.set(ep.id,ep.editionOfEpisodeId);
      }
    }
    acyclic(refs,'editions');
  }
  const collectionIds=new Set(unique(snapshot.collections.map(x=>x.id),'collections'));
  acyclic(new Map(snapshot.collections.map(x=>[x.id,x.parentId])),'collections');
  unique(snapshot.progress.map(x=>x.animeId),'progress');
  for(const p of snapshot.progress) {
    if(!animeIds.has(p.animeId)) fail('progress','missing anime');
    for(const eid of p.watchedEpisodeIds) {
      const owner=episodeOwners.get(eid);
      if(owner!==undefined && owner!==p.animeId) fail('progress','episode belongs to another anime');
    }
    for(const cid of p.collectionIds) if(!collectionIds.has(cid)) fail('progress','missing collection');
  }
  unique(snapshot.seasonAnnotations.map(x=>x.seasonId),'seasonAnnotations');
  for(const a of snapshot.seasonAnnotations) if(seasonOwners.get(a.seasonId)!==a.animeId) fail('seasonAnnotations','season mismatch');
  return snapshot;
}
export function importLibrary(text: string): LibrarySnapshot {
  if(new TextEncoder().encode(text).byteLength>MAX_IMPORT_BYTES) return fail('import','size limit exceeded');
  return decodeLibrary(JSON.parse(text));
}
export function exportLibrary(snapshot: LibrarySnapshot): string {
  const text=JSON.stringify(decodeLibrary(snapshot));
  if(new TextEncoder().encode(text).byteLength>MAX_IMPORT_BYTES) return fail('export','size limit exceeded');
  return text;
}
