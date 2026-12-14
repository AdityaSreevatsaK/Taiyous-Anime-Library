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
  expect(initial.thumb).toBe('#7894bd');
  expect(initial.track).toBe('#191d26');
  // Modern desktop Chromium exposes native scrollbar pseudo-element computed styles.
  if(browserName==='chromium' && initial.fine){
    expect(initial.width).toBe('18px');
    expect(initial.gradient).toContain('linear-gradient');
    expect(initial.glow).toContain('inset');
    expect(initial.colour).toBe('auto');
  }
  if(browserName==='firefox' && initial.fine && initial.standard){
    expect(initial.colour).toBe('rgb(120, 148, 189) rgb(25, 29, 38)');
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

test('forced colours and narrow screens keep system scrollbar settings',async({page,context,browserName})=>{
  await page.setViewportSize({width:1280,height:800});
  await page.goto('/?demo=1');
  await expect(page.getByRole('heading',{name:'Browse your catalogue'})).toBeVisible();
  // Compare to a control document in the same browser and media mode. Headless
  // engines can suppress native scrollbar painting, even with an author value
  // of auto; do not mistake that platform policy for a site-specific rule.
  const control=await context.newPage();
  const nativeStyles=()=>({
    width:getComputedStyle(document.documentElement).scrollbarWidth,
    colour:getComputedStyle(document.documentElement).scrollbarColor,
    supports:CSS.supports('scrollbar-color','red blue'),
    rich:matchMedia('(forced-colors: none) and (pointer: fine) and (min-width: 600px)').matches,
  });
  try{
    await control.setViewportSize({width:1280,height:800});
    await control.setContent('<!doctype html><html><body style="min-height:2200px">Native scrollbar reference</body></html>');
    if(browserName!=='webkit'){
      await page.emulateMedia({forcedColors:'active',reducedMotion:'reduce'});
      await control.emulateMedia({forcedColors:'active',reducedMotion:'reduce'});
      expect(await page.evaluate(()=>matchMedia('(forced-colors: active)').matches)).toBe(true);
      expect(await control.evaluate(()=>matchMedia('(forced-colors: active)').matches)).toBe(true);
      const expected=await control.evaluate(nativeStyles);
      const actual=await page.evaluate(nativeStyles);
      expect(actual.rich).toBe(false);
      expect(actual.colour).toBe('auto');
      expect(actual.width).toBe(expected.width);
      // The forced-colours CSS must explicitly request the system values,
      // even if the browser's headless policy overrides the computed width.
      const reset=await page.evaluate(()=>{
        const rules=Array.from(document.styleSheets).flatMap(sheet=>{try{return Array.from(sheet.cssRules);}catch{return [];}});
        return rules.some(rule=>rule instanceof CSSMediaRule&&rule.conditionText==='(forced-colors: active)'&&Array.from(rule.cssRules).some(child=>child instanceof CSSStyleRule&&document.documentElement.matches(child.selectorText)&&child.style.getPropertyValue('scrollbar-width')==='auto'&&child.style.getPropertyValue('scrollbar-color')==='auto'));
      });
      expect(reset).toBe(true);
      await page.evaluate(()=>{document.body.style.minHeight='2200px';window.scrollTo(0,0);});
      await page.bringToFront();
      await page.keyboard.press('End');
      await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeGreaterThan(0);
      await page.emulateMedia({forcedColors:'none'});
      await control.emulateMedia({forcedColors:'none'});
    }
    await page.setViewportSize({width:390,height:800});
    await control.setViewportSize({width:390,height:800});
    const result=await page.evaluate(nativeStyles);
    const expected=await control.evaluate(nativeStyles);
    expect(result.rich).toBe(false);
    if(result.supports){expect(result.colour).toBe(expected.colour);expect(result.width).toBe(expected.width);}
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }finally{await control.close();}
});
