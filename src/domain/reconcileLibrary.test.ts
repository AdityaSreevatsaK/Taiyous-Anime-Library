import {describe,it,expect} from 'vitest';
import {emptyLibrary,decodeLibrary,type LibrarySnapshot} from './library';
import {emptyProgress} from './progress';
import {RevisionConflict,type LibraryRepository} from './libraryRepository';
import {reconcileLibrary,saveReconciled} from './reconcileLibrary';
import type {AnimeEntry} from './types';
const entry=(id:string):AnimeEntry=>({kind:'anime',id,title:'Fictional '+id,aliases:[],genres:[],synopsis:'',seasons:[]});
const base=():LibrarySnapshot=>decodeLibrary({...emptyLibrary(),revision:1,entries:[entry('a'),entry('b')],progress:[emptyProgress('a'),emptyProgress('b')]});
const rating=(s:LibrarySnapshot,id:string,value:number)=>({...s,progress:s.progress.map(p=>p.animeId===id?{...p,rating:value}:p)});
describe('three-way library reconciliation',()=>{
 it('preserves two different title edits and unrelated metadata',()=>{
  const b=base(),d=rating(b,'a',8),r={...rating(b,'b',9),revision:2,entries:b.entries.map(e=>e.id==='a'?{...e,releaseYear:2020}:e)};
  const result=reconcileLibrary(b,d,r);
  expect(result.revision).toBe(2);expect(result.progress.map(p=>p.rating)).toEqual([8,9]);expect(result.entries[0]?.releaseYear).toBe(2020);expect(b.progress[0]?.rating).toBeUndefined();
 });
 it('rejects competing changes to the same record',()=>{
  const b=base();expect(()=>reconcileLibrary(b,rating(b,'a',8),{...rating(b,'a',9),revision:2})).toThrow(RevisionConflict);
 });
 it('accepts identical edits and independent archive memberships',()=>{
  const b=base(),d={...rating(b,'a',8),archivedAnimeIds:['a']},r={...rating(b,'a',8),revision:2,archivedAnimeIds:['b']};
  expect(reconcileLibrary(b,d,r).archivedAnimeIds).toEqual(['b','a']);
 });
 it('merges separate additions, does not resurrect remotely deleted records',()=>{
  const b=base(),d={...b,entries:[...b.entries,entry('c')]},r={...b,revision:2,entries:[entry('b'),entry('d')],progress:[emptyProgress('b')]};
  expect(reconcileLibrary(b,d,r).entries.map(e=>e.id)).toEqual(['b','d','c']);
 });
 it('rejects a reference broken by independent changes',()=>{
  const b=decodeLibrary({...base(),collections:[{id:'x',title:'X'}]});
  const d={...b,progress:b.progress.map(p=>p.animeId==='a'?{...p,collectionIds:['x']}:p)};
  expect(()=>reconcileLibrary(b,d,{...b,revision:2,collections:[]})).toThrow(RevisionConflict);
 });
 it('retries using the original ancestor, preserving subsequent remote changes',async()=>{
  const b=base(),d=rating(b,'a',8);
  let remote={...rating(b,'b',9),revision:2},writes=0;
  const repo:LibraryRepository={load:async()=>remote,save:async(rev,s)=>{
   writes++;
   if(rev!==remote.revision)throw new RevisionConflict();
   if(writes===2){remote={...remote,revision:3,entries:[...remote.entries,entry('c')]};throw new RevisionConflict();}
   remote={...s,revision:rev+1};return remote;
  }};
  const result=await saveReconciled(repo,b,d);
  expect(writes).toBe(3);expect(result.revision).toBe(4);expect(result.entries.map(e=>e.id)).toEqual(['a','b','c']);expect(result.progress.map(p=>p.rating)).toEqual([8,9]);
 });
 it('does not rebase full replacement restores or endlessly retry',async()=>{
  const b=base();let writes=0,reads=0;
  const repo:LibraryRepository={load:async()=>({...b,revision:++reads+1}),save:async()=>{writes++;throw new RevisionConflict();}};
  await expect(saveReconciled(repo,b,b,false)).rejects.toBeInstanceOf(RevisionConflict);
  expect(writes).toBe(1);expect(reads).toBe(0);
  await expect(saveReconciled(repo,b,b)).rejects.toBeInstanceOf(RevisionConflict);
  expect(writes).toBe(5);expect(reads).toBe(3);
 });
});
