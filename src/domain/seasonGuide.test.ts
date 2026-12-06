import {describe,it,expect} from 'vitest';
import {seasonGuide,seasonCount} from './seasonGuide';
import type {AnimeEntry} from './types';
const entry:AnimeEntry={kind:'anime',id:'fixture',title:'Synthetic series',aliases:[],genres:[],synopsis:'',seasons:[]};
describe('season guide',()=>{
 it('reports the reviewed original franchise separately from the provider spin-off',()=>{
  const a={...entry,metadataSources:[{provider:'tvmaze' as const,externalId:5195,retrievedAt:'2026-01-01',listedEpisodeCount:52,seasonCounts:[1,2,3,4].map(season=>({season,episodes:13}))}]};
  const before=JSON.stringify(a);const g=seasonGuide(a);
  expect(seasonCount(g)).toBe(3);expect(g.total).toBe(40);expect(g.seasons.map(s=>s.episodes)).toEqual([13,13,14]);expect(g.note).toContain('spin-off');expect(JSON.stringify(a)).toBe(before);
 });
 it('shows stored provider counts in order and distinguishes specials',()=>{
  const g=seasonGuide({...entry,metadataSources:[{provider:'tvmaze',externalId:10,retrievedAt:'2026-01-01',listedEpisodeCount:26,seasonCounts:[{season:2,episodes:12},{season:0,episodes:1},{season:1,episodes:13}]}]});
  expect(g.seasons.map(s=>s.number)).toEqual([0,1,2]);expect(seasonCount(g)).toBe(2);expect(g.total).toBe(26);
 });
 it('never fabricates a season count from reference or provider totals',()=>{
  const g=seasonGuide(entry,12);expect(g.total).toBe(12);expect(seasonCount(g)).toBeUndefined();
  expect(seasonGuide(entry).total).toBeUndefined();
 });
});
