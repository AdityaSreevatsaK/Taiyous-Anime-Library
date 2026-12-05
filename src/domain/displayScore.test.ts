import {describe,it,expect} from 'vitest';
import {displayScore} from './displayScore';
describe('community score formatting',()=>{
  it('rounds long provider averages without trailing zeroes',()=>{
    expect(displayScore(7.482727272727273)).toBe('7.5');
    expect(displayScore(6.675000000000001)).toBe('6.7');
    expect(displayScore(4.616)).toBe('4.6');
    expect(displayScore(7.05)).toBe('7.1');
    expect(displayScore(7.0)).toBe('7');
    expect(displayScore(9.99)).toBe('10');
    expect(displayScore(0)).toBe('0');
  });
  it('rejects malformed or out-of-range scores',()=>{
    for(const v of [undefined,null,NaN,Infinity,-1,11,'7.5'])expect(displayScore(v)).toBeUndefined();
  });
});
