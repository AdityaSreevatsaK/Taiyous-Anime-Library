import { describe,expect,it } from 'vitest';
import { emptyLibrary } from './library';
import { addAnime,addSeason,addEpisode,renameAnime,updateSeasonAnnotation } from './catalogueCommands';
import { parseCsv,previewCsv,applyCsvSelection } from './csvImport';
const now='2026-11-29T00:00:00Z';
const ids=()=>{let n=0;return ()=>String(++n);};
describe('catalogue commands',()=>{
  it('creates franchises and seasons with stable independent ratings and no inferred watch history',()=>{
    const id=ids();
    let s=addAnime(emptyLibrary(),{title:'Example',rating:9,total:12,status:'completed'},id,now);
    const anime=s.entries[0]!;
    s=addSeason(s,anime.id,'Season 2',null,id);
    const season=s.entries[0]!.seasons[1]!;
    s=addEpisode(s,anime.id,season.id,'Episode 3',3,id);
    s=updateSeasonAnnotation(s,{animeId:anime.id,seasonId:season.id,rating:7,status:'watching'});
    s=renameAnime(s,anime.id,'Renamed');
    expect(s.entries[0]!.id).toBe(anime.id);
    expect(s.progress[0]!.rating).toBe(9);
    expect(s.progress[0]!.watchedEpisodeIds).toEqual([]);
    expect(s.seasonAnnotations[0]!.rating).toBe(7);
  });
});
describe('CSV import preview',()=>{
  it('handles quoted fields, CRLF, BOM and explicit status without backfilling',()=>{
    const table=parseCsv('\uFEFFTitle,Status,Rating,Episodes\r\n"Example, One",Completed,9,12\r\n"Example ""Two""",On Hold,,');
    const s=emptyLibrary();
    const preview=previewCsv(table,{title:0,status:1,rating:2,total:3},s);
    expect(preview[0]!.title).toBe('Example, One');
    expect(preview[1]!.entry?.status).toBe('paused');
    const result=applyCsvSelection(s,preview,[2,3],ids(),now);
    expect(result.entries).toHaveLength(2);
    expect(result.progress[0]!.watchedEpisodeIds).toEqual([]);
    expect(result.entries[1]!.seasons[0]!.regularEpisodeTotal).toBeNull();
  });
  it('rejects malformed CSV, inconsistent rows and invalid mappings',()=>{
    expect(()=>parseCsv('Title\n"bad')).toThrow();
    expect(()=>parseCsv('Title,Rating\nX')).toThrow();
    expect(()=>previewCsv(parseCsv('Title\nX'),{title:5},emptyLibrary())).toThrow();
  });
  it('flags duplicates and invalid values without mutating state',()=>{
    const s=emptyLibrary(),p=previewCsv(parseCsv('Title,Rating\nX,9\nx,7\nY,11'),{title:0,rating:1},s);
    expect(p[1]!.duplicate).toBe(true);
    expect(p[2]!.errors.length).toBeGreaterThan(0);
    expect(()=>applyCsvSelection(s,p,[2,3],ids(),now)).toThrow();
    expect(s.entries).toHaveLength(0);
    expect(applyCsvSelection(s,p,[2],ids(),now).entries).toHaveLength(1);
  });
});
