// Read-only built-app or deployed production evidence. No preview deployments, private credentials or valid mutations.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {setTimeout as sleep} from 'node:timers/promises';
import {chromium} from '@playwright/test';
import {preview} from 'vite';
import {entries,initialProgress,collections} from '../src/data/catalogue.ts';

const fixtureImages=new Map(entries.slice(0,2).map((_,i)=>['https://static.tvmaze.com/uploads/images/fictional-'+i+'.webp',readFileSync('public/art/landscape-'+i+'.webp')]));
const fixture={schemaVersion:1,mediaKind:'anime',revision:1,entries:entries.map((entry,i)=>({...entry,artwork:i<2?{url:[...fixtureImages.keys()][i],source:'Fictional fixture',licence:'Synthetic test art',attribution:'Local test fixture'}:undefined,metadataSources:i===0?[{provider:'tvmaze',externalId:1,retrievedAt:'2026-01-01',communityRating:8.482727272727273,listedEpisodeCount:7,seasonCounts:[{season:1,episodes:4},{season:2,episodes:3}]}]:undefined})),progress:initialProgress,collections,seasonAnnotations:[]};

const localBuild=process.argv.includes('--local-build');
if(!localBuild){
  assert.equal(process.env.GITHUB_EVENT_NAME,'push','Live verification is restricted to production pushes');
  assert.equal(process.env.GITHUB_REF,'refs/heads/master','Live verification is restricted to master');
}
const production='https://taiyous-anime-library.pages.dev';
const output=localBuild?'release-evidence/built-ui':'release-evidence/pages';
mkdirSync(output,{recursive:true});
const html=readFileSync('dist/index.html','utf8');
const assets=[...new Set([...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"/g)].map(m=>m[1]))];
assert.ok(assets.some(a=>a.endsWith('.js'))&&assets.some(a=>a.endsWith('.css')),'Expected hashed build assets');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const request=(url,opts={})=>fetch(url,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000),...opts});
// Use the existing Vite dependency to serve dist on loopback. The browser
// intercepts private API calls with synthetic fixtures; no local edge/header
// emulation is presented as proof of live Cloudflare security.
async function startLocalBuild(){
  return preview({configFile:false,plugins:[{
    name:'raw-reference-fixture',
    configurePreviewServer(server){
      server.middlewares.use((req,res,next)=>{
        const path=req.url?.split('?')[0];
        if(path!=='/reference/anime-2026-27.json.gz'&&path!=='/reference/scores-2026-27.json.gz')return next();
        const bytes=readFileSync('dist'+path);
        res.setHeader('Content-Type','application/octet-stream');
        res.setHeader('Content-Length',bytes.length);
        res.setHeader('Cache-Control','no-store');
        res.end(bytes);
      });
    },
  }],preview:{host:'127.0.0.1',port:4183,strictPort:true}});
}
async function exactAssets(origin){
    const response=await request(origin+'/',{headers:{Accept:'text/html'}});
    assert.equal(response.status,200,'App shell');
    assert.equal(hash(await response.text()),hash(html),'App HTML differs from local build');
    for(const path of ['/all-anime','/currently-watching','/plan-to-watch','/completed','/on-hold','/dropped','/favourites','/archived','/genres','/collections','/tags','/analytics','/maintenance','/advanced-search','/anime']){
      const shell=await request(origin+path,{headers:{Accept:'text/html'}});
      assert.equal(shell.status,200,'Dedicated route '+path);
      assert.equal(hash(await shell.text()),hash(html),'Route shell differs '+path);
      if(!localBuild)assert.match(shell.headers.get('cache-control')??'',/no-store/,'Route shell must not cache '+path);
    }
    const favicon=await request(origin+'/branding/favicon.svg');
    assert.equal(favicon.status,200,'Bookmark favicon unavailable');
    assert.match(favicon.headers.get('content-type')??'',/image\/svg\+xml/,'Favicon MIME type');
    assert.equal(hash(await favicon.text()),hash(readFileSync('dist/branding/favicon.svg','utf8')),'Favicon differs');
    const assetEvidence=[];
    for(const asset of assets){
      const remote=await request(origin+asset);
      assert.equal(remote.status,200,'Pages asset unavailable');
      const bytes=Buffer.from(await remote.arrayBuffer()),expected=readFileSync('dist'+asset);
      assert.equal(hash(bytes),hash(expected),'Pages asset differs: '+asset);
      assetEvidence.push({asset,sha256:hash(bytes),bytes:bytes.length});
    }
    return assetEvidence;
}
let origin,assetEvidence,authStatus,lastError,localServer,browser;
try{
if(localBuild){
  localServer=await startLocalBuild();
  origin='http://127.0.0.1:4183';
  assetEvidence=await exactAssets(origin);
}else{
// Allow delayed Pages Git builds after provider incidents, but never skip exact asset checks.
const deadline=Date.now()+12*60*1000;
let attempt=0;
while(Date.now()<deadline){
  attempt++;
  try{
    origin=production;
    const response=await request(origin+'/');
    assert.equal(response.status,200,'Pages app shell');
    assert.match(response.headers.get('content-security-policy')??'',/frame-ancestors 'none'/,'App CSP');
    assert.equal(response.headers.get('x-content-type-options'),'nosniff','App content type protection');
    assert.equal(response.headers.get('x-frame-options'),'DENY','App frame protection');
    assert.equal(response.headers.get('referrer-policy'),'no-referrer','App referrer protection');
    assetEvidence=await exactAssets(origin);
    const auth=await request(origin+'/api/library');
    authStatus=auth.status;
    assert.equal(authStatus,401,'Signed-out API must reject access');
    assert.match(auth.headers.get('cache-control')??'',/no-store/,'Private API must not cache');
    assert.match(auth.headers.get('content-security-policy')??'',/default-src 'none'/,'Private API CSP');
    assert.equal(auth.headers.get('cross-origin-resource-policy'),'same-origin','Private API resource isolation');
    assert.match(auth.headers.get('strict-transport-security')??'',/max-age=31536000/,'Private API HSTS');
    // Empty invalid payloads without cookies cannot make a valid data mutation.
    const sameOrigin=await request(origin+'/api/library',{method:'PUT',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'});
    const foreignOrigin=await request(origin+'/api/library',{method:'PUT',headers:{Origin:'https://example.invalid','Content-Type':'application/json'},body:'{}'});
    assert.equal(sameOrigin.status,401,'Unauthenticated write must be rejected');
    assert.equal(foreignOrigin.status,403,'Cross-origin write must be rejected');
    // Non-mutating signed-out checks: no OAuth attempt allocation and no valid credentials.
    const denied=async(path,opts,expected)=>{const res=await request(origin+path,opts);assert.equal(res.status,expected,'Unexpected security response '+path);return res.status;};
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
}
const evidence={origin,commit:process.env.GITHUB_SHA,scope:localBuild?'local-production-build':'live-production',liveEdgeSecurityVerified:!localBuild,htmlSha256:hash(html),assets:assetEvidence,authStatus,viewports:[],privateFixture:true};
browser=await chromium.launch();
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
    for(const query of ['?demo=1','?local=1','?private=0','?private=1','all-anime','currently-watching','genres#genre=Fantasy','collections#collection=collection%3Aone','tags#tag=Fictional','analytics','maintenance','advanced-search','anime#anime=private']){
      await page.goto(origin+'/'+query);
      await page.getByRole('link',{name:'Sign in with Hugging Face'}).waitFor();
      assert.equal(await page.locator('.series-card').count(),0,'Production query must not expose demo or local data');
    }
    assert.equal(attempts,1,'Pending sign-in must not loop');
    evidence.privateOnlyEntry=true;
  }finally{await signedOut.close();}
  // Mocked private journal uses the exact built JS/CSS, locally or on production.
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
        for(const theme of ['Plum','Sage','Sepia','Charcoal']){
          await page.getByRole('button',{name:/Choose colour theme/}).click();
          await page.getByRole('button',{name:'Use '+theme+' theme'}).click();
          assert.equal(await page.locator('html').getAttribute('data-theme'),theme.toLowerCase());
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Theme overflow '+theme+' at '+width);
          await page.screenshot({path:output+'/catalogue-'+theme.toLowerCase()+'-'+width+'.png',animations:'disabled'});
        }
        await page.goto(origin+'/analytics');
        await page.getByRole('heading',{name:'Viewing statistics',exact:true}).waitFor();
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Analytics overflow');
        await page.screenshot({path:output+'/analytics-'+width+'.png',animations:'disabled'});
        await page.getByRole('link',{name:'Advanced search',exact:true}).click();
        await page.getByRole('heading',{name:'Find an anime'}).waitFor();
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Advanced search overflow');
        await page.screenshot({path:output+'/advanced-search-'+width+'.png',animations:'disabled'});
        await page.goto(origin+'/maintenance');
        await page.getByRole('heading',{name:'Metadata and cover maintenance',exact:true}).waitFor();
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Maintenance overflow');
        await page.screenshot({path:output+'/maintenance-'+width+'.png',animations:'disabled'});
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
writeFileSync(output+'/verification.json',JSON.stringify(evidence,null,2)+'\n');
console.log((localBuild?'BUILT_UI_VERIFIED ':'PAGES_VERIFIED ')+JSON.stringify(evidence));
}finally{
  try{await browser?.close();}
  finally{if(localServer)await new Promise((resolve,reject)=>localServer.httpServer.close(error=>error?reject(error):resolve()));}
}
