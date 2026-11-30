const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const {build, fetchProperties, published} = require('../tools/build.cjs');
const {verify} = require('../tools/verify-seo.cjs');
const {SITE, pages} = require('../tools/seo.cjs');
function fixture() {
  return require('../listings.json').map((p,i) => ({...p,slug:p.id,publication_status:'published',featured:true,listing_type:i === 1 ? 'rent' : 'sale',updated_at:'2026-11-30T10:00:00Z'}));
}
function getFor(records) { return async route => structuredClone(route === '/faqs' ? require('../faqs.json').map((faq,i)=>({...faq,featured:i<5})) : route === '/properties' ? records : records.find(p => p.slug === route.split('/').pop()) || null); }
test('SEO snapshot rejects missing data, invalid media, duplicates and publication races', async () => {
  for (const value of [null, {items:fixture()}, [{}]]) assert.throws(() => published(value));
  for (const key of ['slug','title','description','images','features','price_ghs','updated_at']) {
    const records = fixture(); delete records[0][key]; assert.throws(() => published(records),key);
  }
  const invalid = fixture(); invalid[0].images = ['javascript:alert(1)']; assert.throws(() => published(invalid));
  assert.throws(() => published([...fixture(),fixture()[0]]));
  const draft = {...fixture()[0],publication_status:'draft'};
  assert.equal(published([draft]).length,0);
  await assert.rejects(fetchProperties(async route => route === '/properties' ? fixture() : null));
  let lists = 0;
  await assert.rejects(fetchProperties(async route => route === '/properties' ? (++lists === 1 ? fixture() : []) : getFor(fixture())(route)),/changed during build/);
});
test('static SEO output, canonical links, safe hydration and removal survive without browser JavaScript', async () => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(),'princeb-seo-')), output = path.join(temp,'dist');
  try {
    const records = fixture();
    records[0].description += ' Literal </script><img src=x onerror=alert(1)> & "quotes".';
    records[1].videos = ['https://media.example.test/tour.mp4'];
    await build({get:getFor(records),output});
    assert.deepEqual(await verify(output),{pages:10,properties:3});
    const html = await fs.readFile(path.join(output,'properties/house-1/index.html'),'utf8');
    const document = new JSDOM(html,{url:SITE+'properties/house-1/'}).window.document;
    assert.equal(document.querySelector('#detail-description').textContent,records[0].description);
    assert.equal(JSON.parse(document.querySelector('#static-property-data').textContent).description,records[0].description);
    assert(!document.querySelector('img[onerror]'));
    assert.equal(document.querySelector('#property-details-content').hidden,false);
    assert.equal(document.querySelector('link[rel=canonical]').href,SITE+'properties/house-1/');
    const home = new JSDOM(await fs.readFile(path.join(output,'index.html'),'utf8'),{url:SITE}).window.document;
    assert.equal(home.querySelector('[data-property-id="house-1"] a').href,SITE+'properties/house-1/');
    const serviceHtml = await fs.readFile(path.join(output,'services.html'),'utf8');
    const serviceDom = new JSDOM(serviceHtml,{url:SITE+'services.html',runScripts:'outside-only'});
    serviceDom.window.WCM={get:async()=>{throw new Error('503');}};
    serviceDom.window.eval(await fs.readFile(path.join(output,'js/services.js'),'utf8'));
    await new Promise(resolve => setTimeout(resolve,10));
    assert.equal(serviceDom.window.document.querySelectorAll('.full-service-card').length,7,'Approved service HTML survives an API outage');
    serviceDom.window.close();
    const faqDom = new JSDOM(await fs.readFile(path.join(output,'faq.html'),'utf8'),{url:SITE+'faq.html',runScripts:'outside-only'});
    faqDom.window.WCM={get:async()=>{throw new Error('FAQ API must not be needed for generated HTML');}};
    faqDom.window.eval(await fs.readFile(path.join(output,'js/faqs.js'),'utf8'));
    await new Promise(resolve => setTimeout(resolve,10));
    assert.equal(faqDom.window.document.querySelectorAll('.faq-item').length,require('../faqs.json').length);
    faqDom.window.close();
    // Exercise production scripts offline: retain gallery controls and PrinBot.
    const dom = new JSDOM(html,{url:SITE+'properties/house-1/',runScripts:'outside-only'}), w = dom.window;
    w.fetch = async () => { throw new Error('Offline'); }; w.AbortSignal = AbortSignal; w.console.warn = () => {};
    const scripts = await Promise.all(['config.js','property-routes.js','pricing.js','script.js','catalogue.js'].map(file => fs.readFile(path.join(output,'js',file),'utf8')));
    w.eval(scripts.join('\n'));
    await new Promise(resolve => setTimeout(resolve,20));
    assert.equal(w.document.querySelector('#property-details-content').hidden,false);
    assert.equal(w.document.querySelectorAll('.property-thumbnail').length,records[0].images.length);
    w.document.querySelectorAll('.property-thumbnail')[1].click();
    assert.equal(w.document.querySelector('#main-property-image').src,new URL(records[0].images[1],SITE).href);
    assert(w.document.querySelector('.chat-launcher'));
    assert.equal(w.WCM.propertyUrl({slug:'house-1'}),SITE+'properties/house-1/');
    dom.window.close();
    const before = await fs.readFile(path.join(output,'sitemap.xml'),'utf8');
    await assert.rejects(build({get:async () => {throw new Error('503');},output}),/503/);
    const incomplete = structuredClone(records); delete incomplete[0].description;
    await assert.rejects(build({get:getFor(incomplete),output}),/description/);
    await assert.rejects(build({get:async route => route === '/faqs' ? [{id:'faq-01',question:'Incomplete'}] : getFor(records)(route),output}),/FAQ/);
    assert.equal(await fs.readFile(path.join(output,'sitemap.xml'),'utf8'),before);
    records[0].publication_status = 'unpublished';
    records[1].status = 'sold';
    records[1].price = 'Price on request'; records[1].price_ghs = null;
    await build({get:getFor(records),output});
    await assert.rejects(fs.access(path.join(output,'properties/house-1/index.html')));
    assert(!(await fs.readFile(path.join(output,'sitemap.xml'),'utf8')).includes('/house-1/'));
    await build({get:getFor([]),output});
    assert.deepEqual(await verify(output),{pages:Object.keys(pages).length,properties:0});
  } finally { await fs.rm(temp,{recursive:true,force:true}); }
});
