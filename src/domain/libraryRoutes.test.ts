import {describe,it,expect} from 'vitest';
import {catalogueUrl,readCatalogueView,defaultCatalogueView,shelfView,shelfUrl,detailUrl,canonicalJournalUrl,genreUrl,collectionUrl} from './libraryRoutes';
import {readAnimeRoute} from './animeRoutes';
describe('bookmarkable private routes',()=>{
 it('round-trips all status shelves and private filter state',()=>{
   for(const shelf of ['all','watching','planned','completed','paused','dropped','favourites','archived'] as const){
     const view=shelfView(shelf);expect(catalogueUrl(view)).toBe(shelfUrl(shelf));
     expect(readCatalogueView(shelfUrl(shelf),'')).toEqual(view);
   }
   const view={...defaultCatalogueView(),query:'私の anime & +',statusFilter:'watching',genreFilter:'Sci-Fi',collectionFilter:'collection:one',favouritesOnly:true,endingFilter:'Happy',rewatchFilter:'Yes',coverFilter:'missing',romanceFilter:'yes',sort:'recent',view:'list' as const};
   const url=new URL(catalogueUrl(view),'https://example.test');
   expect(url.search).toBe('');expect(url.pathname).toBe('/favourites');
   expect(readCatalogueView(url.pathname,url.hash)).toEqual(view);
   expect(genreUrl('Fantasy & adventure')).toBe('/genres#genre=Fantasy+%26+adventure');
   expect(collectionUrl('collection:one')).toBe('/collections#collection=collection%3Aone');
   const tagged={...defaultCatalogueView(),tagFilter:'Private tag'};
   const taggedUrl=new URL(catalogueUrl(tagged),'https://example.test');expect(taggedUrl.pathname).toBe('/tags');expect(taggedUrl.search).toBe('');expect(readCatalogueView(taggedUrl.pathname,taggedUrl.hash)).toEqual(tagged);
   expect(canonicalJournalUrl('/tags','#tag=Private+tag&page=3')).toBe('/tags#tag=Private+tag');
   expect(readCatalogueView('/all-anime','#page=3')).toEqual(defaultCatalogueView());
   expect(canonicalJournalUrl('/advanced-search','#q=Private+title&unknown=1')).toBe('/advanced-search#q=Private+title');
   expect(readCatalogueView('/advanced-search','#q=Private+title').query).toBe('Private title');
   expect(canonicalJournalUrl('/analytics','')).toBe('/analytics');expect(canonicalJournalUrl('/maintenance','')).toBe('/maintenance');
 });
 it('uses stable IDs and readable labels without transmitting titles or IDs',()=>{
   const url=new URL(detailUrl('anime:one & two','Kimi no 名は。'), 'https://example.test');
   expect(url.pathname).toBe('/anime');expect(url.search).toBe('');
   expect(readAnimeRoute(url.hash)).toBe('anime:one & two');
   expect(canonicalJournalUrl('/', '#anime=anime%3Aone')).toBe('/anime#anime=anime%3Aone');
   expect(canonicalJournalUrl(url.pathname,url.hash)).toBe(url.pathname+url.hash);
   expect(detailUrl('a','Same title')).not.toBe(detailUrl('b','Same title'));
   expect(readAnimeRoute(new URL(detailUrl('a','Renamed title'),'https://example.test').hash)).toBe('a');
 });
 it('rejects malformed, unknown and external routes without navigation outside the app',()=>{
   expect(canonicalJournalUrl('//evil.example','')).toBe('/');
   expect(canonicalJournalUrl('/api/auth/logout','')).toBe('/');
   expect(canonicalJournalUrl('/anime','#anime=%')).toBe('/anime');
   expect(readCatalogueView('/currently-watching','#status=dropped&cover=bad&romance=bad&sort=bad').statusFilter).toBe('watching');
   expect(readCatalogueView('/all-anime','#q='+ 'x'.repeat(201)).query).toBe('');
 });
});
