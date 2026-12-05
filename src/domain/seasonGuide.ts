import type {AnimeEntry} from './types';
export interface GuideSeason {number:number;title:string;episodes:number;year?:number;note?:string}
export interface SeasonGuide {seasons:GuideSeason[];total?:number;source:'reviewed'|'provider'|'tracked'|'reference'|'unknown';note?:string;links?:{label:string;url:string}[]}
const plural=(n:number)=>n===1?'episode':'episodes';
export const episodeLabel=(n:number)=>n+' '+plural(n);
// Reviewed provider-identity corrections, separate from owner-maintained tracking and raw metadata.
// TVmaze 5195 combines the three main Working!! seasons with the separate WWW.Working!! spin-off.
// The original finale is a one-hour special counted as season 3 episode 14 by the distributor.
const working:SeasonGuide={
  source:'reviewed',total:40,
  seasons:[{number:1,title:'Season 1 · Working!!',year:2010,episodes:13},{number:2,title:"Season 2 · Working'!!",year:2011,episodes:13},{number:3,title:'Season 3 · Working!!!',year:2015,episodes:14,note:'Includes the final one-hour special.'}],
  note:'The original Wagnaria!! has three seasons. WWW.WAGNARIA!! (2016, 13 episodes) is a separate spin-off, not season 4. The original TVmaze listing is retained under source information.',
  links:[{label:'Original series season guide',url:'https://thetvdb.com/series/wagnaria'},{label:'Season 3 finale announcement',url:'https://www.crunchyroll.com/news/latest/2015/11/6/working-one-hour-final-episode-set-for-december-26'},{label:'Separate spin-off',url:'https://thetvdb.com/series/www-wagnaria'}]
};
export function seasonGuide(entry:AnimeEntry,referenceEpisodes?:number):SeasonGuide{
  const source=entry.metadataSources?.at(-1);
  if(source?.provider==='tvmaze'&&source.externalId===5195)return working;
  // Provider numbering is a reported grouping, not proof of a canonical franchise structure.
  if(source?.seasonCounts?.length){
    const seasons=[...source.seasonCounts].sort((a,b)=>a.season-b.season).map(row=>({number:row.season,title:row.season===0?'Specials':'Season '+row.season,episodes:row.episodes}));
    const total=seasons.reduce((sum,s)=>sum+s.episodes,0);
    return {source:'provider',seasons,total:source.listedEpisodeCount??total,note:source.listedEpisodeCount!==undefined&&source.listedEpisodeCount!==total?'The provider total differs from its season breakdown; counts may be incomplete.':'Season grouping and episode counts are provider-listed; they may include specials or related series.'};
  }
  if(entry.seasons.length){
    const seasons=entry.seasons.map((s,i)=>({number:i+1,title:s.title,episodes:s.regularEpisodeTotal??s.episodes.length,note:s.regularEpisodeTotal===null?'Listed tracking entries; official total unknown.':undefined}));
    const known=entry.seasons.every(s=>s.regularEpisodeTotal!==null);
    return {source:'tracked',seasons,total:source?.listedEpisodeCount??(known?seasons.reduce((sum,s)=>sum+s.episodes,0):undefined),note:'Your tracked season entries are separate from provider season information.'};
  }
  if(source?.listedEpisodeCount!==undefined)return {source:'provider',total:source.listedEpisodeCount,seasons:[],note:'Season breakdown is not yet available from the linked provider.'};
  if(referenceEpisodes!==undefined)return {source:'reference',total:referenceEpisodes,seasons:[],note:'The anime reference lists this title’s episode count, not a verified franchise-wide season breakdown.'};
  return {source:'unknown',seasons:[],note:'Season and episode information is not available yet.'};
}
export function seasonCount(guide:SeasonGuide):number|undefined{
 return guide.seasons.length?guide.seasons.filter(s=>s.number>0).length:undefined;
}
