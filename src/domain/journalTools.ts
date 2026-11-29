import { decodeLibrary,type LibrarySnapshot } from './library';
import { emptyProgress } from './progress';
import type { AnimeFormat,AnimeSeason,AnimeEpisodeKind } from './types';

const norm=(s:string)=>s.trim().normalize('NFKC').toLowerCase();
export function setFavourite(snapshot:LibrarySnapshot,animeId:string,favourite:boolean,now:string):LibrarySnapshot{
  if(!snapshot.entries.some(a=>a.id===animeId))throw new Error('Unknown franchise');
  const existing=snapshot.progress.find(p=>p.animeId===animeId)??emptyProgress(animeId);
  return decodeLibrary({...snapshot,progress:[...snapshot.progress.filter(p=>p.animeId!==animeId),{...existing,favourite,updatedAt:now}]});
}
export function saveCollection(snapshot:LibrarySnapshot,id:string,title:string,parentId?:string):LibrarySnapshot{
  if(snapshot.collections.some(c=>c.id!==id&&c.parentId===parentId&&norm(c.title)===norm(title)))throw new Error('A collection with that name already exists here');
  return decodeLibrary({...snapshot,collections:[...snapshot.collections.filter(c=>c.id!==id),{id,title:title.trim(),parentId}]});
}
/** Delete a collection only, never anime. Promote its children to its parent and remove memberships. */
export function removeCollection(snapshot:LibrarySnapshot,id:string):LibrarySnapshot{
  const target=snapshot.collections.find(c=>c.id===id);
  if(!target)throw new Error('Unknown collection');
  return decodeLibrary({...snapshot,collections:snapshot.collections.filter(c=>c.id!==id).map(c=>c.parentId===id?{...c,parentId:target.parentId}:c),
    progress:snapshot.progress.map(p=>({...p,collectionIds:p.collectionIds.filter(cid=>cid!==id)}))});
}
export function editSeason(snapshot:LibrarySnapshot,animeId:string,seasonId:string,title:string,format:AnimeFormat|undefined,total:number|null):LibrarySnapshot{
  const anime=snapshot.entries.find(a=>a.id===animeId);
  if(!anime?.seasons.some(s=>s.id===seasonId))throw new Error('Unknown season');
  return decodeLibrary({...snapshot,entries:snapshot.entries.map(a=>a.id!==animeId?a:{...a,seasons:a.seasons.map(s=>s.id!==seasonId?s:{...s,title:title.trim(),format,regularEpisodeTotal:total})})});
}
export function editEpisode(snapshot:LibrarySnapshot,animeId:string,seasonId:string,episodeId:string,change:{title:string;episodeNumber?:number;kind:AnimeEpisodeKind;runtimeMinutes?:number}):LibrarySnapshot{
  const season=snapshot.entries.find(a=>a.id===animeId)?.seasons.find(s=>s.id===seasonId);
  if(!season?.episodes.some(e=>e.id===episodeId))throw new Error('Unknown episode');
  return decodeLibrary({...snapshot,entries:snapshot.entries.map(a=>a.id!==animeId?a:{...a,seasons:a.seasons.map(s=>s.id!==seasonId?s:{...s,episodes:s.episodes.map(e=>e.id===episodeId?{...e,...change,title:change.title.trim()}:e)})})});
}
/** Create only missing explicit episode placeholders. Never infer watch history. */
export function generateEpisodes(snapshot:LibrarySnapshot,animeId:string,seasonId:string,count:number,id:()=>string):LibrarySnapshot{
  const season=snapshot.entries.find(a=>a.id===animeId)?.seasons.find(s=>s.id===seasonId);
  if(!season)throw new Error('Unknown season');
  if(!Number.isSafeInteger(count)||count<1||count>500)throw new Error('Generate between 1 and 500 episodes');
  const existing=new Set(season.episodes.filter(e=>e.kind==='regular'&&!e.editionOfEpisodeId).map(e=>e.episodeNumber));
  // An unnumbered or duplicate regular episode makes automated numbering ambiguous.
  const regular=season.episodes.filter(e=>e.kind==='regular'&&!e.editionOfEpisodeId);
  if(regular.some(e=>e.episodeNumber===undefined)||existing.size!==regular.length)throw new Error('Existing episode numbers are ambiguous; add manually');
  let sequence=Math.max(0,...season.episodes.map(e=>e.sequence));
  const additions:AnimeSeason['episodes']=[];
  for(let number=1;number<=count;number++)if(!existing.has(number))additions.push({id:id(),seasonId,kind:'regular',title:'Episode '+number,episodeNumber:number,sequence:++sequence});
  return decodeLibrary({...snapshot,entries:snapshot.entries.map(a=>a.id!==animeId?a:{...a,seasons:a.seasons.map(s=>s.id!==seasonId?s:{...s,episodes:[...s.episodes,...additions]})})});
}
export function libraryStats(snapshot:LibrarySnapshot){
  const archived=new Set(snapshot.archivedAnimeIds??[]),progress=new Map(snapshot.progress.map(p=>[p.animeId,p]));
  const result={planned:0,watching:0,paused:0,completed:0,dropped:0,favourites:0,rated:0,averageRating:null as number|null,watchedTotal:0,knownMinutes:0,unknownRuntime:0};
  let ratings=0;
  for(const anime of snapshot.entries){
    if(archived.has(anime.id))continue;
    const p=progress.get(anime.id);result[p?.status??'planned']++;
    if(p?.favourite)result.favourites++;
    if(p?.rating!==undefined){ratings+=p.rating;result.rated++;}
    const watched=new Set(p?.watchedEpisodeIds??[]);
    for(const s of anime.seasons)for(const e of s.episodes)if(watched.has(e.id)){
      result.watchedTotal++;if(e.runtimeMinutes===undefined)result.unknownRuntime++;else result.knownMinutes+=e.runtimeMinutes;
    }
  }
  result.averageRating=result.rated?ratings/result.rated:null;return result;
}
