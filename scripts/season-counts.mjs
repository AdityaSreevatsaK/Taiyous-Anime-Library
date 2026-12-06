/** Validate bounded provider counts; preserve source identity, never infer franchise membership. */
export function linkedSeasonCounts(show,expectedId){
 if(show?.id!==expectedId||show.type!=='Animation'||!Array.isArray(show._embedded?.episodes)||!show._embedded.episodes.length||show._embedded.episodes.length>100000)return undefined;
 const ids=new Set(),counts=new Map();
 for(const e of show._embedded.episodes){
  if(!Number.isSafeInteger(e?.id)||e.id<1||ids.has(e.id)||!Number.isSafeInteger(e.season)||e.season<0||e.season>10000)return undefined;
  ids.add(e.id);counts.set(e.season,(counts.get(e.season)??0)+1);
 }
 if(counts.size>500)return undefined;
 return {listedEpisodeCount:ids.size,seasonCounts:[...counts].sort((a,b)=>a[0]-b[0]).map(([season,episodes])=>({season,episodes}))};
}
