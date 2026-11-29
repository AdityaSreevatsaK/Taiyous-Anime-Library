import {describe,expect,it} from 'vitest';
import {emptyLibrary,exportLibrary,importLibrary} from './library';
import {addAnime,addEpisode} from './catalogueCommands';
import {setFavourite,saveCollection,removeCollection,editSeason,editEpisode,generateEpisodes,libraryStats} from './journalTools';
const now='2026-11-29T00:00:00Z';
function fixture(){let n=0;const id=()=>String(++n);const s=addAnime(emptyLibrary(),{title:'Example',rating:9},id,now);return {s,id,a:s.entries[0]!,season:s.entries[0]!.seasons[0]!};}
describe('journal tools',()=>{
  it('keeps favourites, ratings and history independent of collections',()=>{
    const {s,a}=fixture();let next=setFavourite(s,a.id,true,now);
    next=saveCollection(next,'c1','Parent');next=saveCollection(next,'c2','Child','c1');
    next={...next,progress:next.progress.map(p=>({...p,collectionIds:['c1','c2']}))};
    expect(()=>saveCollection(next,'c1','Parent','c2')).toThrow('cycle');
    next=removeCollection(next,'c1');
    expect(next.collections[0]!.parentId).toBeUndefined();expect(next.progress[0]!.collectionIds).toEqual(['c2']);
    expect(importLibrary(exportLibrary(next)).progress[0]!.favourite).toBe(true);
    expect(next.progress[0]!.rating).toBe(9);
  });
  it('generates only missing numbered episodes, preserves IDs and edits runtime',()=>{
    const {s,id,a,season}=fixture();let next=addEpisode(s,a.id,season.id,'Existing',2,id);
    const original=next.entries[0]!.seasons[0]!.episodes[0]!;
    next=generateEpisodes(next,a.id,season.id,3,id);
    expect(next.entries[0]!.seasons[0]!.episodes.map(e=>e.episodeNumber).sort()).toEqual([1,2,3]);
    next=generateEpisodes(next,a.id,season.id,3,id);
    expect(next.entries[0]!.seasons[0]!.episodes).toHaveLength(3);
    next=editSeason(next,a.id,season.id,'New season','tv',3);
    next=editEpisode(next,a.id,season.id,original.id,{title:'Edited',kind:'regular',episodeNumber:2,runtimeMinutes:24});
    expect(next.entries[0]!.seasons[0]!.episodes[0]!.id).toBe(original.id);
    expect(next.progress[0]!.watchedEpisodeIds).toEqual([]);
    expect(libraryStats(next).knownMinutes).toBe(0);
    next={...next,progress:next.progress.map(p=>({...p,watchedEpisodeIds:[original.id],favourite:true}))};
    expect(libraryStats(next)).toMatchObject({knownMinutes:24,watchedTotal:1,favourites:1,averageRating:9});
  });
});
