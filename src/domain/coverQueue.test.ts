import {describe,it,expect} from 'vitest';
import {createCoverQueue} from './coverQueue';
describe('cover admission',()=>{
 it('bounds simultaneous requests and drains when slots finish',()=>{
   const admit=createCoverQueue(4);const starts:number[]=[];
   const stops=Array.from({length:8},(_,i)=>admit(()=>starts.push(i)));
   expect(starts).toEqual([0,1,2,3]);
   stops[0]!();expect(starts).toEqual([0,1,2,3,4]);
   stops[0]!();expect(starts).toEqual([0,1,2,3,4]);
   stops[1]!();expect(starts).toEqual([0,1,2,3,4,5]);
 });
 it('cancels queued offscreen work and prefers selected artwork',()=>{
   const admit=createCoverQueue(1);const starts:string[]=[];
   const a=admit(()=>starts.push('a'));
   const b=admit(()=>starts.push('b'));
   admit(()=>starts.push('c'));
   admit(()=>starts.push('detail'),true);
   b();a();expect(starts).toEqual(['a','detail']);
 });
});
