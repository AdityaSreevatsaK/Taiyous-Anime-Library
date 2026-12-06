// Read-only deployed asset and browser evidence. No private credentials or writes.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {setTimeout as sleep} from 'node:timers/promises';
import {chromium} from '@playwright/test';
import {entries,initialProgress,collections} from '../src/data/catalogue.ts';

const fixtureImages=new Map(entries.slice(0,2).map((_,i)=>['https://static.tvmaze.com/uploads/images/fictional-'+i+'.webp',readFileSync('public/art/landscape-'+i+'.webp')]));
const fixture={schemaVersion:1,mediaKind:'anime',revision:1,entries:entries.map((entry,i)=>({...entry,artwork:i<2?{url:[...fixtureImages.keys()][i],source:'Fictional fixture',licence:'Synthetic test art',attribution:'Local test fixture'}:undefined,metadataSources:i===0?[{provider:'tvmaze',externalId:1,retrievedAt:'2026-01-01',communityRating:8.482727272727273,listedEpisodeCount:7,seasonCounts:[{season:1,episodes:4},{season:2,episodes:3}]}]:undefined})),progress:initialProgress,collections,seasonAnnotations:[]};

const event=JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'));
const production='https://taiyous-anime-library.pages.dev';
const output='release-evidence/pages';
mkdirSync(output,{recursive:true});
const html=readFileSync('dist/index.html','utf8');
const assets=[...new Set([...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"/g)].map(m=>m[1]))];
assert.ok(assets.some(a=>a.endsWith('.js'))&&assets.some(a=>a.endsWith('.css')),'Expected hashed build assets');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const request=(url,opts={})=>fetch(url,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000),...opts});
async function previewOrigin(){
  if(!event.pull_request)return production;
  const pr=event.pull_request;
  assert.equal(pr.head.repo.full_name,process.env.GITHUB_REPOSITORY);
  const response=await request('https://api.github.com/repos/'+process.env.GITHUB_REPOSITORY+'/issues/'+pr.number+'/comments?per_page=100',{
    headers:{Authorization:'Bearer '+process.env.GITHUB_TOKEN,Accept:'application/vnd.github+json'}
  });
  assert.equal(response.status,200,'Cannot read PR preview metadata');
  const comments=await response.json();
  const match=comments.filter(c=>c.user?.login==='cloudflare-workers-and-pages[bot]'&&c.body?.includes('<code>'+pr.head.sha.slice(0,7)+'</code>')&&c.body?.includes('Deploy successful!')).at(-1);
  const url=match?.body.match(/https:\/\/[a-z0-9-]+\.taiyous-anime-library\.pages\.dev/);
  if(!url){
    const report=comments.filter(c=>c.user?.login==='cloudflare-workers-and-pages[bot]'&&c.body?.includes('<code>'+pr.head.sha.slice(0,7)+'</code>')).at(-1);
    const status=report?.body?.match(/<strong>Status:<\/strong><\/td>\s*<td>([\s\S]*?)<\/td>/)?.[1]?.replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ').trim();
    throw new Error('Exact commit preview not ready: '+pr.head.sha.slice(0,7)+'; '+(status??'no matching deployment status yet'));
  }
  return url[0];
}
let origin,assetEvidence,authStatus,lastError;
// Allow delayed Pages Git builds after provider incidents, but never skip exact asset checks.
const deadline=Date.now()+12*60*1000;
let attempt=0;
while(Date.now()<deadline){
  attempt++;
  try{
    origin=await previewOrigin();
    const response=await request(origin+'/');
    assert.equal(response.status,200,'Pages app shell');
    assert.match(response.headers.get('content-security-policy')??'',/frame-ancestors 'none'/,'App CSP');
    assert.equal(response.headers.get('x-content-type-options'),'nosniff','App content type protection');
    assert.equal(response.headers.get('x-frame-options'),'DENY','App frame protection');
    assert.equal(response.headers.get('referrer-policy'),'no-referrer','App referrer protection');
    assert.equal(hash(await response.text()),hash(html),'Pages HTML differs from local build');
    for(const path of ['/all-anime','/currently-watching','/plan-to-watch','/completed','/on-hold','/dropped','/favourites','/archived','/genres','/collections','/anime']){
      const shell=await request(origin+path);
      assert.equal(shell.status,200,'Dedicated route '+path);
      assert.equal(hash(await shell.text()),hash(html),'Route shell differs '+path);
      assert.match(shell.headers.get('cache-control')??'',/no-store/,'Route shell must not cache '+path);
    }
    const favicon=await request(origin+'/branding/favicon.svg');
    assert.equal(favicon.status,200,'Bookmark favicon unavailable');
    assert.match(favicon.headers.get('content-type')??'',/image\/svg\+xml/,'Favicon MIME type');
    assert.equal(hash(await favicon.text()),hash(readFileSync('dist/branding/favicon.svg','utf8')),'Favicon differs');
    assetEvidence=[];
    for(const asset of assets){
      const remote=await request(origin+asset);
      assert.equal(remote.status,200,'Pages asset unavailable');
      const bytes=Buffer.from(await remote.arrayBuffer()),expected=readFileSync('dist'+asset);
      assert.equal(hash(bytes),hash(expected),'Pages asset differs: '+asset);
      assetEvidence.push({asset,sha256:hash(bytes),bytes:bytes.length});
    }
    const auth=await request(origin+'/api/library');
    authStatus=auth.status;
    assert.ok(event.pull_request?[401,503].includes(authStatus):authStatus===401,'Signed-out API must reject access');
    assert.match(auth.headers.get('cache-control')??'',/no-store/,'Private API must not cache');
    assert.match(auth.headers.get('content-security-policy')??'',/default-src 'none'/,'Private API CSP');
    assert.equal(auth.headers.get('cross-origin-resource-policy'),'same-origin','Private API resource isolation');
    assert.match(auth.headers.get('strict-transport-security')??'',/max-age=31536000/,'Private API HSTS');
    // Empty invalid payloads without cookies cannot make a valid data mutation.
    const sameOrigin=await request(origin+'/api/library',{method:'PUT',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'});
    const foreignOrigin=await request(origin+'/api/library',{method:'PUT',headers:{Origin:'https://example.invalid','Content-Type':'application/json'},body:'{}'});
    assert.ok(event.pull_request?[401,503].includes(sameOrigin.status):sameOrigin.status===401,'Unauthenticated write must be rejected');
    assert.ok(event.pull_request?[403,503].includes(foreignOrigin.status):foreignOrigin.status===403,'Cross-origin write must be rejected');
    // Non-mutating signed-out checks: no OAuth attempt allocation and no valid credentials.
    const denied=async(path,opts,expected)=>{const res=await request(origin+path,opts);assert.ok(event.pull_request?[expected,503].includes(res.status):res.status===expected,'Unexpected security response '+path);return res.status;};
    const extra={malformedCallback:await denied('/api/auth/callback',{},400),crossSiteLogin:await denied('/api/auth/login',{headers:{'Sec-Fetch-Site':'cross-site'}},403),invalidCookie:await denied('/api/library',{headers:{Cookie:'__Host-taiyou-anime-session=invalid'}},401),metadataSearch:await denied('/api/metadata/search',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'},401),logoutAll:await denied('/api/auth/logout-all',{method:'POST',headers:{Origin:origin}},401),unknownEndpoint:await denied('/api/unknown',{},404)};
    writeFileSync(output+'/security.json',JSON.stringify({appHeaders:true,apiNoStore:true,apiCsp:true,signedOutRead:authStatus,signedOutWrite:sameOrigin.status,crossOriginWrite:foreignOrigin.status,...extra},null,2)+'\n');
    lastError=undefined;break;
  }catch(error){
    lastError=error;
    console.log('Pages verification attempt '+attempt+': '+(error instanceof Error?error.message:String(error)));
    if(Date.now()<deadline)await sleep(Math.min(15000,deadline-Date.now()));
  }
}
if(lastError)throw lastError;
const evidence={origin,commit:event.pull_request?.head.sha??process.env.GITHUB_SHA,htmlSha256:hash(html),assets:assetEvidence,authStatus,viewports:[],privateFixture:true};
const browser=await chromium.launch();
try{
  // Production entry must always use the private API, regardless of old query flags.
  const signedOut=await browser.newContext({serviceWorkers:'block'});
  try {
    let attempts=0;
    await signedOut.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin!==origin||req.method()!=='GET')return route.abort();
      if(url.pathname==='/api/library')return route.fulfill({status:401,json:{error:'Sign-in required'}});
      if(url.pathname==='/api/auth/login'){attempts++;return route.fulfill({status:303,headers:{Location:'/?auth=signed-out'}});}
      if(url.pathname.startsWith('/api/'))return route.abort();
      return route.continue();
    });
    const page=await signedOut.newPage();
    await page.goto(origin+'/');
    await page.getByText('Signed out.',{exact:true}).waitFor();
    assert.equal(attempts,1,'Root must initiate sign-in once');
    for(const query of ['?demo=1','?local=1','?private=0','?private=1','all-anime','currently-watching','genres#genre=Fantasy','collections#collection=collection%3Aone','anime#anime=private']){
      await page.goto(origin+'/'+query);
      await page.getByRole('link',{name:'Sign in with Hugging Face'}).waitFor();
      assert.equal(await page.locator('.series-card').count(),0,'Production query must not expose demo or local data');
    }
    assert.equal(attempts,1,'Pending sign-in must not loop');
    evidence.privateOnlyEntry=true;
  }finally{await signedOut.close();}
  // Mocked private journal uses the actual deployed JS/CSS.
  const widths=[320,390,768,960,1280,1860];
  for(const width of widths){
    const context=await browser.newContext({viewport:{width,height:1000},serviceWorkers:'block'});
    try{
      await context.route('**/*',async route=>{
        const req=route.request();
        if(req.method()!=='GET')return route.abort();
        if(fixtureImages.has(req.url()))return route.fulfill({contentType:'image/webp',body:fixtureImages.get(req.url())});
        if(!req.url().startsWith(origin+'/'))return route.abort();
        const path=new URL(req.url()).pathname;
        if(path==='/api/library')return route.fulfill({json:fixture});
        if(path.startsWith('/api/'))return route.abort();
        return route.continue();
      });
      const page=await context.newPage();
      await page.goto(origin+'/',{waitUntil:'networkidle'});
      await page.getByRole('heading',{name:'Where stories come alive.'}).waitFor();
      await page.locator('.home-jacket:not(.home-jacket-pending)').first().waitFor();
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Home overflow at '+width);
      await page.screenshot({path:output+'/home-'+width+'.png',animations:'disabled'});
      await page.getByRole('link',{name:'Explore all anime'}).click();
      await page.getByRole('heading',{name:'All Anime',exact:true}).waitFor();
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Catalogue overflow at '+width);
      await page.locator('.cover-image').first().waitFor();
      await page.evaluate(()=>Promise.all([...document.images].filter(i=>i.loading!=='lazy'||i.getBoundingClientRect().top<innerHeight).map(i=>i.decode().catch(()=>{}))));
      assert.ok(await page.locator('.cover-image').first().evaluate(i=>i.naturalWidth>0),'Fixture cover did not load');
      assert.ok(await page.locator('.title-cover-name').first().isVisible(),'Missing cover has title jacket');
      assert.ok(await page.getByText('Community 8.5/10',{exact:true}).first().isVisible(),'Community score rounded');
      assert.equal(await page.getByRole('button',{name:'Sign out',exact:true}).count(),0,'Sign out must not clutter catalogue');
      assert.equal(await page.getByRole('button',{name:'+ Add anime',exact:true}).count(),0,'Management must not clutter catalogue');
      const grid=await page.getByRole('button',{name:'Grid',exact:true}).boundingBox(),list=await page.getByRole('button',{name:'List',exact:true}).boundingBox();
      assert.ok(list.x-grid.x-grid.width>=7,'Grid/List controls touch at '+width);
      await page.screenshot({path:output+'/catalogue-'+width+'.png',animations:'disabled'});
      if(width===390||width===1860){const cloud=page.getByRole('button',{name:'Cloud settings, connected'});await cloud.click();await page.getByRole('button',{name:'Sign out',exact:true}).waitFor();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Cloud menu overflow');await page.screenshot({path:output+'/cloud-'+width+'.png',animations:'disabled'});await page.keyboard.press('Escape');await page.getByRole('button',{name:'Master controls',exact:true}).click();await page.getByRole('button',{name:'Export backup'}).waitFor();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Management menu overflow');await page.screenshot({path:output+'/management-'+width+'.png',animations:'disabled'});await page.keyboard.press('Escape');}
      await page.getByRole('link',{name:/The Azure Archive/}).click();
      await page.getByRole('heading',{name:'The Azure Archive',exact:true}).waitFor();
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Detail overflow at '+width);
      await page.locator('.detail-cover').evaluate(i=>i.decode());
      assert.ok(await page.locator('.detail-cover').evaluate(i=>i.naturalWidth>0),'Detail artwork did not load');
      const guide=page.getByRole('region',{name:'Series season guide'});
      await guide.getByText('Season 1',{exact:true}).waitFor();
      assert.equal(await guide.locator('.season-guide-row').count(),2,'Provider season guide');
      assert.ok(await guide.getByText('7 episodes listed',{exact:true}).isVisible(),'Provider total visible');
      assert.ok(await page.getByRole('heading',{name:'Synopsis',exact:true}).isVisible(),'Synopsis panel missing');
      await page.getByRole('button',{name:'Cloud settings, connected'}).click();
      await page.getByRole('button',{name:'Sign out',exact:true}).click({trial:true});
      await page.keyboard.press('Escape');
      await page.getByRole('button',{name:'Master controls',exact:true}).click();
      await page.getByRole('button',{name:'Export backup',exact:true}).click({trial:true});
      await page.keyboard.press('Escape');
      await page.screenshot({path:output+'/detail-'+width+'.png',animations:'disabled',fullPage:true});
      await page.reload();
      await page.getByRole('heading',{name:'The Azure Archive',exact:true}).waitFor();
      await page.getByRole('button',{name:'Back to catalogue'}).click();
      await page.getByRole('heading',{name:'All Anime',exact:true}).waitFor();
      if(width===390||width===1860){
        await page.goto(origin+'/currently-watching');
        await page.getByRole('heading',{name:'Watching',exact:true}).waitFor();
        assert.equal(await page.locator('.series-card').count(),1,'Watching route scope');
        await page.goto(origin+'/genres#genre=Fantasy');
        await page.getByRole('heading',{name:'Fantasy anime',exact:true}).waitFor();
        await page.reload();await page.getByRole('heading',{name:'Fantasy anime',exact:true}).waitFor();
      }
      evidence.viewports.push(width);
    }finally{await context.close();}
  }
}finally{await browser.close();}
writeFileSync(output+'/verification.json',JSON.stringify(evidence,null,2)+'\n');
console.log('PAGES_VERIFIED '+JSON.stringify(evidence));
