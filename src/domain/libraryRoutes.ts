import type {AnimeWatchStatus} from './types';
import {readAnimeRoute} from './animeRoutes';

export type Shelf='all'|AnimeWatchStatus|'favourites'|'archived';
const paths:Record<Shelf,string>={all:'/all-anime',watching:'/currently-watching',planned:'/plan-to-watch',completed:'/completed',paused:'/on-hold',dropped:'/dropped',favourites:'/favourites',archived:'/archived'};
export const shelfUrl=(shelf:Shelf)=>paths[shelf];
export interface CatalogueView {
  query:string;statusFilter:string;genreFilter:string;collectionFilter:string;tagFilter:string;
  showArchived:boolean;favouritesOnly:boolean;coverFilter:string;romanceFilter:string;
  endingFilter:string;rewatchFilter:string;sort:string;view:'grid'|'list';
}
export const defaultCatalogueView=():CatalogueView=>({query:'',statusFilter:'all',genreFilter:'all',collectionFilter:'',tagFilter:'',showArchived:false,favouritesOnly:false,coverFilter:'all',romanceFilter:'all',endingFilter:'',rewatchFilter:'',sort:'title',view:'grid'});
const knownStatuses=['all','watching','planned','completed','paused','dropped'];
function bounded(value:string|null,max=200):string {
  return value&&value.length<=max&&!/[\u0000-\u001f\u007f]/.test(value)?value:'';
}
const cleanPath=(path:string)=>path.length>1?path.replace(/\/$/,''):path;
export function isCataloguePath(path:string):boolean{
  return [...Object.values(paths),'/genres','/collections','/tags'].includes(cleanPath(path));
}
/** Fixed non-personal shelf paths; personal scope and search live only in the fragment. */
export function catalogueUrl(v:CatalogueView):string{
  const params=new URLSearchParams();
  const path=v.showArchived?paths.archived:v.favouritesOnly?paths.favourites:v.collectionFilter?'/collections':v.tagFilter?'/tags':v.genreFilter!=='all'?'/genres':paths[knownStatuses.includes(v.statusFilter)?v.statusFilter as Shelf:'all'];
  const add=(key:string,value:string,max=200)=>{const valid=bounded(value,max);if(valid)params.set(key,valid);};
  if(v.statusFilter!=='all'&&path!==paths[v.statusFilter as Shelf]&&knownStatuses.includes(v.statusFilter))add('status',v.statusFilter);
  if(v.favouritesOnly&&path!==paths.favourites)params.set('favourites','1');
  if(v.genreFilter!=='all')add('genre',v.genreFilter);
  if(v.collectionFilter)add('collection',v.collectionFilter);
  add('tag',v.tagFilter,500);
  add('q',v.query);
  if(['linked','missing'].includes(v.coverFilter))add('cover',v.coverFilter);
  if(['yes','no','unknown'].includes(v.romanceFilter))add('romance',v.romanceFilter);
  add('ending',v.endingFilter,500);add('rewatch',v.rewatchFilter,500);
  if(['rating','recent'].includes(v.sort))add('sort',v.sort);
  if(v.view==='list')params.set('view','list');
  const fragment=params.toString();return path+(fragment?'#'+fragment:'');
}
export function readCatalogueView(pathname:string,hash:string):CatalogueView{
  const path=cleanPath(pathname),v=defaultCatalogueView();
  const shelf=(Object.keys(paths) as Shelf[]).find(s=>paths[s]===path);
  if(shelf==='archived')v.showArchived=true;
  else if(shelf==='favourites')v.favouritesOnly=true;
  else if(shelf)v.statusFilter=shelf;
  if(hash.length>8192||readAnimeRoute(hash))return v;
  if(path==='/advanced-search'){v.query=bounded(new URLSearchParams(hash.slice(1)).get('q'));return v;}
  if(!isCataloguePath(path))return v;
  const p=new URLSearchParams(hash.startsWith('#')?hash.slice(1):hash);
  const status=p.get('status');
  if(v.statusFilter==='all'&&status&&knownStatuses.includes(status))v.statusFilter=status;
  v.favouritesOnly=v.favouritesOnly||p.get('favourites')==='1';
  v.genreFilter=bounded(p.get('genre'))||'all';v.collectionFilter=bounded(p.get('collection'));v.tagFilter=bounded(p.get('tag'),500);
  // Old #page bookmarks intentionally resolve to the complete matching catalogue.
  v.query=bounded(p.get('q'));v.endingFilter=bounded(p.get('ending'),500);v.rewatchFilter=bounded(p.get('rewatch'),500);
  const cover=p.get('cover'),romance=p.get('romance'),sort=p.get('sort');
  if(cover&&['linked','missing'].includes(cover))v.coverFilter=cover;
  if(romance&&['yes','no','unknown'].includes(romance))v.romanceFilter=romance;
  if(sort&&['rating','recent'].includes(sort))v.sort=sort;
  if(p.get('view')==='list')v.view='list';
  return v;
}
export function shelfView(shelf:Shelf):CatalogueView{
  return {...defaultCatalogueView(),statusFilter:knownStatuses.includes(shelf)?shelf:'all',showArchived:shelf==='archived',favouritesOnly:shelf==='favourites'};
}
export const genreUrl=(genre:string)=>catalogueUrl({...defaultCatalogueView(),genreFilter:genre});
export const collectionUrl=(id:string)=>catalogueUrl({...defaultCatalogueView(),collectionFilter:id});
export const tagUrl=(tag:string)=>catalogueUrl({...defaultCatalogueView(),tagFilter:tag});
export type ManagementView='analytics'|'maintenance'|'advanced-search';
export function advancedSearchUrl(query=''):string{const value=bounded(query,200);return '/advanced-search'+(value?'#'+new URLSearchParams({q:value}).toString():'');}
export function managementView(path:string):ManagementView|null{const clean=cleanPath(path);return clean==='/analytics'?'analytics':clean==='/maintenance'?'maintenance':clean==='/advanced-search'?'advanced-search':null;}
/** A readable label is cosmetic. Resolution always uses the immutable opaque ID.
 * The label and ID stay in the client-only fragment, never in CDN request paths. */
export function titleSlug(title:string):string{
  const words=title.normalize('NFKD').toLowerCase().replace(/['\u2018\u2019\u02bc]/g,'').replace(/\p{M}/gu,'').match(/[\p{L}\p{N}]+/gu);
  return Array.from((words??['untitled']).join('-')).slice(0,96).join('').replace(/-+$/,'')||'untitled';
}
export function detailUrl(id:string,title?:string):string{
  return '/anime#anime='+encodeURIComponent(id)+(title?'&title='+encodeURIComponent(titleSlug(title)):'');
}
export function canonicalJournalUrl(path:string,hash:string):string{
  const id=readAnimeRoute(hash);
  if(id){const label=bounded(new URLSearchParams(hash.slice(1)).get('title'),200);return detailUrl(id,label||undefined);}
  if(cleanPath(path)==='/anime')return '/anime';
  if(isCataloguePath(path))return catalogueUrl(readCatalogueView(path,hash));
  const management=managementView(path);if(management==='advanced-search')return advancedSearchUrl(readCatalogueView(path,hash).query);if(management)return '/'+management;
  return '/';
}
