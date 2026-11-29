import { decodeLibrary, type LibrarySnapshot, type SeasonAnnotation } from './library';
import type { AnimeEntry, AnimeProgress, AnimeSeason, AnimeWatchStatus, AnimeFormat, AnimeEpisodeKind } from './types';
import { emptyProgress } from './progress';

export interface AddAnime {
  title: string;
  seasonTitle?: string;
  format?: AnimeFormat;
  total?: number | null;
  status?: AnimeWatchStatus;
  rating?: number;
}
export type IdFactory = () => string;
export function addAnime(snapshot: LibrarySnapshot, input: AddAnime, id: IdFactory, now: string): LibrarySnapshot {
  const animeId=id(), seasonId=id();
  const season: AnimeSeason={id:seasonId,title:input.seasonTitle?.trim()||'Season 1',
    regularEpisodeTotal:input.total??(input.format==='film'?1:null),format:input.format,episodes:[]};
  const entry: AnimeEntry={kind:'anime',id:animeId,title:input.title.trim(),aliases:[],genres:[],synopsis:'',seasons:[season]};
  const p: AnimeProgress={...emptyProgress(animeId),status:input.status??'planned',rating:input.rating,updatedAt:now};
  return decodeLibrary({...snapshot,entries:[...snapshot.entries,entry],progress:[...snapshot.progress,p]});
}
export function addSeason(snapshot: LibrarySnapshot, animeId: string, title: string, total: number|null, id: IdFactory, format?: AnimeFormat): LibrarySnapshot {
  if(!snapshot.entries.some(x=>x.id===animeId)) throw new Error('Unknown franchise');
  return decodeLibrary({...snapshot,entries:snapshot.entries.map(x=>x.id===animeId
    ?{...x,seasons:[...x.seasons,{id:id(),title:title.trim(),regularEpisodeTotal:total??(format==='film'?1:null),format,episodes:[]}]}:x)});
}
export function updateSeasonAnnotation(snapshot: LibrarySnapshot, annotation: SeasonAnnotation): LibrarySnapshot {
  return decodeLibrary({...snapshot,seasonAnnotations:[...snapshot.seasonAnnotations.filter(x=>x.seasonId!==annotation.seasonId),annotation]});
}
export function renameAnime(snapshot: LibrarySnapshot, animeId: string, title: string): LibrarySnapshot {
  if(!snapshot.entries.some(x=>x.id===animeId)) throw new Error('Unknown franchise');
  return decodeLibrary({...snapshot,entries:snapshot.entries.map(x=>x.id===animeId?{...x,title:title.trim()}:x)});
}
/** Explicit episode creation: numbering is display metadata; never mark earlier episodes watched. */
export function addEpisode(snapshot: LibrarySnapshot, animeId: string, seasonId: string, title: string, number: number|undefined, id: IdFactory, kind:AnimeEpisodeKind='regular'): LibrarySnapshot {
  const entry=snapshot.entries.find(x=>x.id===animeId);
  const season=entry?.seasons.find(s=>s.id===seasonId);
  if(!season) throw new Error('Unknown season');
  const sequence=season.episodes.reduce((max,e)=>Math.max(max,e.sequence),0)+1;
  return decodeLibrary({...snapshot,entries:snapshot.entries.map(x=>x.id!==animeId?x:{...x,seasons:x.seasons.map(s=>s.id!==seasonId?s:{
    ...s,episodes:[...s.episodes,{id:id(),seasonId,title:title.trim(),episodeNumber:number,sequence,kind}]
  })})});
}

/** Reversible removal: retains all identities, annotations and watched IDs for recovery. */
export function setArchived(snapshot:LibrarySnapshot,animeId:string,archived:boolean):LibrarySnapshot{
  if(!snapshot.entries.some(a=>a.id===animeId))throw new Error('Unknown franchise');
  const ids=new Set(snapshot.archivedAnimeIds??[]);
  if(archived)ids.add(animeId);else ids.delete(animeId);
  return decodeLibrary({...snapshot,archivedAnimeIds:[...ids]});
}
export function editMetadata(snapshot:LibrarySnapshot,animeId:string,changes:{aliases:string[];genres:string[];synopsis:string;releaseYear?:number}):LibrarySnapshot{
  if(!snapshot.entries.some(a=>a.id===animeId))throw new Error('Unknown franchise');
  return decodeLibrary({...snapshot,entries:snapshot.entries.map(a=>a.id===animeId?{...a,...changes}:a)});
}
