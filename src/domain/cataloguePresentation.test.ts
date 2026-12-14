import {describe,it,expect} from 'vitest';
import {cataloguePage,readPage} from './cataloguePage';
import {validTheme,themes} from './theme';
import {ratingLabel,ratingSummary} from './ratings';
describe('catalogue presentation',()=>{
 it('bounds the rendered page and clamps invalid pages',()=>{
  expect(cataloguePage(125,2)).toEqual({page:2,pages:3,start:60,end:120});
  expect(cataloguePage(125,99)).toEqual({page:3,pages:3,start:120,end:125});
  expect(cataloguePage(0,-1)).toEqual({page:1,pages:1,start:0,end:0});
  expect(readPage('2')).toBe(2);
  for(const invalid of [null,'0','-1','1.2','NaN','999999999999','1e3'])expect(readPage(invalid)).toBe(1);
 });
 it('accepts only the four selected theme identities',()=>{
  expect(themes.map(t=>t.id)).toEqual(['charcoal','plum','sage','sepia']);
  expect(validTheme('sage')).toBe('sage');expect(validTheme('unknown')).toBe('charcoal');
 });
 it('keeps the personal rating scale separate from missing values',()=>{
  expect(ratingSummary(10)).toBe('10/10 · Masterpiece');
  expect(ratingSummary(1)).toBe('1/10 · Terrible');
  for(const invalid of [undefined,0,2.5,11,NaN])expect(ratingLabel(invalid)).toBe('Unrated');
 });
});
