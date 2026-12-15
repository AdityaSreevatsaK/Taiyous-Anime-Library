import {describe,it,expect} from 'vitest';
import {validTheme,themes} from './theme';
import {ratingLabel,ratingSummary} from './ratings';
describe('catalogue presentation',()=>{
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
