import {describe,expect,it} from 'vitest';
import {journalMode,pendingSignIn,rememberSignIn,clearSignIn,autoSignInAllowed,signedInRoute} from './journalEntry';
function storage():Storage {
  const values=new Map<string,string>();
  return {get length(){return values.size;},key:i=>[...values.keys()][i]??null,getItem:k=>values.get(k)??null,setItem:(k,v)=>{values.set(k,v);},removeItem:k=>{values.delete(k);},clear:()=>values.clear()};
}
describe('private journal entry',()=>{
  it('defaults to cloud on every production URL, including former demo and local flags',()=>{
    for(const q of ['','?private=1','?private=0','?demo=1','?local=1','?auth=signed-out']) {
      expect(journalMode('anime.example.test',q,false)).toBe('cloud');
      expect(journalMode('localhost',q,false)).toBe('cloud');
      expect(journalMode('anime.example.test',q,true)).toBe('cloud');
    }
    expect(journalMode('127.0.0.1','',true)).toBe('cloud');
    expect(journalMode('127.0.0.1','?demo=1',true)).toBe('demo');
    expect(journalMode('localhost','?local=1',true)).toBe('local');
    expect(journalMode('localhost','?private=1&demo=1',true)).toBe('cloud');
  });
  it('limits automatic sign-in and restores only a validated local detail ID after success',()=>{
    const s=storage();
    expect(autoSignInAllowed('',false)).toBe(true);
    expect(rememberSignIn(s,'#anime=anime%3Aone',1000)).toBe(true);
    const pending=pendingSignIn(s,1001);
    expect(pending?.id).toBe('anime:one');
    expect(autoSignInAllowed('',!!pending)).toBe(false);
    expect(autoSignInAllowed('?auth=signed-out',false)).toBe(false);
    expect(autoSignInAllowed('?auth=complete',false)).toBe(false);
    expect(signedInRoute('?auth=complete','',pending)).toBe('/anime#anime=anime%3Aone');
    expect(signedInRoute('?private=1','#anime=other',pending)).toBe('/anime#anime=other');
    expect(signedInRoute('','',pending)).toBe('/');
    expect(pendingSignIn(s,601001)).toBeUndefined();
    expect(signedInRoute('','',undefined,'/all-anime')).toBe('/all-anime');
    rememberSignIn(s,'',1000,'/all-anime');
    expect(signedInRoute('?auth=complete','',pendingSignIn(s,1001))).toBe('/all-anime');
    rememberSignIn(s,'#genre=Fantasy&status=watching',1000,'/genres');
    expect(signedInRoute('?auth=complete','',pendingSignIn(s,1001))).toBe('/genres#status=watching&genre=Fantasy');
    clearSignIn(s);expect(pendingSignIn(s,1001)).toBeUndefined();
  });
});
