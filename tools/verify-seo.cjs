const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const {JSDOM} = require('jsdom');
const {SITE, pages, canonical, propertyPath} = require('./seo.cjs');
const {company, validateFAQs} = require('./public-content.cjs');
async function htmlFiles(folder) {
  const files = [];
  for (const entry of await fs.readdir(folder,{withFileTypes:true})) {
    const file = path.join(folder,entry.name);
    if (entry.isDirectory()) files.push(...await htmlFiles(file));
    else if (entry.name.endsWith('.html')) files.push(file);
  }
  return files;
}
async function verify(output = path.resolve(__dirname,'../dist')) {
  // JSDOM parses only: scripts and remote resources are never executed/loaded.
  const sitemap = new JSDOM(await fs.readFile(path.join(output,'sitemap.xml'),'utf8'),{contentType:'text/xml'}).window.document;
  const urls = [...sitemap.querySelectorAll('url > loc')].map(el => el.textContent);
  assert.equal(new Set(urls).size, urls.length, 'Duplicate sitemap URL');
  const expected = new Set(Object.keys(pages).map(canonical)), titles = new Set();
  let properties = 0;
  const listingDocument = new JSDOM(await fs.readFile(path.join(output,'properties.html'),'utf8'),{url:new URL('properties.html',SITE).href}).window.document;
  const listingLinks = new Set([...listingDocument.querySelectorAll('a[href]')].map(link => link.href));
  for (const file of await htmlFiles(output)) {
    const relative = path.relative(output,file).split(path.sep).join('/');
    const url = new URL(relative,SITE);
    const document = new JSDOM(await fs.readFile(file,'utf8'),{url:url.href}).window.document;
    const robots = document.querySelector('meta[name="robots"]')?.content || '';
    if (relative.startsWith('admin/') || relative === 'property-details.html') {
      assert.match(robots,/noindex/,relative + ' must be noindex');
      assert(!urls.includes(url.href),relative + ' must not be in sitemap');
    } else {
      assert(!robots.includes('noindex'),relative + ' unexpectedly noindex');
      assert.equal(document.querySelectorAll('title').length,1);
      assert(document.title.trim() && !titles.has(document.title),relative + ': missing/duplicate title'); titles.add(document.title);
      assert.equal(document.querySelectorAll('meta[name="description"]').length,1);
      assert(document.querySelector('meta[name="description"]').content.trim());
      assert.equal(document.querySelectorAll('link[rel="canonical"]').length,1);
      const target = document.querySelector('link[rel="canonical"]').href;
      const expectedUrl = relative === 'index.html' ? SITE : new URL(relative.replace(/\/index\.html$/,'/'),SITE).href;
      assert.equal(target,expectedUrl,relative + ': incorrect canonical');
      assert.equal(document.querySelector('meta[property="og:url"]')?.content,target);
      assert.equal(document.querySelector('meta[property="og:title"]')?.content,document.title);
      assert.equal(document.querySelector('meta[property="og:description"]')?.content,document.querySelector('meta[name="description"]').content);
      const image = document.querySelector('meta[property="og:image"]')?.content;
      assert(image?.startsWith('https://'),relative + ': image must be absolute HTTPS');
      assert.equal(document.querySelector('meta[name="twitter:image"]')?.content,image);
      if (relative === 'services.html') {
        const mount = document.querySelector('#services-list');
        assert.equal(mount.querySelectorAll('.full-service-card').length,company.services.length);
        for (const service of company.services) assert(mount.textContent.includes(service.title) && mount.textContent.includes(service.description),'Service must be in initial HTML');
        const answers=document.querySelector('#company-service-answers');
        assert(answers.textContent.includes(company.serviceArea));
        assert(answers.textContent.includes(company.address));
        assert.equal(answers.querySelector('a[href^="tel:"]').getAttribute('href'),'tel:'+company.phone);
        assert.equal(answers.querySelector('a[href^="mailto:"]').getAttribute('href'),'mailto:'+company.email);
      }
      if (relative === 'faq.html' || relative === 'index.html') {
        const faqs = validateFAQs(JSON.parse(document.querySelector('#static-faq-data').textContent));
        const selected = relative === 'index.html' ? faqs.filter(p => p.featured === true).slice(0,5) : faqs;
        assert.equal(document.querySelectorAll('[data-faqs] .faq-item').length,selected.length);
        for (const record of selected) {
          const details=document.getElementById(record.id);
          assert.equal(details.querySelector('h3').textContent,record.question);
          assert(details.querySelector('.faq-answer').textContent.trim(),'FAQ answer must be in initial HTML');
          assert(!details.closest('[hidden]'));
        }
      }
      if (relative.startsWith('properties/')) {
        const data = JSON.parse(document.querySelector('#static-property-data').textContent);
        assert.equal(data.publication_status,'published');
        assert.equal(target,new URL(propertyPath(data.slug),SITE).href);
        assert.equal(document.querySelector('.property-detail-hero h1').textContent,data.title);
        assert.equal(document.querySelector('#detail-description').textContent,data.description);
        assert.equal(document.querySelector('#detail-location').textContent,data.display_location);
        assert.equal(document.querySelector('#detail-type').textContent,'Property type: '+data.property_type);
        assert.equal(document.querySelector('#detail-price').textContent,data.price.replace(/\bGHS\b/gi,'GH₵'));
        assert(listingLinks.has(target),'Each published property needs an ordinary HTML link from the listings page');
        assert.equal(document.querySelector('#property-details-content').hidden,false);
        assert(!document.querySelector('#property-details-content').closest('[hidden]'));
        assert.equal(image,new URL(data.images[0],SITE).href);
        assert.equal(document.querySelectorAll('#detail-features li').length,data.features.length);
        expected.add(target); properties++;
      }
    }
    // Check every same-origin asset and navigation URL against the packaged output.
    for (const el of document.querySelectorAll('[href],[src],meta[property="og:image"]')) {
      const raw = el.getAttribute('href') ?? el.getAttribute('src') ?? el.content;
      if (!raw || raw.startsWith('#')) continue;
      const target = new URL(raw, document.baseURI);
      if (target.origin !== new URL(SITE).origin) continue;
      assert(target.pathname.startsWith(new URL(SITE).pathname),`${relative}: URL escapes project subpath: ${raw}`);
      let local = decodeURIComponent(target.pathname.slice(new URL(SITE).pathname.length));
      if (!local || local.endsWith('/')) local += 'index.html';
      await fs.access(path.join(output,local)).catch(() => assert.fail(`${relative}: missing target ${raw}`));
      if (relative !== 'property-details.html' && el.matches('.property-card a')) assert(!target.search,relative + ': property cards must use canonical paths');
    }
  }
  assert.deepEqual([...urls].sort(),[...expected].sort(),'Sitemap must contain exactly the canonical public pages and generated published properties');
  return {pages:urls.length,properties};
}
if (require.main === module) verify().then(result => console.log('SEO verified without browser JavaScript:',result)).catch(error => { console.error(error.message); process.exitCode=1; });
module.exports = {verify};
