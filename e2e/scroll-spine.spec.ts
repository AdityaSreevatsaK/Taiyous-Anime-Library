import { expect, test } from '@playwright/test';

test('native scroll spine follows palette tokens across routes and nested scrollers', async ({page, browserName}) => {
  await page.setViewportSize({width:1280,height:800});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/?demo=1');
  await expect(page.getByRole('heading',{name:'Browse your catalogue'})).toBeVisible();
  const readSpine=()=>page.evaluate(()=>{
    const root=document.documentElement;
    const style=getComputedStyle(root);
    const thumb=getComputedStyle(root,'::-webkit-scrollbar-thumb');
    return {
      thumb:style.getPropertyValue('--library-scroll-thumb').trim(),
      track:style.getPropertyValue('--library-scroll-track').trim(),
      colour:style.scrollbarColor,
      nativeWidth:style.scrollbarWidth,
      width:getComputedStyle(root,'::-webkit-scrollbar').width,
      gradient:thumb.backgroundImage,
      glow:thumb.boxShadow,
      fine:matchMedia('(pointer: fine)').matches,
      pseudo:CSS.supports('selector(::-webkit-scrollbar)'),
      standard:CSS.supports('scrollbar-color','red blue'),
    };
  });
  const initial=await readSpine();
  expect(initial.thumb).toBe('#b48b54');
  expect(initial.track).toBe('#0e1724');
  // Modern desktop Chromium exposes native scrollbar pseudo-element computed styles.
  if(browserName==='chromium' && initial.fine){
    expect(initial.width).toBe('18px');
    expect(initial.gradient).toContain('linear-gradient');
    expect(initial.glow).toContain('inset');
    expect(initial.colour).toBe('auto');
  }
  if(browserName==='firefox' && initial.fine && initial.standard){
    expect(initial.colour).toBe('rgb(180, 139, 84) rgb(14, 23, 36)');
    expect(initial.nativeWidth).toBe('auto');
  }
  await page.getByRole('link',{name:/The Clockwork Garden/}).click();
  await expect(page.getByRole('heading',{name:'The Clockwork Garden'})).toBeVisible();
  expect((await readSpine()).thumb).toBe(initial.thumb);
  // Override only palette tokens in this synthetic test, not the production theme.
  // Ensure the native control inherits the new palette without event handlers.
  await page.evaluate(()=>{
    const root=document.documentElement;
    root.style.setProperty('--library-accent-muted','#527958');
    root.style.setProperty('--library-background','#dce7d7');
    const panel=document.createElement('div');
    panel.id='scroll-spine-test-panel';
    panel.tabIndex=0;
    panel.style.cssText='height:100px;width:240px;overflow:auto;position:fixed;top:100px;left:20px;z-index:1000;';
    const content=document.createElement('div');
    content.style.cssText='height:1000px;width:500px;';
    panel.append(content);
    document.body.append(panel);
  });
  const changed=await readSpine();
  expect(changed.thumb).toBe('#527958');
  expect(changed.track).toBe('#dce7d7');
  if(browserName==='chromium' && changed.fine)expect(changed.gradient).toContain('rgb(82, 121, 88)');
  if(browserName==='firefox' && changed.fine && changed.standard)expect(changed.colour).toBe('rgb(82, 121, 88) rgb(220, 231, 215)');
  const panel=page.locator('#scroll-spine-test-panel');
  expect(await panel.evaluate(el=>getComputedStyle(el).getPropertyValue('--library-scroll-thumb').trim())).toBe('#527958');
  if(browserName==='chromium' && changed.fine){
    expect(await panel.evaluate(el=>getComputedStyle(el,'::-webkit-scrollbar').width)).toBe('10px');
    expect(await panel.evaluate(el=>getComputedStyle(el,'::-webkit-scrollbar-thumb').backgroundImage)).toContain('linear-gradient');
  }
  // Exercise actual browser keyboard and wheel scrolling, not a synthetic scrollbar.
  await panel.focus();
  await page.keyboard.press('End');
  await expect.poll(()=>panel.evaluate(el=>el.scrollTop)).toBeGreaterThan(0);
  await panel.evaluate(el=>{el.scrollTop=0;el.scrollLeft=0;});
  await panel.hover();
  await page.mouse.wheel(120,240);
  await expect.poll(()=>panel.evaluate(el=>el.scrollTop)).toBeGreaterThan(0);
  await panel.evaluate(el=>el.remove());
  await page.evaluate(()=>{document.body.style.minHeight='2200px';window.scrollTo(0,0);});
  await page.keyboard.press('End');
  await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeGreaterThan(0);
});

test('forced colours and narrow screens keep system scrollbar settings',async({page,browserName})=>{
  await page.setViewportSize({width:1280,height:800});
  await page.goto('/?demo=1');
  await expect(page.getByRole('heading',{name:'Browse your catalogue'})).toBeVisible();
  if(browserName!=='webkit'){
    await page.emulateMedia({forcedColors:'active'});
    expect(await page.evaluate(()=>matchMedia('(forced-colors: active)').matches)).toBe(true);
    expect(await page.evaluate(()=>getComputedStyle(document.documentElement).scrollbarColor)).toBe('auto');
    expect(await page.evaluate(()=>getComputedStyle(document.documentElement).scrollbarWidth)).toBe('auto');
    await page.emulateMedia({forcedColors:'none'});
  }
  await page.setViewportSize({width:390,height:800});
  const result=await page.evaluate(()=>({
    rich:matchMedia('(forced-colors: none) and (pointer: fine) and (min-width: 600px)').matches,
    width:getComputedStyle(document.documentElement).scrollbarWidth,
    colour:getComputedStyle(document.documentElement).scrollbarColor,
    supports:CSS.supports('scrollbar-color','red blue'),
  }));
  expect(result.rich).toBe(false);
  if(result.supports){expect(result.colour).toBe('auto');expect(result.width).toBe('auto');}
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
