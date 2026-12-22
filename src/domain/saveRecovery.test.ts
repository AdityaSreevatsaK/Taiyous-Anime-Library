import {describe,expect,it} from 'vitest';
import {SignInRequired,TransientFailure} from './cloudLibraryRepository';
import {decodeLibrary,emptyLibrary,type LibrarySnapshot} from './library';
import {RevisionConflict} from './libraryRepository';
import {emptyProgress} from './progress';
import {AUTOSAVE_DELAY,autosaveDelay,nextFailure,rebaseDraft,resumeAfterEdit,type SaveFailure} from './saveRecovery';
import type {AnimeEntry} from './types';

const entry=(id:string):AnimeEntry=>({kind:'anime',id,title:'Fictional '+id,aliases:[],genres:[],synopsis:'',seasons:[]});
const base=():LibrarySnapshot=>decodeLibrary({...emptyLibrary(),revision:1,entries:[entry('a'),entry('b')],progress:[emptyProgress('a'),emptyProgress('b')]});
const rate=(s:LibrarySnapshot,id:string,rating:number):LibrarySnapshot=>decodeLibrary({...s,progress:s.progress.map(p=>p.animeId===id?{...p,rating}:p)});

describe('save retry schedule',()=>{
  it('backs off after temporary failures and then stops',()=>{
    let failure:SaveFailure|null=null;
    const delays:Array<number|null>=[];
    for(let i=0;i<6;i++){failure=nextFailure(failure,new TransientFailure('Down'),1000);delays.push(autosaveDelay(failure,1000));}
    expect(delays).toEqual([5_000,15_000,45_000,120_000,null,null]);
  });
  it('does not schedule retries for permanent failures',()=>{
    expect(nextFailure(null,new Error('Rejected'),0)).toMatchObject({message:'Rejected',retryAt:null});
    expect(new SignInRequired()).not.toBeInstanceOf(TransientFailure);
    expect(new RevisionConflict()).not.toBeInstanceOf(TransientFailure);
  });
  it('resumes on the next edit without breaking a server rate limit',()=>{
    const stopped=nextFailure(null,new Error('Rejected'),0);
    expect(autosaveDelay(resumeAfterEdit(stopped,500),500)).toBe(AUTOSAVE_DELAY);
    const limited=nextFailure(null,new TransientFailure('Limited',60),0);
    expect(autosaveDelay(limited,0)).toBe(60_000);
    expect(autosaveDelay(resumeAfterEdit(limited,10_000),10_000)).toBe(50_000);
  });
  it('uses the ordinary autosave delay without a failure',()=>{
    expect(autosaveDelay(null,0)).toBe(AUTOSAVE_DELAY);
  });
});

describe('edits made during a save',()=>{
  it('returns the confirmed snapshot when nothing is pending',()=>{
    const submitted=rate(base(),'a',7),saved={...submitted,revision:2};
    expect(rebaseDraft(submitted,submitted,saved)).toBe(saved);
  });
  it('keeps the later edit and remote changes on the new revision',()=>{
    const submitted=rate(base(),'a',7),current=rate(submitted,'a',8),saved={...rate(submitted,'b',9),revision:3};
    const next=rebaseDraft(submitted,current,saved);
    expect(next).not.toBe(saved);
    expect(next.revision).toBe(3);
    expect(next.progress.map(p=>p.rating)).toEqual([8,9]);
  });
  it('reports a conflict instead of replacing an overlapping remote change',()=>{
    const submitted=rate(base(),'a',7),current=rate(submitted,'b',8),saved={...rate(submitted,'b',9),revision:3};
    expect(()=>rebaseDraft(submitted,current,saved)).toThrow(RevisionConflict);
  });
});
