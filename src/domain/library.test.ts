import { describe, expect, it } from 'vitest';
import { entries, initialProgress, collections } from '../data/catalogue';
import { emptyLibrary, importLibrary, exportLibrary, decodeLibrary, MAX_IMPORT_BYTES, type LibrarySnapshot } from './library';
import { MemoryLibraryRepository, RevisionConflict } from './libraryRepository';

function fixture(): LibrarySnapshot {
  return {...emptyLibrary(), entries:structuredClone(entries), progress:structuredClone(initialProgress),
    collections:structuredClone(collections), seasonAnnotations:[{animeId:entries[0]!.id,seasonId:entries[0]!.seasons[0]!.id,status:'completed',rating:8}]};
}
describe('versioned anime library',()=>{
  it('round trips the existing catalogue, unknown watched IDs and independent season rating',()=>{
    const s=fixture(); s.progress[0]!.watchedEpisodeIds.push('missing:episode');
    expect(JSON.parse(exportLibrary(importLibrary(exportLibrary(s))))).toEqual(JSON.parse(exportLibrary(s)));
    expect(importLibrary(exportLibrary(s)).seasonAnnotations[0]!.rating).toBe(8);
    expect(importLibrary(exportLibrary(s)).progress[0]!.rating).toBe(9);
  });
  it('rejects unknown versions, unexpected fields and malformed arrays',()=>{
    expect(()=>decodeLibrary({...fixture(),schemaVersion:2})).toThrow();
    expect(()=>decodeLibrary({...fixture(),unexpected:true})).toThrow();
    expect(()=>decodeLibrary({...fixture(),entries:null})).toThrow();
    expect(()=>importLibrary('invalid JSON')).toThrow();
    expect(()=>importLibrary('x'.repeat(MAX_IMPORT_BYTES+1))).toThrow('size limit');
  });
  it('rejects duplicates, mismatched references and invalid ratings',()=>{
    const s=fixture(); s.entries.push(structuredClone(s.entries[0]!));
    expect(()=>decodeLibrary(s)).toThrow('duplicate');
    const a=fixture(); a.seasonAnnotations[0]!.rating=11;
    expect(()=>decodeLibrary(a)).toThrow();
    const b=fixture(); b.progress[0]!.watchedEpisodeIds.push(entries[1]!.seasons[0]!.episodes[0]!.id);
    expect(()=>decodeLibrary(b)).toThrow('another anime');
  });
  it('rejects edition and collection cycles',()=>{
    const s=fixture(); s.collections[0]!.parentId=s.collections[1]!.id;
    expect(()=>decodeLibrary(s)).toThrow('cycle');
    const e=fixture(); const eps=e.entries[0]!.seasons[0]!.episodes;
    eps[0]!.editionOfEpisodeId=eps[1]!.id; eps[1]!.editionOfEpisodeId=eps[0]!.id;
    expect(()=>decodeLibrary(e)).toThrow('cycle');
  });
  it('rejects unsafe artwork URLs',()=>{
    const s=fixture(); s.entries[0]!.artwork={url:'javascript:alert(1)',source:'test',licence:'test',attribution:'test'};
    expect(()=>decodeLibrary(s)).toThrow('unsafe');
  });
});
describe('revision safe repository',()=>{
  it('returns isolated snapshots, rejects stale writes, preserves saved state',async()=>{
    const r=new MemoryLibraryRepository();
    const a=await r.load(), b=await r.load();
    const saved=await r.save(a.revision,fixture());
    expect(saved.revision).toBe(1);
    await expect(r.save(b.revision,b)).rejects.toBeInstanceOf(RevisionConflict);
    saved.entries.length=0;
    expect((await r.load()).entries).toHaveLength(3);
  });
  it('does not overwrite valid data when validation fails',async()=>{
    const r=new MemoryLibraryRepository();
    const s=await r.save(0,fixture());
    const bad={...s,progress:[...s.progress,...s.progress]};
    await expect(r.save(1,bad)).rejects.toThrow();
    expect((await r.load()).revision).toBe(1);
  });
});
