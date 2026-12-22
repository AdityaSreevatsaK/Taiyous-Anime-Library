import {expect,test,type Page,type Route} from '@playwright/test';

const entry=(id:string)=>({kind:'anime',id,title:'Fictional '+id,aliases:[],genres:[],synopsis:'',seasons:[]});
type Row={animeId:string;rating?:number;comment?:string};
const library=(...ids:string[])=>({schemaVersion:1,mediaKind:'anime',revision:1,entries:ids.map(entry),progress:[] as Row[],collections:[],seasonAnnotations:[]});
const expired=(route:Route)=>route.fulfill({status:401,json:{error:'Sign-in required'}});
const rating=(page:Page)=>page.getByLabel('My rating',{exact:true});
const returnToTab=(page:Page)=>page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));

test('an expired session clears a tab without unsaved edits',async({page})=>{
  let signedIn=true;
  await page.route('**/api/library',route=>signedIn?route.fulfill({json:library('expiry')}):expired(route));
  await page.goto('/anime#anime=expiry');
  await expect(rating(page)).toBeVisible();
  signedIn=false;
  await returnToTab(page);
  await expect(page.getByText('Your session has ended. Sign in again to open your library.')).toBeVisible();
  await expect(page.getByRole('link',{name:'Sign in with Hugging Face'})).toBeVisible();
  await expect(page.getByText('Fictional expiry')).toHaveCount(0);
});

test('signing out clears other clean tabs and keeps a draft in a tab with unsaved edits',async({page,context})=>{
  let signedIn=true,writes=0;
  await context.route('**/api/library',route=>{
    if(!signedIn)return expired(route);
    if(route.request().method()==='PUT')writes++;
    return route.fulfill({json:library('tabs')});
  });
  await context.route('**/api/auth/logout',route=>{signedIn=false;return route.fulfill({status:204});});
  const clean=await context.newPage(),edited=await context.newPage();
  for(const tab of [page,clean,edited]){await tab.goto('/anime#anime=tabs');await expect(rating(tab)).toBeVisible();}
  // Hold the edit in its tab: autosave waits while the browser reports itself offline.
  await edited.evaluate(()=>{Object.defineProperty(navigator,'onLine',{configurable:true,value:false});window.dispatchEvent(new Event('offline'));});
  await rating(edited).selectOption('8');
  await page.getByRole('button',{name:'Cloud settings, connected'}).click();
  await page.getByRole('button',{name:'Sign out',exact:true}).click();
  await expect(page.getByText('Signed out.',{exact:true})).toBeVisible();
  await expect(clean.getByText('Your session has ended. Sign in again to open your library.')).toBeVisible();
  await expect(clean.getByText('Fictional tabs')).toHaveCount(0);
  await expect(edited.getByRole('heading',{name:'Sign in to save your changes'})).toBeVisible();
  await expect(rating(edited)).toHaveValue('8');
  expect(writes).toBe(0);
});

test('unsaved edits survive expiry and save after signing in from a new tab',async({page})=>{
  let signedIn=false,attempts=0;
  let saved=library('renew');
  await page.route('**/api/library',route=>{
    if(route.request().method()==='PUT'){
      attempts++;
      if(!signedIn)return expired(route);
      saved={...route.request().postDataJSON(),revision:saved.revision+1};
    }
    return route.fulfill({json:saved});
  });
  await page.goto('/anime#anime=renew');
  await rating(page).selectOption('8');
  await expect(page.getByRole('heading',{name:'Sign in to save your changes'})).toBeVisible();
  const link=page.getByRole('link',{name:/Sign in again/});
  await expect(link).toHaveAttribute('href','/api/auth/login');
  await expect(link).toHaveAttribute('target','_blank');
  await expect(link).toHaveAttribute('rel','noopener noreferrer');
  await expect(page.getByRole('button',{name:'Export unsaved draft'})).toBeVisible();
  // Further edits must not trigger automatic attempts while signed out.
  await rating(page).selectOption('9');
  await page.waitForTimeout(2500);
  expect(attempts).toBe(1);
  signedIn=true;
  await page.getByRole('button',{name:'Retry save'}).click();
  await expect.poll(()=>saved.progress[0]?.rating).toBe(9);
  await expect(page.getByRole('region',{name:'Save status'})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Cloud settings, connected'})).toBeVisible();
});

test('a retry after signing in again cannot overwrite a newer saved rating',async({page})=>{
  let signedIn=false;
  const row={animeId:'newer',status:'planned',updatedAt:'2026-01-01',watchedEpisodeIds:[],tags:[],collectionIds:[]};
  let saved={...library('newer'),progress:[row] as Row[]};
  await page.route('**/api/library',route=>{
    if(route.request().method()!=='PUT')return route.fulfill({json:saved});
    return signedIn?route.fulfill({status:409,json:{error:'Revision conflict'}}):expired(route);
  });
  await page.goto('/anime#anime=newer');
  await rating(page).selectOption('8');
  await expect(page.getByRole('heading',{name:'Sign in to save your changes'})).toBeVisible();
  saved={...saved,revision:2,progress:[{...row,rating:3}]};
  signedIn=true;
  await page.getByRole('button',{name:'Retry save'}).click();
  await expect(page.getByRole('heading',{name:'Recover unsaved changes'})).toBeVisible();
  await expect(rating(page)).toHaveValue('8');
  expect(saved.progress[0]?.rating).toBe(3);
});

test('typing continues during a save and the later text is saved afterwards',async({page})=>{
  let saved=library('typing');
  const comments:Array<string|undefined>=[];
  let release!:()=>void;
  const gate=new Promise<void>(resolve=>{release=resolve;});
  await page.route('**/api/library',async route=>{
    if(route.request().method()==='PUT'){
      const next=route.request().postDataJSON();
      expect(next.revision).toBe(saved.revision);
      comments.push(next.progress[0].comment);
      if(comments.length===1)await gate;
      saved={...next,revision:saved.revision+1};
    }
    await route.fulfill({json:saved});
  });
  try{
    await page.goto('/anime#anime=typing');
    await page.getByText('Personal notes, tags & collections').click();
    const comment=page.getByLabel('Comment',{exact:true});
    await comment.click();
    await page.keyboard.type('First');
    await expect.poll(()=>comments.length).toBe(1);
    await expect(comment).toBeEnabled();
    await expect(comment).toBeFocused();
    await page.keyboard.type(' and second');
    release();
    await expect.poll(()=>saved.progress[0]?.comment).toBe('First and second');
    expect(comments).toEqual(['First','First and second']);
    await expect(comment).toBeFocused();
    await expect(comment).toHaveValue('First and second');
  }finally{release();}
});

test('a temporary failure stays visible while scrolled and retries automatically',async({page})=>{
  let saved=library('retry'),attempts=0;
  await page.route('**/api/library',route=>{
    if(route.request().method()==='PUT'){
      attempts++;
      if(attempts===1)return route.fulfill({status:503,json:{error:'Private service unavailable',stage:'request'}});
      saved={...route.request().postDataJSON(),revision:saved.revision+1};
    }
    return route.fulfill({json:saved});
  });
  await page.setViewportSize({width:390,height:600});
  await page.goto('/anime#anime=retry');
  await rating(page).selectOption('8');
  const status=page.getByRole('region',{name:'Save status'});
  await expect(status).toContainText('temporarily unavailable');
  await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
  await expect(status).toBeInViewport();
  await expect(status.getByRole('button',{name:'Retry save'})).toBeInViewport();
  await expect.poll(()=>attempts,{timeout:12_000}).toBe(2);
  await expect(status).toHaveCount(0);
  expect(saved.progress[0]?.rating).toBe(8);
});

test('a stalled save times out and a later edit to the same title saves without a conflict',async({page})=>{
  let saved=library('stalled'),writes=0;
  await page.route('**/api/library',route=>{
    if(route.request().method()==='PUT'){
      writes++;
      const next=route.request().postDataJSON();
      if(next.revision!==saved.revision)return route.fulfill({status:409,json:{error:'Revision conflict'}});
      saved={...next,revision:saved.revision+1};
      // The first write is applied, but its reply never arrives.
      if(writes===1)return;
    }
    return route.fulfill({json:saved});
  });
  await page.clock.install();
  await page.goto('/anime#anime=stalled');
  await rating(page).selectOption('8');
  await expect.poll(()=>writes).toBe(1);
  await page.clock.fastForward(91_000);
  const status=page.getByRole('region',{name:'Save status'});
  await expect(status).toContainText('could not be reached');
  await expect(rating(page)).toHaveValue('8');
  await rating(page).selectOption('9');
  await expect.poll(()=>saved.progress[0]?.rating).toBe(9);
  await expect(status).toHaveCount(0);
  await expect(rating(page)).toHaveValue('9');
});
