import {describe,it,expect} from 'vitest';
import {defaultAdvancedCriteria,matchesAdvancedAnime} from './advancedSearch';
import {emptyProgress} from './progress';
import type {AnimeEntry} from './types';
const anime:AnimeEntry={kind:'anime',id:'a',title:'Fictional story',aliases:['Another name'],genres:['Fantasy'],synopsis:'',seasons:[]};
const progress={...emptyProgress('a'),rating:8,tags:['Comfort','Favourite'],comment:'Enjoyable romance',romance:true,ending:'Happy',rewatchValue:'Yes',favourite:true};
describe('private advanced anime search',()=>{
 it('requires the title or alias even under OR',()=>{expect(matchesAdvancedAnime(anime,progress,{...defaultAdvancedCriteria(),name:'Another',mode:'any',tags:['Comfort','Missing']})).toBe(true);expect(matchesAdvancedAnime(anime,progress,{...defaultAdvancedCriteria(),name:'Unrelated',mode:'any',favourites:true})).toBe(false);});
 it('combines only active optional criteria',()=>{expect(matchesAdvancedAnime(anime,progress,{...defaultAdvancedCriteria(),tags:['Comfort','Missing']})).toBe(false);expect(matchesAdvancedAnime(anime,progress,{...defaultAdvancedCriteria(),tags:['Comfort','Missing'],mode:'any'})).toBe(true);expect(matchesAdvancedAnime(anime,progress,{...defaultAdvancedCriteria(),comments:'ROMANCE',genre:'Fantasy',minRating:7,romance:'yes',ending:'Happy',rewatch:'Yes'})).toBe(true);});
 it('includes unrated entries unless a rating range is active',()=>{expect(matchesAdvancedAnime(anime,undefined,defaultAdvancedCriteria())).toBe(true);expect(matchesAdvancedAnime(anime,undefined,{...defaultAdvancedCriteria(),minRating:1})).toBe(false);});
});
