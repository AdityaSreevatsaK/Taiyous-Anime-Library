import {readAnimeRoute,animeRoute} from './animeRoutes';
export type JournalMode='cloud'|'local'|'demo';
/** Fictional and local journals are development-only; URL parameters cannot unlock them in production. */
export function journalMode(hostname:string,search:string,development:boolean):JournalMode {
  const query=new URLSearchParams(search);
  if(!development||!['localhost','127.0.0.1','[::1]'].includes(hostname)||query.get('private')==='1')return 'cloud';
  if(query.get('local')==='1')return 'local';
  if(query.get('demo')==='1')return 'demo';
  return 'cloud';
}
const KEY='taiyou-anime-sign-in-attempt';
const TTL=10*60*1000;
type Attempt={id:string;at:number;catalogue?:boolean};
// Only a short-lived opaque detail ID and attempt timestamp; never a token or journal record.
export function pendingSignIn(storage:Storage,now=Date.now()):Attempt|undefined {
  try {
    const raw=JSON.parse(storage.getItem(KEY)??'null') as Partial<Attempt>|null;
    if(raw&&typeof raw.at==='number'&&now>=raw.at&&now-raw.at<TTL&&typeof raw.id==='string')
      return {at:raw.at,id:readAnimeRoute('#anime='+encodeURIComponent(raw.id)),catalogue:raw.catalogue===true};
  } catch { /* blocked or malformed storage */ }
  return undefined;
}
export function rememberSignIn(storage:Storage,hash:string,now=Date.now(),pathname='/'):boolean {
  try {storage.setItem(KEY,JSON.stringify({id:readAnimeRoute(hash),at:now,catalogue:pathname==='/all-anime'}));return true;}catch{return false;}
}
export function clearSignIn(storage:Storage):void {try{storage.removeItem(KEY);}catch{/* unavailable */}}
export function autoSignInAllowed(search:string,pending:boolean):boolean {
  return !pending&&!new URLSearchParams(search).has('auth');
}
export function signedInRoute(search:string,hash:string,attempt?:Attempt,pathname='/'):string {
  const returning=new URLSearchParams(search).get('auth')==='complete';
  const id=readAnimeRoute(hash)||(returning?attempt?.id??'':'');
  return animeRoute(id?'/':pathname==='/all-anime'||(returning&&attempt?.catalogue)?'/all-anime':'/','',id);
}
