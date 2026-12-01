import { describe,expect,it } from 'vitest';
import { emptyLibrary,exportLibrary,importLibrary } from './library';
import { addAnime,setArchived,addSeason,addEpisode,editMetadata } from './catalogueCommands';
import { applyMetadata,normaliseTvmazeResults,normaliseTvmazeDetail,safePoster,exactCandidate } from './metadata';
describe('optional metadata and reversible archive',()=>{
  it('normalises only supported animation records and fills blank fields without overriding owner values',()=>{
    const matches=normaliseTvmazeResults([{show:{id:42,name:'Example',type:'Animation',premiered:'2024-04-01',genres:['Adventure'],language:'Japanese'}},{show:{id:43,name:'Other',type:'Scripted'}}]);
    expect(matches).toHaveLength(1);
    let n=0;const id=()=>String(++n);
    let s=addAnime(emptyLibrary(),{title:'Owner title',rating:10},id,'2026-01-01');
    const a=s.entries[0]!;
    s=editMetadata(s,a.id,{genres:['Manual'],aliases:[],synopsis:'Private note',releaseYear:2020});
    s=applyMetadata(s,a.id,matches[0]!,'2026-01-02');
    expect(s.entries[0]!.title).toBe('Owner title');
    expect(s.entries[0]!.genres).toEqual(['Manual']);
    expect(s.entries[0]!.releaseYear).toBe(2020);
    expect(s.entries[0]!.metadataSources?.[0]?.externalId).toBe(42);
    expect(s.progress[0]!.rating).toBe(10);
    s=addSeason(s,a.id,'Film',null,id,'film');
    const film=s.entries[0]!.seasons[1]!;
    expect(film.regularEpisodeTotal).toBe(1);
    s=addEpisode(s,a.id,film.id,'Special',undefined,id,'special');
    expect(s.entries[0]!.seasons[1]!.episodes[0]!.kind).toBe('special');
    s=setArchived(s,a.id,true);
    s=importLibrary(exportLibrary(s));
    expect(s.archivedAnimeIds).toEqual([a.id]);
    expect(s.progress[0]!.rating).toBe(10);
    expect(setArchived(s,a.id,false).archivedAnimeIds).toEqual([]);
  });
});

it('keeps provider rating and episode listing separate from personal history',()=>{const show={id:12,name:'Example',type:'Animation',language:'Japanese',rating:{average:8.4},image:{medium:'https://static.tvmaze.com/uploads/images/medium_portrait/1/2.jpg'},_embedded:{episodes:[{id:1,season:1},{id:2,season:2}]}};const candidate=normaliseTvmazeDetail(show,12);expect(candidate.listedEpisodeCount).toBe(2);expect(candidate.seasonCounts).toEqual([{season:1,episodes:1},{season:2,episodes:1}]);expect(exactCandidate(['example'],[candidate])).toEqual(candidate);expect(exactCandidate(['example'],[candidate,{...candidate,externalId:13}])).toBeUndefined();let n=0;const before=addAnime(emptyLibrary(),{title:'Example',rating:10,status:'completed'},()=>String(++n),'2026-12-02');const after=applyMetadata(before,before.entries[0]!.id,candidate,'2026-12-02');expect(after.progress).toEqual(before.progress);expect(after.entries[0]!.seasons).toEqual(before.entries[0]!.seasons);expect(after.entries[0]!.metadataSources?.[0]?.communityRating).toBe(8.4);expect(after.entries[0]!.artwork?.url).toBe(candidate.poster);expect(importLibrary(exportLibrary(after))).toEqual(after);expect(safePoster('https://static.tvmaze.com.evil.test/uploads/images/a.jpg')).toBeUndefined();expect(safePoster('https://static.tvmaze.com/uploads/images/a.jpg?tracking=1')).toBeUndefined();expect(()=>normaliseTvmazeDetail(show,13)).toThrow();});
