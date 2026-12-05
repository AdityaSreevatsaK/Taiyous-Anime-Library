import type {AnimeEntry,AnimeProgress,AnimeCollection} from './types';
import {safePoster} from './metadata';
type ProgressMap=Record<string,AnimeProgress>;
const titleOrder=(a:AnimeEntry,b:AnimeEntry)=>a.title.localeCompare(b.title)||a.id.localeCompare(b.id);
export function curateHome(entries:readonly AnimeEntry[],progress:ProgressMap,collections:readonly AnimeCollection[],seed:number){
  const shuffled=[...entries].sort(titleOrder);
  let state=seed>>>0||1;
  for(let i=shuffled.length-1;i>0;i--){state=(Math.imul(state,1664525)+1013904223)>>>0;const j=state%(i+1);[shuffled[i],shuffled[j]]=[shuffled[j]!,shuffled[i]!];}
  const covered=shuffled.filter(a=>safePoster(a.artwork?.url)).slice(0,9);
  const watching=entries.filter(a=>progress[a.id]?.status==='watching').sort((a,b)=>(progress[b.id]?.updatedAt??'').localeCompare(progress[a.id]?.updatedAt??'')||titleOrder(a,b));
  const index=[...entries].sort((a,b)=>Number(!!progress[b.id]?.favourite)-Number(!!progress[a.id]?.favourite)||(progress[b.id]?.rating??0)-(progress[a.id]?.rating??0)||titleOrder(a,b)).slice(0,6);
  const shelves:{kind:'genre'|'collection';id:string;title:string;count:number;preview:AnimeEntry}[]=[];
  const used=new Set<string>();
  function add(kind:'genre'|'collection',id:string,title:string,members:AnimeEntry[]){
    const preview=[...members].sort((a,b)=>Number(!!safePoster(b.artwork?.url))-Number(!!safePoster(a.artwork?.url))||titleOrder(a,b)).find(a=>!used.has(a.id));
    if(preview&&shelves.length<4){used.add(preview.id);shelves.push({kind,id,title,count:members.length,preview});}
  }
  for(const group of collections)add('collection',group.id,group.title,entries.filter(a=>progress[a.id]?.collectionIds.includes(group.id)));
  const genres=new Map<string,AnimeEntry[]>();
  for(const entry of entries)for(const genre of new Set(entry.genres)){const list=genres.get(genre)??[];list.push(entry);genres.set(genre,list);}
  for(const [genre,members] of [...genres].sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0])))add('genre',genre,genre,members);
  return {featured:shuffled[0],covered,watching:watching.slice(0,3),index,shelves};
}
