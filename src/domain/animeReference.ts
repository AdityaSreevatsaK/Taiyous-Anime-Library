export interface ReferenceRecord {
  id:number; title:string; aliases:string[]; format:string; year?:number; episodes?:number;
  studios:string[];score?:number;related:number[];
}
export const referenceKey=(name:string)=>name.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]/gu,'');
// Only explicit, trailing format labels constrain automatic matches.
function parseTitle(title:string){
  const suffix=/\s*[([]\s*(movie|film|tv|ova|ona|special)\s*[)\]]\s*$/i.exec(title);
  const raw=suffix?.[1]?.toUpperCase();
  return {key:referenceKey(suffix?title.slice(0,suffix.index):title),format:raw==='FILM'?'MOVIE':raw};
}

function trigrams(key:string){
  const result=new Set<string>();
  for(let i=0;i+2<key.length;i++)result.add(key.slice(i,i+3));
  return result;
}
export function indexRecords(records:ReferenceRecord[]){
  const names=new Map<string,Set<number>>();
  for(const row of records){
    for(const name of [row.title,...row.aliases]){
      const key=referenceKey(name);
      if(!key)continue;
      const group=names.get(key)??new Set<number>();
      group.add(row.id);names.set(key,group);
    }
  }
  function lookup(titles:string[],year?:number){
    const ids=new Set<number>();
    const format=parseTitle(titles[0]??'').format;
    for(const title of titles){
      for(const key of [referenceKey(title),parseTitle(title).key]){
        for(const id of names.get(key)??[])ids.add(id);
      }
    }
    return [...ids].map(id=>records[id]!).filter(r=>(!format||r.format===format)&&(!year||!r.year||r.year===year));
  }
  // Suggestions never participate in automatic linking. Score each record by its best alias.
  function suggest(title:string){
    const {key,format}=parseTitle(title);
    if(!key)return [];
    const exact=lookup([title]);
    if(exact.length)return exact.sort((a,b)=>Number(referenceKey(b.title)===key)-Number(referenceKey(a.title)===key)||a.title.localeCompare(b.title));
    if(key.length<3)return [];
    const grams=trigrams(key);
    const scores=new Map<number,number>();
    for(const [alias,ids] of names){
      let score=0;
      if(alias.includes(key))score=0.7+0.3*key.length/alias.length;
      else if(key.length>=5&&Math.abs(key.length-alias.length)<=Math.max(3,key.length*0.35)){
        let hits=0;
        for(const gram of grams)if(alias.includes(gram))hits++;
        score=2*hits/(grams.size+Math.max(1,alias.length-2));
        if(score<0.53)continue;
      }else continue;
      for(const id of ids)if(!format||records[id]!.format===format)scores.set(id,Math.max(scores.get(id)??0,score));
    }
    return [...scores.entries()].sort((a,b)=>b[1]-a[1]||a[0]-b[0]).slice(0,24).map(([id])=>records[id]!);
  }
  return {records,lookup,suggest};
}
let pending:Promise<ReturnType<typeof indexRecords>>|undefined;
export function loadReference(){
  if(!pending)pending=(async()=>{
    const response=await fetch('/reference/anime-2026-27.json.gz');
    if(!response.ok||!response.body)throw new Error('Anime reference could not be loaded. Retry when online.');
    const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
    return indexRecords(await new Response(stream).json() as ReferenceRecord[]);
  })().catch(error=>{pending=undefined;throw error;});
  return pending;
}
