import {describe,it,expect} from 'vitest';
import {emptyLibrary,decodeLibrary,type LibrarySnapshot} from './library';
import {emptyProgress} from './progress';
import {RevisionConflict,type LibraryRepository} from './libraryRepository';
import {reconcileLibrary,saveReconciled,type UnconfirmedSave} from './reconcileLibrary';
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

describe('saves with a lost reply',()=>{
 /** Compare-and-swap server. Replies to the listed writes are lost after they are applied. */
 const server=(initial:LibrarySnapshot,...lost:number[])=>{
  const state={saved:initial,writes:0};
  const repo:LibraryRepository={load:async()=>state.saved,save:async(rev,next)=>{
   state.writes++;
   if(rev!==state.saved.revision)throw new RevisionConflict();
   state.saved=decodeLibrary({...next,revision:rev+1});
   if(lost.includes(state.writes))throw new Error('Reply lost');
   return state.saved;
  }};
  return {state,repo};
 };
 const ratings=(s:LibrarySnapshot)=>s.progress.map(p=>p.rating);
 it('saves further edits to the same record after repeated lost replies',async()=>{
  const b=base(),{state,repo}=server(b,1,3),unconfirmed:UnconfirmedSave[]=[];
  await expect(saveReconciled(repo,b,rating(b,'a',7),true,unconfirmed)).rejects.toThrow('Reply lost');
  await expect(saveReconciled(repo,b,rating(b,'a',8),true,unconfirmed)).rejects.toThrow('Reply lost');
  const saved=await saveReconciled(repo,b,rating(b,'a',9),true,unconfirmed);
  expect(ratings(saved)).toEqual([9,undefined]);expect(saved).toBe(state.saved);
 });
 it('keeps another device\'s change that was merged into the lost save',async()=>{
  const b=base(),{repo}=server({...rating(b,'b',5),revision:2},2),unconfirmed:UnconfirmedSave[]=[];
  await expect(saveReconciled(repo,b,rating(b,'a',7),true,unconfirmed)).rejects.toThrow('Reply lost');
  const saved=await saveReconciled(repo,b,rating(b,'a',8),true,unconfirmed);
  expect(ratings(saved)).toEqual([8,5]);
 });
 it('still reports another device\'s overlapping change and never overwrites it',async()=>{
  // The draft still holds the unconfirmed rating, so trusting that write unproven would silently drop it.
  const b=base(),first=rating(b,'a',7),edited=rating(first,'b',8);
  // The unanswered write was never applied; another device used that revision instead.
  const other={...rating(b,'a',3),revision:2},missed=server(other);
  await expect(saveReconciled(missed.repo,b,edited,true,[{draft:first,sent:first}])).rejects.toBeInstanceOf(RevisionConflict);
  expect(missed.state.saved).toBe(other);
  // The write was applied, then another device changed the same record.
  const later={...rating(b,'a',3),revision:3},replaced=server(later);
  await expect(saveReconciled(replaced.repo,b,edited,true,[{draft:first,sent:first}])).rejects.toBeInstanceOf(RevisionConflict);
  expect(replaced.state.saved).toBe(later);
 });
});
