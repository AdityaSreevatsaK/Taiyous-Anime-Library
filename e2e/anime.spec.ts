import { expect, test } from '@playwright/test';
import { sampleWorkbook, personalWorkbook } from './fixtures/workbook';

test('synthetic catalogue is functional without private metadata requests', async ({ page }) => {
  const remoteRequests: string[] = [];
  page.on('request', request => {
    if (!request.url().startsWith('http://127.0.0.1:4173/')) remoteRequests.push(request.url());
  });
  await page.goto('/?demo=1');
  await expect(page.getByText('Synthetic demo')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Browse your catalogue' })).toBeVisible();
  await expect(page.getByText('The Azure Archive').first()).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search titles or aliases' }).fill('Garden of Hours');
  await expect(page.getByRole('link', { name: /The Clockwork Garden/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /The Azure Archive/ })).toHaveCount(0);
  expect(remoteRequests).toEqual([]);
});

test('keyboard selection and single-episode progress never backfills the series', async ({ page }) => {
  await page.goto('/?demo=1');
  const series = page.getByRole('link', { name: /The Clockwork Garden/ });
  await series.focus();
  await series.press('Enter');
  await expect(page.getByRole('heading', { name: 'The Clockwork Garden' })).toBeVisible();
  const first = page.getByRole('checkbox', { name: /Seeds of Time/ });
  const second = page.getByRole('checkbox', { name: /The Last Hour/ });
  await expect(first).not.toBeChecked();
  await expect(second).not.toBeChecked();
  await first.check();
  await expect(first).toBeChecked();
  await expect(second).not.toBeChecked();
  await expect(page.getByLabel('Watching status')).toHaveValue('watching');
  await first.uncheck();
  await expect(second).not.toBeChecked();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'The Clockwork Garden' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /Seeds of Time/ })).not.toBeChecked();
});

test('specials can be toggled independently of regular episodes', async ({ page }) => {
  await page.goto('/?demo=1');
  await page.getByRole('link',{name:/The Azure Archive/}).click();
  await page.getByRole('region',{name:'Personal episode tracking'}).getByText('Specials & OVAs',{exact:true}).click();
  const ova = page.getByRole('checkbox', { name: /Night at the Lantern Festival/ });
  const regular = page.getByRole('checkbox', { name: /A Map in the Sky/ });
  await expect(ova).toBeChecked();
  await expect(regular).toBeChecked();
  await ova.uncheck();
  await expect(regular).toBeChecked();
  await expect(ova).not.toBeChecked();
});

test('status filter, ratings and tags work with local-only demo state', async ({ page }) => {
  const duplicateKeyWarnings:string[]=[];
  page.on('console',message=>{if(/encountered two children with the same key/i.test(message.text()))duplicateKeyWarnings.push(message.text());});
  await page.goto('/?demo=1');
  await page.getByRole('link',{name:/The Azure Archive/}).click();
  const tagEditor=page.locator('.detail-content .notes-section .tags-editor');
  const collectionPicker=page.locator('.detail-content .notes-section .collection-picker');
  await expect(tagEditor).toHaveCount(1);
  await expect(collectionPicker).toHaveCount(1);
  await page.getByLabel('My rating',{exact:true}).selectOption('10');
  await expect(page.getByLabel('My rating',{exact:true})).toHaveValue('10');
  await page.getByText('Personal notes, tags & collections',{exact:true}).click();
  await expect(tagEditor).toHaveCount(1);
  await expect(collectionPicker).toHaveCount(1);
  const tagInput=tagEditor.locator('input[type="text"][aria-label="Add personal tags"]');
  await expect(tagInput).toHaveCount(1);
  await expect(tagInput).toBeVisible();
  await tagInput.fill('Rewatch, Favourite');
  await tagEditor.getByRole('button', { name: 'Add tags',exact:true }).click();
  await expect(page.getByRole('button',{name:'Remove tag Rewatch',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Remove tag Rewatch',exact:true}).click();
  await expect(page.getByRole('button',{name:'Remove tag Rewatch',exact:true})).toHaveCount(0);
  await expect(tagEditor.getByRole('button',{name:'Remove tag Favourite',exact:true})).toBeVisible();
  await expect(tagEditor.getByRole('button',{name:'Remove tag Comfort watch',exact:true})).toBeVisible();
  await expect(tagEditor).toHaveCount(1);
  await expect(collectionPicker).toHaveCount(1);
  await page.getByLabel('Watching status').selectOption('paused');
  await expect(tagEditor).toHaveCount(1);
  await expect(collectionPicker).toHaveCount(1);
  expect(duplicateKeyWarnings).toEqual([]);
  await page.getByRole('button',{name:/Back to catalogue/}).click();
  await page.getByText('Filters and sorting').click();
  await page.getByLabel('Watch status').selectOption('paused');
  await expect(page.getByRole('link', { name: /The Azure Archive/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /The Clockwork Garden/ })).toHaveCount(0);
});

for (const width of [320, 375, 390, 768, 960, 1280, 1860]) {
  test('no horizontal overflow at ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.goto('/?demo=1');
    await expect(page.getByRole('heading', { name: 'Browse your catalogue' })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(overflow).toBe(false);
    await page.getByRole('link',{name:/The Azure Archive/}).click();
    await expect(page.getByRole('heading',{name:'The Azure Archive',exact:true})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth)).toBe(false);
  });
}

test('local journal creates franchises and persists an explicitly saved season rating', async ({page})=>{
  await page.goto('/?local=1');
  await expect(page.getByText('Local journal · not signed in')).toBeVisible();
  await page.getByRole('button',{name:'+ Add anime',exact:true}).click();
  await page.getByLabel('Anime title',{exact:true}).fill('Local fictional example');
  await page.getByLabel('First season',{exact:true}).fill('First arc');
  await page.getByRole('button',{name:'Create anime',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Local fictional example'})).toBeVisible();
  await page.getByLabel('First arc rating',{exact:true}).selectOption('8');
  await page.getByRole('button',{name:'Save library',exact:true}).click();
  await expect(page.getByRole('status').filter({hasText:'Saved on this device.'})).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading',{name:'Local fictional example',exact:true})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Local fictional example'})).toBeVisible();
  await expect(page.getByLabel('First arc rating',{exact:true})).toHaveValue('8');
  await page.goto('/?demo=1');
  await expect(page.getByText('Synthetic demo')).toBeVisible();
  await expect(page.getByRole('link',{name:/Local fictional example/})).toHaveCount(0);
});
test('sample CSV preview imports explicitly selected fictional rows only',async({page})=>{
  await page.goto('/?demo=1');
  await page.getByText('Library tools',{exact:true}).click();
  await page.getByRole('button',{name:'Try sample import'}).click();
  await page.getByRole('button',{name:'Load sample CSV'}).click();
  await expect(page.getByText('2 selected of 2 rows.',{exact:false})).toBeVisible();
  await page.getByRole('checkbox',{name:/The Silver Orchard/}).uncheck();
  await page.getByRole('button',{name:'Import selected rows'}).click();
  await expect(page.getByRole('link',{name:/The Lantern Voyage/})).toBeVisible();
  await expect(page.getByRole('link',{name:/The Silver Orchard/})).toHaveCount(0);
});

test('startup matches Novel Library centred diamond and does not request banner artwork',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('taiyou-anime-theme','plum'));
  const fixture={schemaVersion:1,mediaKind:'anime',revision:1,entries:[{kind:'anime',id:'startup-fixture',title:'Fictional startup title',aliases:[],genres:[],synopsis:'',seasons:[]}],progress:[],collections:[],seasonAnnotations:[]};
  let release!:()=>void;
  const gate=new Promise<void>(resolve=>{release=resolve;});
  const artwork:string[]=[];
  page.on('request',request=>{if(new URL(request.url()).pathname.startsWith('/art/'))artwork.push(request.url());});
  await page.route('**/api/library',async route=>{await gate;await route.fulfill({json:fixture});});
  try{
    await page.goto('/all-anime',{waitUntil:'domcontentloaded'});
    const bootstrap=page.locator('.library-bootstrap');
    await expect(bootstrap).toBeVisible();
    await expect(bootstrap).toHaveAttribute('role','status');
    await expect(bootstrap).toHaveAttribute('aria-live','polite');
    await expect(bootstrap.locator('.library-bootstrap-mark')).toHaveText('✦');
    await expect(bootstrap.locator('.library-bootstrap-mark')).toHaveAttribute('aria-hidden','true');
    await expect(bootstrap.locator('strong')).toHaveText("Taiyou's Anime Library");
    await expect(bootstrap).toContainText('Opening your private library…');
    await expect(page.locator('html')).toHaveAttribute('data-theme','plum');
    await expect(bootstrap).toHaveCSS('background-color','rgb(33, 27, 42)');
    await expect(bootstrap.locator('.library-bootstrap-mark')).toHaveCSS('color','rgb(226, 179, 223)');
    for(const width of [320,390,768,1860]){
      await page.setViewportSize({width,height:850});
      await expect.poll(()=>bootstrap.evaluate(el=>{
        const first=el.firstElementChild!.getBoundingClientRect(),last=el.lastElementChild!.getBoundingClientRect();
        return Math.abs((first.top+last.bottom)/2-innerHeight/2);
      })).toBeLessThan(2);
      await expect.poll(()=>bootstrap.locator('.library-bootstrap-mark').evaluate(el=>{
        const rect=el.getBoundingClientRect();return Math.abs((rect.left+rect.right)/2-innerWidth/2);
      })).toBeLessThan(2);
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    }
    expect(artwork).toEqual([]);
    await expect(page.locator('.masthead,.series-card')).toHaveCount(0);
    release();
    await expect(page.getByRole('link',{name:/Fictional startup title/})).toBeVisible();
    await expect(bootstrap).toHaveCount(0);
  }finally{release();}
});

test('private journal fails closed without configuration and offers login only after 401',async({page})=>{
  await page.route('**/api/library',route=>route.fulfill({status:503,contentType:'application/json',body:'{"error":"not configured"}'}));
  await page.goto('/all-anime?private=1');
  await expect(page.getByText('Private cloud is not configured.')).toBeVisible();
  await expect(page.locator('.library-bootstrap')).toBeVisible();
  await expect(page.getByRole('button',{name:'Try again',exact:true})).toBeVisible();
  await expect(page.locator('.masthead')).toHaveCount(0);
  await expect(page.getByRole('link',{name:'Sign in with Hugging Face'})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'+ Add anime',exact:true})).toHaveCount(0);
  await page.unroute('**/api/library');
  await page.route('**/api/library',route=>route.fulfill({status:401,contentType:'application/json',body:'{"error":"sign-in required"}'}));
  await page.goto('/?auth=signed-out');
  await expect(page.getByRole('link',{name:'Sign in with Hugging Face'})).toBeVisible();
  await expect(page.getByRole('button',{name:'+ Add anime',exact:true})).toHaveCount(0);
});

test('native XLSX import selects the intended worksheet and saves an independent local catalogue',async({page})=>{
  await page.goto('/?local=1');
  await page.getByText('Library tools',{exact:true}).click();
  await page.getByRole('button',{name:'Import / restore'}).click();
  await page.getByLabel('Excel or CSV file').setInputFiles({name:'synthetic.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:sampleWorkbook()});
  await expect(page.getByLabel('Worksheet',{exact:true})).toBeVisible();
  await page.getByLabel('Worksheet',{exact:true}).selectOption({label:'Second'});
  await expect(page.getByRole('checkbox',{name:/Second fictional anime/})).toBeChecked();
  await page.getByRole('button',{name:'Import selected rows'}).click();
  await expect(page.getByRole('link',{name:/Second fictional anime/})).toBeVisible();
  await expect(page.getByRole('link',{name:/First fictional anime/})).toHaveCount(0);
  await page.getByRole('link',{name:/Second fictional anime/}).click();
  await expect(page.getByLabel('My rating',{exact:true})).toHaveValue('9');
  await expect(page.getByRole('status').filter({hasText:'Saved on this device.'})).toBeVisible();
});

test('archive and restore preserve an existing fictional franchise and rating',async({page})=>{
  await page.goto('/?demo=1');
  await page.getByRole('link',{name:/The Azure Archive/}).click();
  await page.getByLabel('My rating',{exact:true}).selectOption('10');
  await page.getByText('Manage anime information',{exact:true}).click();
  await page.getByRole('button',{name:'Move to archive',exact:true}).click();
  await expect(page.getByRole('link',{name:/The Azure Archive/})).toHaveCount(0);
  await page.getByText('Library tools',{exact:true}).click();
  await page.getByRole('button',{name:'Archived (1)',exact:true}).click();
  await page.getByRole('link',{name:/The Azure Archive/}).click();
  await expect(page.getByRole('heading',{name:'The Azure Archive'})).toBeVisible();
  await expect(page.getByLabel('My rating',{exact:true})).toHaveValue('10');
  await page.getByText('Manage anime information',{exact:true}).click();
  await page.getByRole('button',{name:'Restore to library',exact:true}).click();
  await page.getByRole('button',{name:'Back to library',exact:true}).click();
  await expect(page.getByRole('link',{name:/The Azure Archive/})).toBeVisible();
});

test('private journal uses revision-aware transport without writing local browser state',async({page})=>{
  let stored={schemaVersion:1,mediaKind:'anime',revision:0,entries:[],progress:[],seasonAnnotations:[],collections:[]};
  await page.route('**/api/library',async route=>{
    if(route.request().method()==='PUT'){
      const submitted=route.request().postDataJSON();
      expect(submitted.revision).toBe(stored.revision);
      stored={...submitted,revision:stored.revision+1};
    }
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(stored)});
  });
  await page.goto('/all-anime?private=1');
  await expect(page.getByRole('button',{name:'Cloud settings, connected'})).toBeVisible();
  await page.getByRole('button',{name:'Master controls',exact:true}).click();
  await page.getByRole('button',{name:'+ Add anime',exact:true}).click();
  await page.getByLabel('Anime title',{exact:true}).fill('Cloud test franchise');
  await page.getByRole('button',{name:'Create anime',exact:true}).click();
  await expect(page.getByRole('status').filter({hasText:'Anime added.'})).toBeVisible();
  expect(stored.revision).toBe(1);
  await page.reload();
  await expect(page.getByRole('heading',{name:'Cloud test franchise',exact:true})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Cloud test franchise',exact:true})).toBeVisible();
  await page.goto('/?local=1');
  await expect(page.getByText('Local journal · not signed in',{exact:true})).toBeVisible();
  await expect(page.getByRole('link',{name:/Cloud test franchise/})).toHaveCount(0);
});

test('favourites and collection management preserve the franchise and its history',async({page})=>{
  await page.goto('/?demo=1');
  await page.getByRole('link',{name:/The Azure Archive/}).click();
  await page.getByRole('button',{name:'Add to favourites',exact:true}).click();
  await page.getByRole('button',{name:'Favourites (1)',exact:true}).click();
  await expect(page.getByRole('link',{name:/The Azure Archive/})).toBeVisible();
  await expect(page.getByRole('link',{name:/The Clockwork Garden/})).toHaveCount(0);
  await page.getByRole('button',{name:'Manage collections',exact:true}).click();
  await page.getByLabel('Collection name',{exact:true}).fill('Regression collection');
  await page.getByRole('button',{name:'Add collection',exact:true}).click();
  await page.getByLabel('Select collection').selectOption({label:'Regression collection'});
  await page.getByLabel('Collection name',{exact:true}).fill('Renamed collection');
  await page.getByRole('button',{name:'Save collection',exact:true}).click();
  await page.getByRole('link',{name:/The Azure Archive/}).click();
  await page.getByText('Personal notes, tags & collections',{exact:true}).click();
  await expect(page.getByRole('checkbox',{name:'Renamed collection'})).toBeVisible();
  await page.getByRole('checkbox',{name:'Renamed collection'}).check();
  page.once('dialog',dialog=>dialog.accept());
  await page.getByRole('button',{name:'Delete collection',exact:true}).click();
  await expect(page.getByRole('checkbox',{name:'Renamed collection'})).toHaveCount(0);
  await expect(page.getByRole('heading',{name:'The Azure Archive',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Remove from favourites',exact:true})).toBeVisible();
});
test('stale cloud saves preserve a draft and allow an explicit reload',async({page})=>{
  const saved={schemaVersion:1,mediaKind:'anime',revision:2,entries:[],progress:[],seasonAnnotations:[],collections:[]};
  await page.route('**/api/library',route=>route.fulfill({status:route.request().method()==='PUT'?409:200,contentType:'application/json',body:JSON.stringify(route.request().method()==='PUT'?{error:'Revision conflict'}:saved)}));
  await page.goto('/all-anime?private=1');
  await page.getByRole('button',{name:'Master controls',exact:true}).click();
  await page.getByRole('button',{name:'+ Add anime',exact:true}).click();
  await page.getByLabel('Anime title',{exact:true}).fill('Unsaved fictional draft');
  await page.getByRole('button',{name:'Create anime',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Recover unsaved changes'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Unsaved fictional draft'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Export unsaved draft'})).toBeVisible();
  page.once('dialog',dialog=>dialog.accept());
  await page.getByRole('button',{name:'Reload saved library'}).click();
  await expect(page.getByText('Latest saved library loaded.')).toBeVisible();
  await expect(page.getByRole('heading',{name:'Unsaved fictional draft'})).toHaveCount(0);
});

test('personal workbook merges every worksheet, detects yellow and resolves conflicting fields',async({page})=>{
 await page.goto('/?local=1');
 await page.getByText('Library tools',{exact:true}).click();
  await page.getByRole('button',{name:'Import / restore'}).click();
 await page.getByLabel('Excel or CSV file').setInputFiles({name:'synthetic-personal.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:personalWorkbook()});
 await expect(page.getByText('3 rows · 2 unique titles · 1 favourites · 1 titles needing review')).toBeVisible();
 const panel=page.getByRole('region',{name:'Personal workbook preview'});
 await expect(panel.getByRole('button',{name:'Import all 2 titles'})).toBeDisabled();
 await panel.getByLabel('Romance Tag (source value)').selectOption('Yup');
 await panel.getByLabel('Watch Status').selectOption('Completed');
 await panel.getByRole('button',{name:'Import all 2 titles'}).click();
  await page.getByRole('link',{name:/Fictional Arc/}).click();
 await expect(page.getByRole('heading',{name:'Fictional Arc',exact:true})).toBeVisible();
 await page.getByText('Personal notes, tags & collections',{exact:true}).click();
 await expect(page.getByLabel('Edit Romance Tag')).toHaveValue('yes');
 await expect(page.getByRole('button',{name:'Remove from favourites',exact:true})).toBeVisible();
 await expect(page.getByLabel('Comment',{exact:true})).toHaveValue('Synthetic note');
 await expect(page.getByRole('status').filter({hasText:'Saved on this device.'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Save library',exact:true})).toBeDisabled();
 await page.reload();
  await expect(page.getByRole('heading',{name:'Fictional Arc',exact:true})).toBeVisible();
  await page.getByText('Personal notes, tags & collections',{exact:true}).click();
 await expect(page.getByLabel('Edit Romance Tag')).toHaveValue('yes');
 await expect(page.getByRole('button',{name:'Favourites (1)',exact:true})).toBeVisible();
});

test('enrichment saves each match, resumes after a pause and keeps uncertain titles for review',async({page})=>{
  const {gzipSync}=await import('node:zlib');
  const titles=['Fictional Orbit','Uncertain Star'];
  let saved={
    schemaVersion:1,mediaKind:'anime',revision:3,
    entries:titles.map((title,i)=>({kind:'anime',id:String(i),title,aliases:[],genres:[],synopsis:'',seasons:[]})),
    progress:[{animeId:'0',watchedEpisodeIds:[],status:'completed',updatedAt:'today',tags:[],collectionIds:[],rating:9}],collections:[],seasonAnnotations:[]
  };
  let paused=false,firstLookups=0,attempts=0;
  await page.route('**/reference/*.gz',r=>r.fulfill({body:gzipSync(JSON.stringify([{id:0,title:titles[0],aliases:[],studios:['Synthetic Studio'],related:[],format:'TV'}]))}));
  await page.route('**/api/library',async r=>{
    if(r.request().method()==='PUT'){
      const next=r.request().postDataJSON();expect(next.revision).toBe(saved.revision);
      saved={...next,revision:next.revision+1};
    }
    await r.fulfill({json:saved});
  });
  const hit={title:titles[0],externalId:12,language:'Japanese',genres:['Fantasy']};
  await page.route('**/api/metadata/search',async r=>{
    if(r.request().postDataJSON().query===titles[0]){
      firstLookups++;
      if(!attempts++)return r.fulfill({status:429,headers:{'Retry-After':'1'}});
      return r.fulfill({json:{results:[hit]}});
    }
    if(!paused)return r.fulfill({status:429,headers:{'Retry-After':'60'}});
    return r.fulfill({json:{results:[]}});
  });
  await page.route('**/api/metadata/detail',r=>r.fulfill({json:{result:{...hit,communityRating:7,listedEpisodeCount:3}}}));
  await page.goto('/all-anime?private=1');
  await page.getByRole('button',{name:'Master controls'}).click();
  await page.getByRole('button',{name:'Metadata and cover maintenance'}).click();
  await page.getByText('Enrich library metadata',{exact:true}).click();
  await page.getByRole('button',{name:/Enrich remaining/}).click();
  await expect.poll(()=>saved.revision).toBe(4);
  await page.getByRole('button',{name:'Pause enrichment'}).click();
  paused=true;
  await page.reload();
  await page.getByRole('button',{name:'Master controls'}).click();
  await page.getByRole('button',{name:'Metadata and cover maintenance'}).click();
  await page.getByText('Enrich library metadata',{exact:true}).click();
  await page.getByRole('button',{name:'Enrich remaining library (1)'}).click();
  await expect(page.getByText('Library enrichment complete.')).toBeVisible();
  await page.getByText('Review uncertain matches').click();
  await expect(page.getByRole('button',{name:'Uncertain Star',exact:true})).toBeVisible();
  expect(firstLookups).toBe(2);
  expect(saved.progress[0]).toMatchObject({status:'completed',rating:9,watchedEpisodeIds:[]});
});

test('recheck resolves a qualified film without changing its journal or querying TVmaze',async({page})=>{
  const {gzipSync}=await import('node:zlib');
  const entry={kind:'anime',id:'film',title:'Copper Sea (Movie)',needsMetadataReview:true,aliases:[],genres:[],synopsis:'',seasons:[]};
  const journal={animeId:'film',status:'completed',updatedAt:'today',watchedEpisodeIds:[],tags:[],collectionIds:[],rating:8};
  const saved={schemaVersion:1,mediaKind:'anime',revision:3,entries:[entry],progress:[journal],collections:[],seasonAnnotations:[]};
  let writes=0,providerCalls=0;
  await page.route('**/api/metadata/**',r=>{providerCalls++;return r.abort();});
  await page.route('**/api/library',async r=>{
    if(r.request().method()==='PUT'){
      const draft=r.request().postDataJSON();
      expect(draft.revision).toBe(3);expect(draft.progress).toEqual([journal]);
      expect(draft.entries[0]).toMatchObject({reference202627:1,needsMetadataReview:false});
      Object.assign(saved,draft,{revision:4});writes++;
    }
    await r.fulfill({json:saved});
  });
  const records=['TV','MOVIE'].map((format,id)=>({id,format,title:'Copper Sea',studios:[],aliases:[],related:[]}));
  await page.route('**/reference/*.gz',r=>r.fulfill({body:gzipSync(JSON.stringify(records))}));
  await page.goto('/all-anime?private=1');
  await page.getByRole('button',{name:'Master controls'}).click();
  await page.getByRole('button',{name:'Metadata and cover maintenance'}).click();
  await page.getByText(/Enrich library metadata/).click();
  await page.getByText('Review uncertain matches').click();
  await page.getByRole('button',{name:'Recheck unresolved titles'}).click();
  await expect(page.getByText('1 reference match saved.')).toBeVisible();
  expect(writes).toBe(1);expect(providerCalls).toBe(0);
});

test('missing cover recovery uses the selected TV reference and saves only eligible records',async({page})=>{
  const {gzipSync}=await import('node:zlib');
  const poster='https://static.tvmaze.com/uploads/images/medium_portrait/1/55.jpg';
  const entries=['Harbour notes','Fictional Film'].map((title,id)=>({
    kind:'anime',id:String(id),title,reference202627:id,needsMetadataReview:false,
    aliases:[],genres:[],synopsis:'',seasons:[]
  }));
  const progress=[{animeId:'0',status:'completed',updatedAt:'today',tags:[],collectionIds:[],watchedEpisodeIds:[],rating:8}];
  const saved={schemaVersion:1,mediaKind:'anime',revision:3,entries,progress,seasonAnnotations:[],collections:[]};
  let writes=0,queries=0;
  await page.route('**/api/library',async r=>{
    if(r.request().method()==='PUT'){
      const draft=r.request().postDataJSON();
      expect(draft.revision).toBe(3);expect(draft.progress).toEqual(progress);
      expect(draft.entries[1]).toEqual(entries[1]);
      expect(draft.entries[0]).toMatchObject({...entries[0],artwork:{url:poster}});
      Object.assign(saved,draft,{revision:4});writes++;
    }
    await r.fulfill({json:saved});
  });
  const records=['TV','MOVIE'].map((format,id)=>({id,format,title:id?'Fictional Film':'Silver Harbour',year:2010,studios:[],aliases:[],related:[]}));
  await page.route('**/reference/*.gz',r=>r.fulfill({body:gzipSync(JSON.stringify(records))}));
  const hit={externalId:31,title:'Silver Harbour',releaseYear:2010,language:'Japanese',genres:['Fantasy'],poster};
  await page.route('**/api/metadata/search',async r=>{
    expect(r.request().postDataJSON().query).toBe('Silver Harbour');queries++;await r.fulfill({json:{results:[hit]}});
  });
  await page.route('**/api/metadata/detail',r=>r.fulfill({json:{result:{...hit,listedEpisodeCount:12}}}));
  await page.route(poster,r=>r.fulfill({status:404}));
  await page.goto('/all-anime?private=1');
  await page.getByRole('button',{name:'Master controls'}).click();
  await page.getByRole('button',{name:'Metadata and cover maintenance'}).click();
  await page.getByText('Enrich library metadata',{exact:true}).click();
  await page.getByRole('button',{name:'Find missing covers'}).click();
  await expect(page.getByText('1 of 2 active titles have a linked cover.')).toBeVisible();
  await page.getByRole('link',{name:/All Anime/}).click();
  await page.getByText('Filters and sorting').click();
  await page.getByLabel('Cover artwork').selectOption('missing');
  await expect(page.getByRole('link',{name:/Open Fictional Film/})).toBeVisible();
  await expect(page.getByRole('link',{name:/Open Harbour notes/})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Find missing covers'})).toHaveCount(0);
  expect(writes).toBe(1);expect(queries).toBe(1);
});

test('detail links survive browser history and refresh and hide secondary controls',async({page})=>{
  await page.goto('/?demo=1');
  await page.getByRole('link',{name:/The Azure Archive/}).click();
  await expect(page).toHaveURL(/#anime=anime%3Aazure-archive$/);
  await expect(page.getByRole('heading',{name:'The Azure Archive',exact:true})).toBeVisible();
  await expect(page.getByLabel('My rating',{exact:true})).toBeVisible();
  await expect(page.getByRole('textbox',{name:'Add personal tags',exact:true})).not.toBeVisible();
  await expect(page.getByRole('button',{name:'Move to archive'})).not.toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading',{name:'Browse your catalogue'})).toBeVisible();
  await page.goForward();
  await expect(page.getByRole('heading',{name:'The Azure Archive',exact:true})).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading',{name:'The Azure Archive',exact:true})).toBeVisible();
  await page.goto('/?demo=1#anime=unavailable');
  await expect(page.getByRole('heading',{name:'Anime unavailable'})).toBeVisible();
  await page.getByRole('button',{name:'Back to catalogue'}).click();
  await expect(page.getByRole('heading',{name:'Browse your catalogue'})).toBeVisible();
});
test('private detail link cannot display content without authorisation',async({page})=>{
  await page.route('**/api/library',route=>route.fulfill({status:401,contentType:'application/json',body:'{"error":"sign-in required"}'}));
  await page.route('**/api/auth/login',route=>route.fulfill({status:303,headers:{Location:'/?private=1#anime=anime%3Aazure-archive'}}));
  await page.goto('/?private=1#anime=anime%3Aazure-archive');
  await expect(page.getByRole('link',{name:'Sign in with Hugging Face'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'The Azure Archive'})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'+ Add anime'})).toHaveCount(0);
});

test('catalogue cards expose native private-mode links and clear filters',async({page})=>{
  await page.goto('/?demo=1');
  const card=page.getByRole('link',{name:/The Azure Archive/});
  await expect(card).toHaveAttribute('href','/?demo=1#anime=anime%3Aazure-archive');
  await page.getByRole('searchbox').fill('no matching fictional entry');
  await expect(card).toHaveCount(0);
  await page.getByRole('button',{name:'Clear filters'}).click();
  await expect(card).toBeVisible();
});


test('large catalogues scroll continuously, retain footer and search all titles',async({page})=>{
  const saved={schemaVersion:1,mediaKind:'anime',revision:1,entries:Array.from({length:125},(_,i)=>({kind:'anime',id:'batch-'+i,title:'Fictional '+String(i).padStart(3,'0'),aliases:[],genres:[],synopsis:'',seasons:[]})),progress:[],seasonAnnotations:[],collections:[]};
  await page.route('**/api/library',route=>route.fulfill({json:saved}));
  await page.goto('/all-anime?private=1');
  const cards=page.locator('.series-card');
  await expect(cards).toHaveCount(125);
  await expect(page.getByText('125 anime',{exact:true})).toBeVisible();
  await expect(page.getByRole('navigation',{name:'Catalogue pages'})).toHaveCount(0);
  const last=page.getByRole('link',{name:/Fictional 124/});
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
  const footer=page.locator('.site-credit-footer');
  await expect(footer).toHaveCount(1);
  await footer.scrollIntoViewIfNeeded();
  await expect(footer).toContainText("Taiyou's Anime Library");
  await expect(footer).toContainText('Created by Taiyou');
  await expect(footer.getByRole('link',{name:'Back to Taiyou Hub'})).toHaveAttribute('href','https://taiyous-shared-core.pages.dev/');
  await expect(footer.getByRole('link',{name:'Back to Taiyou Hub'})).toHaveAttribute('rel','noreferrer');
  await page.goto('/all-anime#page=3');
  await expect(cards).toHaveCount(125);
  await page.getByRole('button',{name:'List',exact:true}).click();
  await expect(cards).toHaveCount(125);
  await expect(page.locator('.cards-list')).toHaveCount(1);
  await page.getByRole('searchbox').fill('Fictional 124');
  await expect(page.locator('.series-card')).toHaveCount(1);
  await expect(page.getByRole('link',{name:/Fictional 124/})).toBeVisible();
});


test('Novel-style header and advanced search route use the authenticated catalogue locally',async({page})=>{
  const item=(id:string,title:string,genre:string)=>({kind:'anime',id,title,aliases:[],genres:[genre],synopsis:'',seasons:[]});
  const saved={schemaVersion:1,mediaKind:'anime',revision:1,entries:[item('a','Fictional Alpha','Fantasy'),item('b','Fictional Beta','Drama'),item('c','Other title','Fantasy')],progress:[{animeId:'a',status:'completed',updatedAt:'2026-01-01',watchedEpisodeIds:[],tags:['Comfort'],collectionIds:[],rating:8,comment:'Enjoyable romance'},{animeId:'b',status:'planned',updatedAt:'2026-01-01',watchedEpisodeIds:[],tags:[],collectionIds:[],rating:5}],collections:[],seasonAnnotations:[]};
  const calls:string[]=[];page.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/metadata/'))calls.push(r.url());});
  await page.route('**/api/library',route=>route.fulfill({json:saved}));
  await page.setViewportSize({width:1860,height:900});
  await page.goto('/all-anime');
  const launch=page.getByRole('link',{name:'Advanced search',exact:true});
  await expect(launch).toHaveAttribute('href','/advanced-search');
  await expect.poll(()=>page.locator('.private-topbar').evaluate(el=>Math.abs(el.getBoundingClientRect().left))).toBeLessThan(2);
  await expect.poll(()=>page.locator('.journal-navigation').evaluate(el=>Math.abs(el.getBoundingClientRect().left))).toBeLessThan(2);
  await expect.poll(()=>page.locator('.top-actions').evaluate(el=>{const search=el.querySelector('.global-anime-search')!.getBoundingClientRect(),advanced=el.querySelector('.advanced-search-launch')!.getBoundingClientRect(),theme=el.querySelector('.theme-menu')!.getBoundingClientRect();return search.right<=advanced.left&&advanced.right<=theme.left;})).toBe(true);
  await launch.click();
  await expect(page).toHaveURL(/\/advanced-search$/);
  await expect(page.getByRole('heading',{name:'Find an anime'})).toBeVisible();
  const results=page.locator('.advanced-result');
  await expect(results).toHaveCount(3);
  await page.getByLabel('Minimum rating',{exact:true}).selectOption('7');
  await expect(results).toHaveCount(1);
  await expect(results.first()).toContainText('Fictional Alpha');
  await page.getByLabel('Search personal comments').fill('unmatched');
  await expect(results).toHaveCount(0);
  await page.getByLabel('Match any (union)').check();
  await expect(results).toHaveCount(1);
  await page.getByLabel('Search by anime title or alias').fill('Beta');
  await expect(page.getByRole('searchbox',{name:'Search titles or aliases'})).toHaveValue('Beta');
  await expect(results).toHaveCount(0);
  await page.getByRole('button',{name:'Clear all',exact:true}).click();
  await expect(results).toHaveCount(3);
  await page.getByRole('searchbox',{name:'Search titles or aliases'}).fill('Alpha');
  await expect(page.getByLabel('Search by anime title or alias')).toHaveValue('Alpha');
  await expect(results).toHaveCount(1);
  await expect(page).toHaveURL(/\/advanced-search#q=Alpha$/);
  await page.reload();await expect(results).toHaveCount(1);
  for(const width of [320,390,768,960,1280,1860]){
    await page.setViewportSize({width,height:900});
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await expect(launch).toBeVisible();
  }
  await page.getByRole('link',{name:'View details for Fictional Alpha'}).click();
  await expect(page.getByRole('heading',{name:'Fictional Alpha',exact:true})).toBeVisible();
  await page.goBack();await expect(results).toHaveCount(1);
  expect(calls).toEqual([]);
});

test('catalogue uses the Novel Library responsive column ceiling without truncating results',async({page})=>{
  const saved={schemaVersion:1,mediaKind:'anime',revision:1,entries:Array.from({length:19},(_,i)=>({kind:'anime',id:'grid-'+i,title:'Fictional grid '+String(i).padStart(2,'0'),aliases:[],genres:['Fantasy'],synopsis:'',seasons:[]})),progress:[],collections:[],seasonAnnotations:[]};
  await page.route('**/api/library',route=>route.fulfill({json:saved}));
  await page.goto('/all-anime');
  const grid=page.locator('.cards-grid');
  await expect(grid.locator('.series-card')).toHaveCount(19);
  for(const [width,columns] of [[320,2],[390,2],[700,2],[701,3],[768,3],[900,3],[901,4],[960,4],[1150,4],[1151,5],[1280,5],[1450,5],[1451,6],[1860,6],[2560,6]]){
    await page.setViewportSize({width,height:900});
    await expect.poll(()=>grid.evaluate(el=>{
      const first=el.firstElementChild?.getBoundingClientRect().top;
      return Array.from(el.children).filter(child=>Math.abs(child.getBoundingClientRect().top-(first??0))<1).length;
    })).toBe(columns);
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await expect(grid.locator('.series-card')).toHaveCount(19);
  }
  await expect.poll(()=>grid.evaluate(el=>el.getBoundingClientRect().width)).toBeLessThanOrEqual(1760);
  await page.getByRole('button',{name:'List',exact:true}).click();
  await expect(page.locator('.cards-list .series-card')).toHaveCount(19);
  await expect.poll(()=>page.locator('.cards-list').evaluate(el=>getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length)).toBe(1);
  await page.getByRole('button',{name:'Grid',exact:true}).click();
  await expect(grid.locator('.series-card')).toHaveCount(19);
  await expect.poll(()=>grid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length)).toBe(6);
  await expect(page.getByRole('navigation',{name:'Catalogue pages'})).toHaveCount(0);
});

test('detail wordmark, genre browsing and keyboard skip preserve catalogue navigation',async({page})=>{
  await page.goto('/?demo=1');
  await expect(page.getByRole('heading',{name:'Browse your catalogue'})).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link',{name:'Skip to catalogue'})).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading',{name:'Browse your catalogue'})).toBeFocused();
  await page.getByRole('link',{name:/The Azure Archive/}).click();
  await expect(page.getByRole('heading',{name:'The Azure Archive',exact:true})).toBeFocused();
  const themeText=await page.locator('html').evaluate(root=>{const sample=document.createElement('span');sample.style.color='var(--library-text)';root.append(sample);const color=getComputedStyle(sample).color;sample.remove();return color;});
  await expect(page.getByRole('button',{name:'+ Add anime',exact:true})).toHaveCSS('color',themeText);
  await expect(page.getByRole('link',{name:"Taiyou's Anime Library catalogue"})).toHaveAttribute('href','/?demo=1');
  await page.getByRole('button',{name:'Browse Fantasy anime'}).click();
  await expect(page.getByRole('link',{name:/The Azure Archive/})).toBeVisible();
  await expect(page.getByRole('link',{name:/The Clockwork Garden/})).toHaveCount(0);
  await page.getByRole('link',{name:"Taiyou's Anime Library catalogue"}).click();
  await expect(page.getByRole('link',{name:/The Clockwork Garden/})).toBeVisible();
});

test('offline edits stay in the open tab and save on reconnect',async({page})=>{
  const entry={kind:'anime',id:'offline-fixture',title:'Fictional offline entry',aliases:[],genres:[],synopsis:'',seasons:[]};
  let saved={schemaVersion:1,mediaKind:'anime',revision:1,entries:[entry],progress:[],seasonAnnotations:[],collections:[]};
  let writes=0;
  await page.route('**/api/library',async route=>{
    if(route.request().method()==='PUT'){
      const next=route.request().postDataJSON();
      expect(next.revision).toBe(saved.revision);
      saved={...next,revision:saved.revision+1};writes++;
    }
    await route.fulfill({json:saved});
  });
  await page.goto('/all-anime?private=1');
  await page.getByRole('link',{name:/Fictional offline entry/}).click();
  await page.context().setOffline(true);
  await expect(page.getByText('Offline. Keep this tab open to retain unsaved edits.')).toBeVisible();
  await page.getByLabel('My rating',{exact:true}).selectOption('8');
  await expect(page.getByLabel('My rating',{exact:true})).toHaveValue('8');
  await page.getByRole('button',{name:'Cloud settings, disconnected'}).click();
  await expect(page.locator('.cloud-menu .cloud-indicator')).toHaveClass('cloud-indicator disconnected');
  await expect(page.locator('.cloud-menu .header-menu-panel')).toContainText('Unsaved changes');
  await expect(page.getByRole('button',{name:'Save library'})).toBeDisabled();
  await page.keyboard.press('Escape');
  expect(writes).toBe(0);
  await page.context().setOffline(false);
  await expect.poll(()=>writes).toBe(1);
  await expect(page.getByText('Rating updated.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('My rating',{exact:true})).toHaveValue('8');
});

test('a late visibility refresh cannot replace a newer unsaved journal edit',async({page})=>{
  const entry={kind:'anime',id:'refresh-fixture',title:'Fictional refresh entry',aliases:[],genres:[],synopsis:'',seasons:[]};
  const initial={schemaVersion:1,mediaKind:'anime',revision:1,entries:[entry],progress:[],seasonAnnotations:[],collections:[]};
  let hold=false,started=false;
  let release!:()=>void;
  const gate=new Promise<void>(resolve=>{release=resolve;});
  await page.route('**/api/library',async route=>{
    if(route.request().method()==='PUT'){
      expect(route.request().postDataJSON().progress[0].rating).toBe(8);
      await route.fulfill({status:409,json:{error:'Revision conflict'}});return;
    }
    if(hold){started=true;await gate;await route.fulfill({json:{...initial,revision:2}});return;}
    await route.fulfill({json:initial});
  });
  await page.goto('/all-anime?private=1');
  await page.getByRole('link',{name:/Fictional refresh entry/}).click();
  await expect(page.getByRole('heading',{name:'Fictional refresh entry',exact:true})).toBeFocused();
  hold=true;
  await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await expect.poll(()=>started).toBe(true);
  try {await page.getByLabel('My rating',{exact:true}).selectOption('8');}finally{release();}
  await expect(page.getByRole('heading',{name:'Recover unsaved changes'})).toBeVisible();
  await expect(page.getByLabel('My rating',{exact:true})).toHaveValue('8');
  await expect(page.getByRole('button',{name:'Export unsaved draft'})).toBeVisible();
});


test('root opens the private journal directly and canonicalises legacy bookmarks',async({page})=>{
  const fixture={schemaVersion:1,mediaKind:'anime',revision:1,entries:[{kind:'anime',id:'private-root',title:'Fictional private root',aliases:[],genres:[],synopsis:'',seasons:[]}],progress:[],seasonAnnotations:[],collections:[]};
  let logins=0;
  await page.route('**/api/auth/login',route=>{logins++;return route.abort();});
  await page.route('**/api/library',route=>route.fulfill({json:fixture}));
  await page.goto('/');
  await expect(page.getByRole('heading',{name:'Where stories come alive.'})).toBeVisible();
  await page.getByRole('link',{name:'Explore all anime'}).click();
  await expect(page.getByRole('link',{name:/Fictional private root/})).toBeVisible();
  await expect(page.getByText('Synthetic demo')).toHaveCount(0);
  await expect(page.getByRole('link',{name:/Fictional private root/})).toHaveAttribute('href','/anime#anime=private-root&title=fictional-private-root');
  await page.goto('/?private=1#anime=private-root');
  await expect(page.getByRole('heading',{name:'Fictional private root',exact:true})).toBeVisible();
  await expect(page).toHaveURL(/\/anime#anime=private-root&title=fictional-private-root$/);
  expect(logins).toBe(0);
});

test('signed-out root initiates OAuth once, returns to the requested title and allows explicit sign-out',async({page})=>{
  let signedIn=false,logins=0;
  const fixture={schemaVersion:1,mediaKind:'anime',revision:1,entries:[{kind:'anime',id:'oauth-fixture',title:'Fictional OAuth title',aliases:[],genres:[],synopsis:'',seasons:[]}],progress:[],seasonAnnotations:[],collections:[]};
  await page.route('**/api/library',route=>signedIn?route.fulfill({json:fixture}):route.fulfill({status:401,json:{error:'Sign-in required'}}));
  await page.route('**/api/auth/login',route=>{logins++;signedIn=true;return route.fulfill({status:303,headers:{Location:'/?auth=complete'}});});
  await page.route('**/api/auth/logout',route=>{signedIn=false;return route.fulfill({status:204});});
  await page.goto('/#anime=oauth-fixture');
  await expect(page.getByRole('heading',{name:'Fictional OAuth title',exact:true})).toBeVisible();
  await expect(page).toHaveURL(/\/anime#anime=oauth-fixture&title=fictional-oauth-title$/);
  expect(logins).toBe(1);
  await page.getByRole('button',{name:'Cloud settings, connected'}).click();
  await page.getByRole('button',{name:'Sign out',exact:true}).click();
  await expect(page.getByText('Signed out.',{exact:true})).toBeVisible();
  await expect(page.getByRole('link',{name:'Sign in with Hugging Face'})).toBeVisible();
  await page.reload();
  await expect(page.getByText('Signed out.',{exact:true})).toBeVisible();
  expect(logins).toBe(1);
  await page.getByRole('link',{name:'Sign in with Hugging Face'}).click();
  await expect(page.getByRole('heading',{name:'Where stories come alive.'})).toBeVisible();
  expect(logins).toBe(2);
});

test('failed automatic OAuth returns to a manual sign-in without looping',async({page})=>{
  let logins=0;
  await page.route('**/api/library',route=>route.fulfill({status:401,json:{error:'Sign-in required'}}));
  await page.route('**/api/auth/login',route=>{logins++;return route.fulfill({status:303,headers:{Location:'/'}});});
  await page.goto('/');
  await expect(page.getByRole('link',{name:'Sign in with Hugging Face'})).toBeVisible();
  await expect.poll(()=>logins).toBe(1);
  await page.reload();
  await expect(page.getByRole('link',{name:'Sign in with Hugging Face'})).toBeVisible();
  expect(logins).toBe(1);
  await expect(page.getByRole('heading',{name:'Browse your catalogue'})).toHaveCount(0);
});


test('private editorial home uses actual journal shelves and opens a dedicated catalogue',async({page})=>{
  const entry=(id:string,title:string,genres:string[])=>({kind:'anime',id,title,aliases:[],genres,synopsis:'Fictional synopsis',seasons:[]});
  const fixture={schemaVersion:1,mediaKind:'anime',revision:1,entries:[entry('one','Watching fictional anime',['Fantasy']),entry('two','Completed fictional anime',['Drama']),entry('three','Planned fictional anime',['Fantasy'])],progress:[{animeId:'one',status:'watching',updatedAt:'2026-01-01',watchedEpisodeIds:[],tags:[],collectionIds:[]},{animeId:'two',status:'completed',updatedAt:'2026-01-01',watchedEpisodeIds:[],tags:[],collectionIds:[],favourite:true}],collections:[],seasonAnnotations:[]};
  let writes=0;
  await page.route('**/api/library',route=>{if(route.request().method()!=='GET')writes++;return route.fulfill({json:fixture});});
  await page.goto('/');
  await expect(page.getByRole('heading',{name:'Where stories come alive.'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Continue your journey'})).toBeVisible();
  await expect(page.locator('.series-card')).toHaveCount(0);
  await page.getByRole('link',{name:'Explore all anime'}).click();
  await expect(page).toHaveURL(/\/all-anime$/);
  await expect(page.getByRole('heading',{name:'All Anime',exact:true})).toBeVisible();
  await expect(page.locator('.series-card')).toHaveCount(3);
  await page.reload();
  await expect(page.locator('.series-card')).toHaveCount(3);
  await page.getByRole('link',{name:'Home',exact:true}).click();
  await page.getByRole('link',{name:'View all 1 watching'}).click();
  await expect(page.locator('.series-card')).toHaveCount(1);
  await expect(page.getByRole('link',{name:/Open Watching fictional anime/})).toBeVisible();
  await page.getByRole('link',{name:'Home',exact:true}).click();
  await page.getByRole('searchbox').fill('Completed fictional');
  await expect(page.locator('.series-card')).toHaveCount(1);
  await page.getByRole('link',{name:/Open Completed fictional anime/}).click();
  await expect(page.getByRole('heading',{name:'Completed fictional anime',exact:true})).toBeVisible();
  await page.goBack();
  await expect(page.locator('.series-card')).toHaveCount(1);
  expect(writes).toBe(0);
});

test('empty private journal still offers a route to add and import anime',async({page})=>{
  await page.route('**/api/library',route=>route.fulfill({json:{schemaVersion:1,mediaKind:'anime',revision:0,entries:[],progress:[],collections:[],seasonAnnotations:[]}}));
  await page.goto('/');
  await expect(page.getByRole('heading',{name:'Where stories come alive.'})).toBeVisible();
  await page.getByRole('link',{name:'Explore all anime'}).click();
  await page.getByRole('button',{name:'Master controls',exact:true}).click();
  await expect(page.getByRole('button',{name:'+ Add anime',exact:true})).toBeVisible();
  await expect(page.getByText('Your catalogue is empty.',{exact:false})).toBeVisible();
});


test('private shelves, genres, collections and filters are native bookmarkable routes',async({page})=>{
 const entry=(id:string,title:string,genres:string[])=>({kind:'anime',id,title,aliases:[],genres,synopsis:'Fictional synopsis',seasons:[]});
 const fixture={schemaVersion:1,mediaKind:'anime',revision:1,entries:[entry('route-one','Same title',['Fantasy']),entry('route-two','Same title',['Drama']),entry('route-three','Planned title',['Fantasy'])],progress:[{animeId:'route-one',status:'watching',updatedAt:'2026-01-01',watchedEpisodeIds:[],tags:[],collectionIds:['collection:private']},{animeId:'route-two',status:'completed',updatedAt:'2026-01-01',watchedEpisodeIds:[],tags:[],collectionIds:[],favourite:true}],collections:[{id:'collection:private',title:'Private shelf'}],seasonAnnotations:[]};
 await page.context().route('**/api/library',route=>route.fulfill({json:fixture}));
 await page.goto('/');
 const watching=page.getByRole('navigation',{name:'Journal views'}).getByRole('link',{name:/Currently watching/});
 await expect(watching).toHaveAttribute('href','/currently-watching');
 await watching.click();await expect(page).toHaveURL(/\/currently-watching$/);await expect(page.locator('.series-card')).toHaveCount(1);
 await page.reload();await expect(page.locator('.series-card')).toHaveCount(1);
 await page.getByRole('navigation',{name:'Journal views'}).getByRole('link',{name:/Completed/}).click();
 await expect(page).toHaveURL(/\/completed$/);
 await page.goBack();await expect(page).toHaveURL(/\/currently-watching$/);await expect(page.locator('.series-card')).toHaveCount(1);
 await page.goForward();await expect(page.locator('.series-card')).toHaveCount(1);
 await page.getByRole('link',{name:'Home',exact:true}).click();
 const collection=page.getByRole('link',{name:/Private shelf/});await expect(collection).toHaveAttribute('href','/collections#collection=collection%3Aprivate');await collection.click();
 await expect(page.locator('.series-card')).toHaveCount(1);await page.reload();await expect(page.locator('.series-card')).toHaveCount(1);
 await page.goto('/genres#genre=Fantasy');
 await expect(page.locator('.series-card')).toHaveCount(2);
 await page.getByText('Filters and sorting').click();await page.getByLabel('Watch status').selectOption('watching');
 await expect(page).toHaveURL(/\/genres#status=watching&genre=Fantasy$/);
 await page.reload();await expect(page.locator('.series-card')).toHaveCount(1);
 const link=page.locator('.series-card').first();await expect(link).toHaveAttribute('href','/anime#anime=route-one&title=same-title');
 const tab=await page.context().newPage();await tab.goto('/anime#anime=route-two&title=same-title');await expect(tab.getByRole('heading',{name:'Same title',exact:true})).toBeVisible();await expect(tab.getByLabel('Watching status')).toHaveValue('completed');await tab.close();
 await link.click();await expect(page.getByLabel('Watching status')).toHaveValue('watching');
 await page.goBack();await expect(page.locator('.series-card')).toHaveCount(1);await expect(page).toHaveURL(/\/genres#status=watching&genre=Fantasy$/);
 await page.getByRole('searchbox').fill('Planned title');await expect(page).toHaveURL(/\/all-anime#q=Planned\+title$/);await expect(page.locator('.series-card')).toHaveCount(1);
 await page.reload();await expect(page.getByRole('searchbox')).toHaveValue('Planned title');await expect(page.locator('.series-card')).toHaveCount(1);
 await page.goto('/anime#anime=unknown');await expect(page.getByRole('heading',{name:'Anime unavailable'})).toBeVisible();
});
test('OAuth restores a directly requested private shelf and filter',async({page})=>{
 let signedIn=false,logins=0;
 await page.route('**/api/library',route=>signedIn?route.fulfill({json:{schemaVersion:1,mediaKind:'anime',revision:0,entries:[],progress:[],collections:[],seasonAnnotations:[]}}):route.fulfill({status:401,json:{error:'Sign-in required'}}));
 await page.route('**/api/auth/login',route=>{logins++;signedIn=true;return route.fulfill({status:303,headers:{Location:'/?auth=complete'}});});
 await page.goto('/genres#status=watching&genre=Fantasy');
 await expect(page.getByRole('heading',{name:'Fantasy anime',exact:true})).toBeVisible();
 await expect(page).toHaveURL(/\/genres#status=watching&genre=Fantasy$/);
 expect(logins).toBe(1);
});

test('private catalogue rounds community scores, shows title jackets and keeps tools in disclosures',async({page})=>{
 const failed='https://static.tvmaze.com/uploads/images/missing-test.jpg';
 const entries=[{kind:'anime',id:'no-cover',title:'Fictional missing cover',aliases:[],genres:['Fantasy'],synopsis:'',seasons:[],metadataSources:[{provider:'tvmaze',externalId:1,retrievedAt:'2026-01-01',communityRating:7.482727272727273}]},{kind:'anime',id:'broken-cover',title:'Fictional broken cover',aliases:[],genres:['Drama'],synopsis:'',seasons:[],artwork:{url:failed,source:'TVmaze',licence:'Test',attribution:'Test'}}];
 let writes=0;
 await page.route('**/api/library',route=>{if(route.request().method()!=='GET')writes++;return route.fulfill({json:{schemaVersion:1,mediaKind:'anime',revision:1,entries,progress:[],collections:[],seasonAnnotations:[]}});});
 await page.route(failed,route=>route.fulfill({status:404}));
 await page.goto('/all-anime');
 await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href','/branding/favicon.svg');
 const card=page.getByRole('link',{name:/Open Fictional missing cover/});
 await expect(card).toContainText('Community 7.5/10');
 await expect(card).not.toContainText('7.482727');
 await expect(card.locator('.title-cover-name')).toHaveText('Fictional missing cover');
 await expect(page.getByRole('link',{name:/Open Fictional broken cover/}).locator('.title-cover-name')).toHaveText('Fictional broken cover');
 await expect(page.getByRole('button',{name:'+ Add anime',exact:true})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Sign out',exact:true})).toHaveCount(0);
 const cloud=page.getByRole('button',{name:'Cloud settings, connected'});
 await expect(cloud).toHaveCSS('width','42px');
 await expect(cloud).toHaveCSS('height','42px');
 await expect(cloud).toHaveCSS('border-radius','12px');
 await expect(cloud.locator('.cloud-indicator')).toHaveCSS('width','6px');
 await expect(cloud.locator('.cloud-indicator')).toHaveCSS('background-color','rgb(38, 216, 120)');
 await cloud.click();await expect(page.getByRole('button',{name:'Sign out',exact:true})).toBeVisible();await page.keyboard.press('Escape');await expect(cloud).toBeFocused();
 const master=page.getByRole('button',{name:'Master controls',exact:true});await master.click();await expect(page.getByRole('button',{name:'Export backup'})).toBeVisible();
 // Click an unobscured element outside the disclosure; an overlay may intentionally cover the heading.
 await page.getByRole('searchbox',{name:'Search titles or aliases'}).click();await expect(master).toHaveAttribute('aria-expanded','false');
 await expect(page.getByRole('heading',{name:'All Anime',exact:true})).toBeVisible();
 await master.click();await expect(page.getByRole('button',{name:'Export backup'})).toBeVisible();await page.keyboard.press('Escape');await expect(master).toBeFocused();
 for(const width of [320,390,768,1280,1860]){
   await page.setViewportSize({width,height:900});
   await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
   const grid=await page.getByRole('button',{name:'Grid',exact:true}).boundingBox(),list=await page.getByRole('button',{name:'List',exact:true}).boundingBox();
   expect(grid&&list?list.x-(grid.x+grid.width):0).toBeGreaterThanOrEqual(7);
   if(width>=1280){const filters=await page.getByLabel('Genre',{exact:true}).boundingBox();expect(grid!.x).toBeGreaterThan(filters!.x+filters!.width);}
 }
 await card.click();await expect(page.locator('.detail-facts')).toContainText('7.5/10 community');await expect(page.locator('.detail-art .title-cover-name')).toHaveText('Fictional missing cover');
 expect(writes).toBe(0);
});
test('clearing additional private filters preserves the active watch shelf',async({page})=>{
 await page.route('**/api/library',route=>route.fulfill({json:{schemaVersion:1,mediaKind:'anime',revision:0,entries:[],progress:[],collections:[],seasonAnnotations:[]}}));
 await page.goto('/plan-to-watch');
 await expect(page.getByRole('button',{name:'Clear filters'})).toHaveCount(0);
 await page.getByText('Filters and sorting').click();await page.getByLabel('Cover artwork').selectOption('missing');
 await expect(page.getByRole('button',{name:'Clear filters'})).toBeVisible();
 await page.getByRole('button',{name:'Clear filters'}).click();await expect(page).toHaveURL(/\/plan-to-watch$/);await expect(page.getByRole('button',{name:'Clear filters'})).toHaveCount(0);
});

test('provider-linked series shows season facts separately from personal tracking',async({page})=>{
 const entry={kind:'anime',id:'series-guide-fixture',title:'Fictional multi-season anime',aliases:[],genres:['Drama'],synopsis:'Fictional series synopsis.',seasons:[],metadataSources:[{provider:'tvmaze',externalId:21,retrievedAt:'2026-01-01',listedEpisodeCount:25,seasonCounts:[{season:2,episodes:12},{season:1,episodes:13}]}]};
 const progress=[{animeId:entry.id,status:'completed',rating:8,tags:[],collectionIds:[],watchedEpisodeIds:[],updatedAt:'2026-01-01'}];
 let writes=0;
 await page.route('**/api/library',route=>{if(route.request().method()!=='GET')writes++;return route.fulfill({json:{schemaVersion:1,mediaKind:'anime',revision:1,entries:[entry],progress,collections:[],seasonAnnotations:[]}});});
 await page.goto('/anime#anime=series-guide-fixture');
 const guide=page.getByRole('region',{name:'Series season guide'});
 await expect(guide).toBeVisible();await expect(guide).toContainText('2 seasons');await expect(guide).toContainText('25 episodes listed');
 await expect(guide.locator('.season-guide-row').nth(0)).toContainText('13 episodes');await expect(guide.locator('.season-guide-row').nth(1)).toContainText('12 episodes');
 await expect(page.getByRole('region',{name:'Viewing progress'})).toContainText('Individual episode progress has not been recorded');
 await expect(page.getByLabel('Watching status')).toHaveValue('completed');await expect(page.getByLabel('My rating',{exact:true})).toHaveValue('8');
 await expect(page.getByRole('region',{name:'Personal episode tracking'})).toContainText('No individual episodes are tracked yet.');
 await expect(page.getByRole('heading',{name:'Synopsis',exact:true})).toBeVisible();
 for(const width of [320,390,768,1280,1860]){await page.setViewportSize({width,height:900});await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
 expect(writes).toBe(0);
});
test('reviewed season guide corrects grouped spin-offs without changing the raw source',async({page})=>{
 const entry={kind:'anime',id:'reviewed-guide-fixture',title:'Fictional linked title',aliases:[],genres:[],synopsis:'',seasons:[],metadataSources:[{provider:'tvmaze',externalId:5195,retrievedAt:'2026-01-01',listedEpisodeCount:52,seasonCounts:[1,2,3,4].map(season=>({season,episodes:13}))}]};
 await page.route('**/api/library',route=>{expect(route.request().method()).toBe('GET');return route.fulfill({json:{schemaVersion:1,mediaKind:'anime',revision:1,entries:[entry],progress:[],collections:[],seasonAnnotations:[]}});});
 await page.goto('/anime#anime=reviewed-guide-fixture');
 const guide=page.getByRole('region',{name:'Series season guide'});
 await expect(guide.locator('.season-guide-row')).toHaveCount(3);
 await expect(guide).toContainText('40 episodes in the original series');
 await expect(guide.locator('.season-guide-row').nth(2)).toContainText('14 episodes');
 await expect(guide).toContainText('separate spin-off');
 await page.getByText('More anime information',{exact:true}).click();
 await expect(page.getByText('Raw provider season 4: 13 listed episodes')).toBeVisible();
});

test('detail header disclosures remain clickable above the artwork hero',async({page})=>{
 const entry={kind:'anime',id:'menu-layer',title:'Fictional menu layering',aliases:[],genres:[],synopsis:'',seasons:[]};
 await page.route('**/api/library',route=>route.fulfill({json:{schemaVersion:1,mediaKind:'anime',revision:1,entries:[entry],progress:[],collections:[],seasonAnnotations:[]}}));
 await page.goto('/anime#anime=menu-layer');
 await expect(page.getByRole('heading',{name:entry.title,exact:true})).toBeVisible();
 for(const width of [320,390,768,1280,1860]){
  await page.setViewportSize({width,height:900});
  await page.getByRole('button',{name:'Cloud settings, connected'}).click();
  await page.getByRole('button',{name:'Sign out',exact:true}).click({trial:true});
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Master controls',exact:true}).click();
  await page.getByRole('button',{name:'Export backup',exact:true}).click({trial:true});
  await page.keyboard.press('Escape');
 }
});

test('two open anime pages automatically reconcile independent stale saves',async({page,context})=>{
 const entry=(id:string)=>({kind:'anime',id,title:'Fictional '+id,aliases:[],genres:[],synopsis:'',seasons:[]});
 let saved={schemaVersion:1,mediaKind:'anime',revision:1,entries:[entry('concurrent-a'),entry('concurrent-b')],progress:[],collections:[],seasonAnnotations:[]};
 let conflicts=0,writes=0;
 let release!:()=>void;
 const gate=new Promise<void>(resolve=>{release=resolve;});
 await context.route('**/api/library',async route=>{
   if(route.request().method()==='PUT'){
     const draft=route.request().postDataJSON();
     await gate;
     if(draft.revision!==saved.revision){conflicts++;await route.fulfill({status:409,json:{error:'Revision conflict'}});return;}
     saved={...draft,revision:saved.revision+1};writes++;
   }
   await route.fulfill({json:saved});
 });
 const other=await context.newPage();
 try {
   await page.goto('/anime#anime=concurrent-a');
   await other.goto('/anime#anime=concurrent-b');
   const first=page.getByLabel('My rating',{exact:true}),second=other.getByLabel('My rating',{exact:true});
   await expect(first).toBeVisible();await expect(second).toBeVisible();
   await first.selectOption('8');await second.selectOption('9');
   release();
   await expect.poll(()=>writes).toBe(2);
   expect(conflicts).toBeGreaterThanOrEqual(1);
   expect(saved.revision).toBe(3);
   expect(saved.progress.map((p:{animeId:string;rating:number})=>[p.animeId,p.rating]).sort()).toEqual([['concurrent-a',8],['concurrent-b',9]]);
   for(const tab of [page,other]){
     await expect(tab.getByRole('button',{name:'Cloud settings, connected'})).toBeVisible();
     await expect(tab.getByRole('heading',{name:'Recover unsaved changes'})).toHaveCount(0);
   }
   await page.reload();await other.reload();
   await expect(first).toHaveValue('8');await expect(second).toHaveValue('9');
 }finally{release();await other.close();}
});

test('a real same-record conflict never overwrites the other saved rating',async({page})=>{
 const entry={kind:'anime',id:'overlap-fixture',title:'Fictional overlap',aliases:[],genres:[],synopsis:'',seasons:[]};
 const progress={animeId:entry.id,status:'planned',updatedAt:'2026-01-01',watchedEpisodeIds:[],tags:[],collectionIds:[]};
 let saved={schemaVersion:1,mediaKind:'anime',revision:1,entries:[entry],progress:[progress],collections:[],seasonAnnotations:[]};
 let writes=0;
 await page.route('**/api/library',async route=>{
   if(route.request().method()==='PUT'){
     writes++;
     if(writes===1){saved={...saved,revision:2,progress:[{...progress,rating:9} as typeof progress]};}
     await route.fulfill({status:409,json:{error:'Revision conflict'}});return;
   }
   await route.fulfill({json:saved});
 });
 await page.goto('/anime#anime=overlap-fixture');
 await page.getByLabel('My rating',{exact:true}).selectOption('8');
 await expect(page.getByRole('heading',{name:'Recover unsaved changes'})).toBeVisible();
 await expect(page.getByLabel('My rating',{exact:true})).toHaveValue('8');
 expect(writes).toBe(1);
 expect(saved.progress[0]).toMatchObject({rating:9});
});

test('a background metadata revision does not block personal progress on the same title',async({page})=>{
 const entry={kind:'anime',id:'metadata-race',title:'Fictional metadata race',aliases:[],genres:[],synopsis:'',seasons:[]};
 let saved={schemaVersion:1,mediaKind:'anime',revision:1,entries:[entry],progress:[],collections:[],seasonAnnotations:[]};
 let writes=0;
 await page.route('**/api/library',async route=>{
   if(route.request().method()==='PUT'){
     const draft=route.request().postDataJSON();
     writes++;
     if(writes===1){
       saved={...saved,revision:2,entries:[{...entry,releaseYear:2020} as typeof entry]};
       await route.fulfill({status:409,json:{error:'Revision conflict'}});return;
     }
     expect(draft.revision).toBe(2);expect(draft.entries[0].releaseYear).toBe(2020);expect(draft.progress[0].rating).toBe(7);
     saved={...draft,revision:3};
   }
   await route.fulfill({json:saved});
 });
 await page.goto('/anime#anime=metadata-race');
 await page.getByLabel('My rating',{exact:true}).selectOption('7');
 await expect(page.getByRole('button',{name:'Cloud settings, connected'})).toBeVisible();
 await expect.poll(()=>saved.revision).toBe(3);
 await expect(page.getByRole('heading',{name:'Recover unsaved changes'})).toHaveCount(0);
 expect(writes).toBe(2);
});

test('cloud connectivity remains fixed during an unconfirmed private write',async({page})=>{
  const entry={kind:'anime',id:'cloud-presentation-fixture',title:'Fictional cloud control',aliases:[],genres:[],synopsis:'',seasons:[]};
  let saved={schemaVersion:1,mediaKind:'anime',revision:1,entries:[entry],progress:[],seasonAnnotations:[],collections:[]};
  let releaseWrite!:()=>void;
  const gate=new Promise<void>(resolve=>{releaseWrite=resolve;});
  await page.route('**/api/library',async route=>{
    if(route.request().method()==='PUT'){
      await gate;
      saved={...route.request().postDataJSON(),revision:saved.revision+1};
    }
    await route.fulfill({json:saved});
  });
  try{
    await page.goto('/anime#anime=cloud-presentation-fixture');
    const cloud=page.getByRole('button',{name:'Cloud settings, connected'});
    await expect(cloud).toHaveCSS('width','42px');
    await cloud.click();
    await expect(page.locator('.cloud-menu .header-menu-panel')).toContainText('No pending changes');
    await page.keyboard.press('Escape');
    await page.getByLabel('My rating',{exact:true}).selectOption('8');
    await cloud.click();
    await expect(page.locator('.cloud-menu .header-menu-panel')).toContainText(/Unsaved changes|Saving or refreshing library/);
    await expect(cloud).toHaveCSS('width','42px');
    await expect(cloud.locator('.cloud-indicator')).toHaveClass('cloud-indicator connected');
    await expect(page.locator('.cloud-menu .header-menu-panel')).toContainText('Saving or refreshing library');
    await expect(cloud).toHaveCSS('height','42px');
    releaseWrite();
    await expect(page.locator('.cloud-menu .header-menu-panel')).toContainText('No pending changes');
  }finally{releaseWrite();}
});


test('private themes and management views remain separate from browsing',async({page})=>{
 await page.route('**/api/library',r=>r.fulfill({json:{schemaVersion:1,mediaKind:'anime',revision:1,entries:[],progress:[],collections:[],seasonAnnotations:[]}}));
 await page.goto('/all-anime');
 await expect(page.getByText('Enrich library metadata',{exact:true})).not.toBeVisible();
 await expect(page.getByText('Detailed viewing statistics',{exact:true})).not.toBeVisible();
 for(const name of ['Plum','Sage','Sepia','Charcoal']){
  await page.getByRole('button',{name:/Choose colour theme/}).click();
  await page.getByRole('button',{name:'Use '+name+' theme'}).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme',name.toLowerCase());
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 }
 await page.getByRole('button',{name:/Choose colour theme/}).click();await page.getByRole('button',{name:'Use Sage theme'}).click();
 await page.reload();await expect(page.locator('html')).toHaveAttribute('data-theme','sage');
 await page.getByRole('button',{name:'Master controls'}).click();await page.getByRole('button',{name:'Analytics',exact:true}).click();
 await expect(page).toHaveURL(/\/analytics$/);await expect(page.getByRole('heading',{name:'Viewing statistics'})).toBeVisible();
 await page.getByRole('button',{name:'Master controls'}).click();await page.getByRole('button',{name:'Metadata and cover maintenance'}).click();
 await expect(page).toHaveURL(/\/maintenance$/);await expect(page.getByRole('heading',{name:'Metadata and cover maintenance'})).toBeVisible();
 await page.goBack();await expect(page.getByRole('heading',{name:'Viewing statistics'})).toBeVisible();
});
