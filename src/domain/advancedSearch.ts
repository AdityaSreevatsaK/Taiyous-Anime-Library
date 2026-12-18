import type {AnimeEntry,AnimeProgress} from './types';
import {emptyProgress} from './progress';
export type AdvancedCriteria={name:string;comments:string;tags:string[];genre:string;status:string;collection:string;minRating:number;maxRating:number;romance:string;ending:string;rewatch:string;favourites:boolean;mode:'all'|'any'};
export const defaultAdvancedCriteria=():AdvancedCriteria=>({name:'',comments:'',tags:[],genre:'',status:'',collection:'',minRating:0,maxRating:10,romance:'',ending:'',rewatch:'',favourites:false,mode:'all'});
const normal=(value:string)=>value.normalize('NFKC').trim().toLocaleLowerCase();
/** All matching stays in memory; title/alias is mandatory even when optional filters use OR. */
export function matchesAdvancedAnime(entry:AnimeEntry,progress:AnimeProgress|undefined,c:AdvancedCriteria):boolean{
  const p=progress??emptyProgress(entry.id),name=normal(c.name);
  if(name&&![entry.title,...entry.aliases].some(value=>normal(value).includes(name)))return false;
  const tests:boolean[]=[];
  if(normal(c.comments))tests.push(normal(p.comment??'').includes(normal(c.comments)));
  if(c.tags.length){const owned=new Set(p.tags.map(normal));tests.push(...c.tags.map(tag=>owned.has(normal(tag))));}
  if(c.genre)tests.push(entry.genres.includes(c.genre));
  if(c.status)tests.push(p.status===c.status);
  if(c.collection)tests.push(p.collectionIds.includes(c.collection));
  if(c.minRating>0||c.maxRating<10)tests.push(p.rating!==undefined&&p.rating>=c.minRating&&p.rating<=c.maxRating);
  if(c.romance)tests.push(c.romance==='unknown'?p.romance===undefined:p.romance===(c.romance==='yes'));
  if(c.ending)tests.push(p.ending===c.ending);
  if(c.rewatch)tests.push(p.rewatchValue===c.rewatch);
  if(c.favourites)tests.push(p.favourite===true);
  return !tests.length||(c.mode==='all'?tests.every(Boolean):tests.some(Boolean));
}
