import {expect,test} from '@playwright/test';
const origin='https://static.tvmaze.com';
const entries=Array.from({length:125},(_,i)=>({
 kind:'anime',id:'cover-'+i,title:'Fictional title '+String(i).padStart(3,'0'),
 aliases:[],genres:['Fantasy'],synopsis:'',seasons:[],
 artwork:{url:origin+'/uploads/images/medium_portrait/fixture/'+i+'.jpg',source:'TVmaze',licence:'Test',attribution:'Test'},
 metadataSources:[{provider:'tvmaze',externalId:i+1,retrievedAt:'2026-01-01',communityRating:8}],
}));
const fixture={schemaVersion:1,mediaKind:'anime',revision:1,entries,progress:[],collections:[],seasonAnnotations:[]};
const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jKj8AAAAASUVORK5CYII=','base64');
test('catalogue requests only viewport covers, not per-title metadata',async({page})=>{
 await page.setViewportSize({width:390,height:800});
 await page.route('**/api/library',r=>r.fulfill({json:fixture}));
 const calls:string[]=[];let pending=0,peak=0,release!:()=>void;
 const gate=new Promise<void>(resolve=>{release=resolve;});
 const metadata:string[]=[];
 page.on('request',r=>{if(r.url().includes('/api/metadata/'))metadata.push(r.url());});
 await page.route(origin+'/**',async r=>{
   calls.push(r.request().url());pending++;peak=Math.max(peak,pending);
   await gate;pending--;
   await r.fulfill({contentType:'image/png',body:image});
 });
 try{
   await page.goto('/all-anime');
   await expect(page.locator('.series-card')).toHaveCount(125);
   await expect.poll(()=>calls.length).toBeGreaterThan(0);
   expect(calls.length).toBeLessThanOrEqual(4);
   expect(calls).not.toContain(entries[124]!.artwork.url);
   expect(await page.locator('.series-card img[src^="https://"]').count()).toBeLessThanOrEqual(4);
   release();
   await page.locator('.series-card').last().scrollIntoViewIfNeeded();
   await expect.poll(()=>calls.includes(entries[124]!.artwork.url)).toBe(true);
   expect(peak).toBeLessThanOrEqual(4);
   expect(metadata).toEqual([]);
 }finally{release();}
});
test('direct detail entry never downloads the hidden catalogue covers',async({page})=>{
 await page.route('**/api/library',r=>r.fulfill({json:fixture}));
 const calls:string[]=[];
 await page.route(origin+'/**',r=>{calls.push(r.request().url());return r.fulfill({contentType:'image/png',body:image});});
 await page.goto('/anime#anime=cover-42');
 await expect(page.getByRole('heading',{name:entries[42]!.title,exact:true})).toBeVisible();
 await expect.poll(()=>calls.length).toBeGreaterThan(0);
 await expect(page.locator('.catalogue img[src^="https://"]')).toHaveCount(0);
 expect([...new Set(calls)]).toEqual([entries[42]!.artwork.url]);
});
test('home loads three featured covers rather than eagerly probing every candidate',async({page})=>{
 await page.route('**/api/library',r=>r.fulfill({json:{...fixture,entries:entries.map(e=>({...e,genres:[]}))}}));
 const calls:string[]=[];
 await page.route(origin+'/**',r=>{calls.push(r.request().url());return r.fulfill({contentType:'image/png',body:image});});
 await page.goto('/');
 await expect(page.getByRole('heading',{name:'Where stories come alive.'})).toBeVisible();
 await expect(page.locator('.home-gallery .home-jacket:not(.home-jacket-pending)')).toHaveCount(3);
 expect(new Set(calls).size).toBe(3);
});
