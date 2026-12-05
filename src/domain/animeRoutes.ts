/** Client-only detail links retain the journal mode without sending catalogue IDs to the server. */
export function readAnimeRoute(hash:string):string {
  if(!hash.startsWith('#anime='))return '';
  try{const id=decodeURIComponent(hash.slice(7).split('&')[0]!);return id.trim()&&id.length<=200?id:'';}catch{return '';}
}
export function animeRoute(pathname:string,search:string,id:string):string {
  return pathname+search+(id?'#anime='+encodeURIComponent(id):'');
}
