export interface ReferenceRecord {
  id:number; title:string; aliases:string[]; format:string; year?:number; episodes?:number;
  studios:string[];score?:number;related:number[];
}
export const referenceKey=(name:string)=>name.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]/gu,'');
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
  return {records,lookup(titles:string[],year?:number){
    const ids=new Set(titles.flatMap(title=>[...(names.get(referenceKey(title))??[])]));
    return [...ids].map(id=>records[id]!).filter(r=>!year||!r.year||r.year===year);
  }};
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
