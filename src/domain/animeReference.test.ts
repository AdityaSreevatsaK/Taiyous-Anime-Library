import {describe,it,expect} from 'vitest';
import {indexRecords} from './animeReference';
const index=indexRecords([
  {id:0,title:'Amber Harbour',aliases:['Gold Harbour'],format:'TV',studios:[],related:[]},
  {id:1,title:'Gold Harbour',aliases:['Amber Harbour'],format:'MOVIE',studios:[],related:[]},
  {id:2,title:'Silver Harbour',aliases:[],format:'OVA',studios:[],related:[]},
]);
describe('multilingual reference review',()=>{
  it('uses explicit format qualifiers across aliases and preserves ambiguity otherwise',()=>{
    expect(index.lookup(['Gold Harbour (Movie)','Amber Harbour']).map(r=>r.id)).toEqual([1]);
    expect(index.lookup(['Amber Harbour [OVA]'])).toEqual([]);
    expect(index.suggest('Gold Harbour').map(r=>r.id)).toEqual([1,0]);
  });
  it('offers spelling suggestions only for manual review',()=>{
    expect(index.lookup(['Sillver Harbour'])).toEqual([]);
    expect(index.suggest('Sillver Harbour')[0]?.id).toBe(2);
    expect(index.suggest('unrelated')).toEqual([]);
  });
});
