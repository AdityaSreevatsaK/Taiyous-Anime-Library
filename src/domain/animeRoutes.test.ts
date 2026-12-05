import {describe,expect,it} from 'vitest';
import {animeRoute,readAnimeRoute} from './animeRoutes';
describe('anime detail links',()=>{
  it('retains journal mode and encodes opaque IDs in fragments',()=>{
    const id='anime:one / 日本語';
    const url=new URL(animeRoute('/','?private=1',id),'https://example.test');
    expect(url.search).toBe('?private=1');
    expect(readAnimeRoute(url.hash)).toBe(id);
    expect(animeRoute('/','?local=1','')).toBe('/?local=1');
  });
  it('ignores unrelated or malformed fragments',()=>{
    for(const hash of ['','#other','#anime=','#anime=%','#anime='+'x'.repeat(201)])expect(readAnimeRoute(hash)).toBe('');
  });
});
