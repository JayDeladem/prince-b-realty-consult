const fs = require('node:fs/promises');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const {SITE, API, pages, canonical, propertyPath, metadata} = require('./seo.cjs');
const publicContent = require('./public-content.cjs');
const ROOT = path.resolve(__dirname, '..');
const OUTPUT = path.join(ROOT, 'dist');

function check(ok, message) { if (!ok) throw new Error(message); }
function text(value) { return typeof value === 'string' && value.trim().length > 0; }
function mediaUrl(value) {
  check(text(value), 'Missing media URL');
  const url = new URL(value, SITE);
  check(url.protocol === 'https:' && !url.username && !url.password, 'Media must use public HTTPS URLs');
  if (url.origin === new URL(SITE).origin) check(url.pathname.startsWith(new URL(SITE).pathname), 'Media escapes the project subpath');
  return url.href;
}
function published(records) {
  check(Array.isArray(records), 'Expected a complete JSON array from /properties; pagination/envelopes are not supported');
  check(records.every(p => p && ['published','draft','unpublished','archived'].includes(p.publication_status)), 'Missing or invalid publication_status');
  const selected = records.filter(p => p.publication_status === 'published');
  const slugs = new Set(), ids = new Set();
  for (const p of selected) {
    check(text(p.id) && !ids.has(p.id), 'Missing or duplicate property ID'); ids.add(p.id);
    check(typeof p.slug === 'string' && p.slug.length <= 120 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.slug) && !slugs.has(p.slug), 'Missing, unsafe or duplicate property slug'); slugs.add(p.slug);
    for (const key of ['title','description','display_location','location','price','property_type','status','updated_at']) check(text(p[key]), `${p.slug}: missing ${key}`);
    check(Number.isFinite(Date.parse(p.updated_at)), `${p.slug}: invalid updated_at`);
    check(['house','apartment','land'].includes(p.property_type), `${p.slug}: invalid property_type`);
    check(['active','sold','reserved','unavailable','unknown'].includes(p.status), `${p.slug}: invalid availability`);
    check(p.listing_type === undefined || ['sale','rent'].includes(p.listing_type), `${p.slug}: invalid listing_type`);
    check(p.price_ghs === null || (typeof p.price_ghs === 'number' && Number.isFinite(p.price_ghs) && p.price_ghs >= 0), `${p.slug}: invalid/missing price_ghs`);
    check(Array.isArray(p.images) && p.images.length > 0, `${p.slug}: missing images`); p.images.forEach(mediaUrl);
    check(Array.isArray(p.features) && p.features.every(text), `${p.slug}: invalid/missing features`);
    check(p.image_alts === undefined || (Array.isArray(p.image_alts) && p.image_alts.every(text)), `${p.slug}: invalid image_alts`);
    check(p.videos === undefined || Array.isArray(p.videos), `${p.slug}: invalid videos`); (p.videos || []).forEach(mediaUrl);
    check(p.featured === undefined || typeof p.featured === 'boolean', `${p.slug}: invalid featured flag`);
  }
  return selected.sort((a,b) => a.slug.localeCompare(b.slug));
}
// Compare all content used by HTML generation, ignoring response object key order.
function fingerprint(records) {
  const keys = ['id','slug','title','description','display_location','location','price','price_ghs','property_type','status','listing_type','updated_at','images','image_alts','features','videos','featured','bedrooms','area_sqft','plot_dimensions'];
  return JSON.stringify(records.map(p => keys.map(key => p[key] ?? null)));
}
async function getJson(route) {
  const response = await fetch(API + route, {headers:{Accept:'application/json'}, signal:AbortSignal.timeout(60000), cache:'no-store'});
  check(response.ok, `WCM ${route} returned HTTP ${response.status}`);
  const legacyImages=require('../content/cloudinary-images.json');
  const data=await response.json();
  return JSON.parse(JSON.stringify(data), (key,value)=>typeof value==='string'?(legacyImages[value]||value):value);
}
async function fetchProperties(get = getJson) {
  const records = published(await get('/properties'));
  // Verify each published detail exists and is complete, then re-read the list so
  // a publish/edit/unpublish during generation cannot produce a mixed snapshot.
  for (const p of records) {
    const detail = published([await get('/properties/' + encodeURIComponent(p.slug))]);
    check(fingerprint(detail) === fingerprint([p]), `${p.slug}: list/detail mismatch; retry after publishing finishes`);
  }
  check(fingerprint(published(await get('/properties'))) === fingerprint(records), 'Catalogue changed during build; retry after publishing finishes');
  return records;
}
const ghs = p => p.price.replace(/\bGHS\b/gi, 'GH₵');
const label = p => p.status === 'active' ? p.listing_type === 'rent' ? 'FOR RENT' : 'FOR SALE' : p.status.toUpperCase();
function create(document, tag, cls, value) {
  const el = document.createElement(tag); if (cls) el.className = cls; if (value != null) el.textContent = value; return el;
}
function card(document, p) {
  const article = create(document, 'article', 'property-card property-item');
  article.dataset.category = p.property_type; article.dataset.propertyId = p.id;
  const imageBox = create(document, 'div', 'property-image'), link = create(document, 'a'); link.href = propertyPath(p.slug);
  const image = create(document, 'img'); image.src = mediaUrl(p.images[0]); image.alt = p.image_alts?.[0] || p.title; link.append(image);
  imageBox.append(link, create(document, 'span', 'sale-tag', label(p)));
  const info = create(document, 'div', 'property-info'), price = create(document, 'div', 'property-price', ghs(p));
  info.append(create(document, 'h3', '', p.title), create(document, 'p', 'property-location', p.display_location), price);
  const meta = create(document, 'div', 'property-meta');
  [p.bedrooms == null ? null : `${p.bedrooms} Beds`, p.area_sqft ? `${p.area_sqft} sqft` : p.plot_dimensions].filter(Boolean).forEach(value => meta.append(create(document, 'span', '', value)));
  const details = create(document, 'a', 'btn btn-outline', 'View Details'); details.href = propertyPath(p.slug);
  info.append(meta, details); article.append(imageBox, info); return article;
}
function propertyDocument(html, p) {
  const dom = new JSDOM(html), document = dom.window.document;
  const base = document.createElement('base'); base.href = new URL(SITE).pathname; document.head.prepend(base);
  const description = `${p.title} in ${p.display_location}. ${p.price}. ${p.description}`.replace(/\s+/g, ' ').trim();
  metadata(document, {title:`${p.title} in ${p.display_location} | Prince B Realty Consult`, description, url:new URL(propertyPath(p.slug), SITE).href, image:mediaUrl(p.images[0]), imageAlt:p.image_alts?.[0] || p.title});
  document.querySelector('.property-detail-hero h1').textContent = p.title;
  document.querySelector('#property-loading').hidden = true;
  document.querySelector('#property-details-content').hidden = false;
  for (const [id, value] of Object.entries({'detail-title':p.title, 'detail-location':p.display_location, 'detail-price':ghs(p), 'detail-description':p.description})) document.getElementById(id).textContent = value;
  document.querySelector('#detail-type').textContent = 'Property type: ' + p.property_type;
  document.querySelector('.property-status').textContent = label(p);
  const image = document.querySelector('#main-property-image'); image.src = mediaUrl(p.images[0]); image.alt = p.image_alts?.[0] || p.title;
  const thumbnails = document.querySelector('#property-thumbnail-gallery');
  p.images.forEach((src, i) => { const img = create(document, 'img', 'property-thumbnail' + (i === 0 ? ' active' : '')); img.src = mediaUrl(src); img.alt = p.image_alts?.[i] || p.title + ' image ' + (i+1); thumbnails.append(img); });
  const features = document.querySelector('#detail-features'); p.features.forEach(value => features.append(create(document, 'li', '', value)));
  const videos = document.querySelector('#property-video-list');
  (p.videos || []).forEach((src, i) => { const video = create(document, 'video'); video.controls = true; video.setAttribute('playsinline',''); video.preload = 'metadata'; video.src = mediaUrl(src); video.setAttribute('aria-label', p.title + ' video ' + (i+1)); videos.append(video); });
  document.querySelector('#property-video-gallery').hidden = !p.videos?.length;
  document.querySelector('#property-whatsapp-link').href = 'https://wa.me/233540179637?text=' + encodeURIComponent(`Hello Prince B Realty Consult, I am interested in ${p.title} listed at ${p.price} in ${p.location}. Please provide more information.`);
  const data = document.createElement('script'); data.id = 'static-property-data'; data.type = 'application/json';
  data.textContent = JSON.stringify(p).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029'); document.head.append(data);
  return dom.serialize();
}
function addRoutes(document) {
  const script = document.createElement('script'); script.src = 'js/property-routes.js'; script.defer = true;
  [...document.querySelectorAll('script[src]')].find(node => node.getAttribute('src').split('?')[0] === 'js/script.js').before(script);
}
async function build({get = getJson, output = OUTPUT} = {}) {
  const STAGING = output + '.staging';
  const records = await fetchProperties(get); // No output is replaced until API validation succeeds.
  const faqs = publicContent.validateFAQs(await get('/faqs'));
  await fs.rm(STAGING, {recursive:true, force:true}); await fs.mkdir(STAGING);
  // Explicit allowlist: never ship the checkout, backend remnants or secrets.
  for (const directory of ['admin','css','js']) await fs.cp(path.join(ROOT, directory), path.join(STAGING, directory), {recursive:true, dereference:false, filter:async source => !(await fs.lstat(source)).isSymbolicLink()});
  const template = await fs.readFile(path.join(ROOT, 'property-details.html'), 'utf8');
  const routes = Object.create(null);
  for (const p of records) {
    for (const key of [p.slug,p.id]) { check(!routes[key] || routes[key] === propertyPath(p.slug), `Ambiguous legacy ID/slug: ${key}`); routes[key] = propertyPath(p.slug); }
  }
  await fs.writeFile(path.join(STAGING, 'js/property-routes.js'), '/* Generated from the validated published snapshot. */\nwindow.WCMPropertyRoutes = ' + JSON.stringify(routes).replace(/</g, '\\u003c') + ';\n');
  for (const [file,[title,description,image]] of Object.entries(pages)) {
    const dom = new JSDOM(await fs.readFile(path.join(ROOT,file),'utf8')), document = dom.window.document;
    metadata(document, {title,description,image,url:canonical(file)}); addRoutes(document);
    publicContent.services(document); publicContent.faqs(document,faqs);
    document.querySelectorAll('.property-grid').forEach(grid => {
      grid.replaceChildren();
      records.filter(p => p.status === 'active' && (grid.dataset.featured !== 'true' || p.featured)).sort((a,b) => (a.sort_order || 0) - (b.sort_order || 0)).forEach(p => grid.append(card(document,p)));
      if (!grid.children.length) { const empty = create(document,'p','content-unavailable','No properties are currently published in this selection.'); empty.setAttribute('role','status'); grid.append(empty); }
    });
    if (file === 'properties.html' && records.some(p => p.status !== 'active')) {
      const section = create(document,'section','section'), container = create(document,'div','container'), list = create(document,'ul');
      section.id = 'other-published-properties'; container.append(create(document,'h2','section-title','Other Published Properties'));
      records.filter(p => p.status !== 'active').forEach(p => { const item=create(document,'li'), link=create(document,'a','',`${p.title} — ${p.display_location} (${p.status})`); link.href=propertyPath(p.slug); item.append(link); list.append(item); });
      container.append(list); section.append(container); document.querySelector('main').append(section);
    }
    await fs.writeFile(path.join(STAGING,file), dom.serialize());
  }
  const legacy = new JSDOM(template); addRoutes(legacy.window.document);
  const fallback = legacy.window.document.createElement('noscript');
  fallback.append(create(legacy.window.document,'p','','Open a published property below; legacy query links require JavaScript to select a listing.'));
  const links = legacy.window.document.createElement('ul');
  records.forEach(p => { const item = legacy.window.document.createElement('li'), link = create(legacy.window.document,'a','',p.title + ' — ' + p.display_location); link.href = propertyPath(p.slug); item.append(link); links.append(item); });
  fallback.append(links); legacy.window.document.querySelector('#property-loading').after(fallback);
  await fs.writeFile(path.join(STAGING,'property-details.html'), legacy.serialize());
  for (const p of records) {
    const dom = new JSDOM(propertyDocument(template,p)); addRoutes(dom.window.document);
    const folder = path.join(STAGING,'properties',p.slug); await fs.mkdir(folder,{recursive:true});
    await fs.writeFile(path.join(folder,'index.html'),dom.serialize());
  }
  const entries = Object.keys(pages).map(file => ({url:canonical(file)})).concat(records.map(p => ({url:new URL(propertyPath(p.slug),SITE).href, updated:p.updated_at})));
  const xml = value => value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
  await fs.writeFile(path.join(STAGING,'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + entries.map(({url,updated}) => `  <url><loc>${xml(url)}</loc>${updated ? `<lastmod>${new Date(updated).toISOString()}</lastmod>` : ''}</url>`).join('\n') + '\n</urlset>\n');
  await fs.writeFile(path.join(STAGING,'.nojekyll'),'');
  const {verify} = require('./verify-seo.cjs'); await verify(STAGING);
  await fs.rm(output,{recursive:true,force:true}); await fs.rename(STAGING, output);
  console.log(`SEO build verified: ${entries.length} canonical URLs, ${records.length} published properties → dist/`);
  return records;
}
if (require.main === module) build().catch(error => { console.error('SEO BUILD FAILED — deployment stopped:', error.message); process.exitCode = 1; });
module.exports = {build, fetchProperties, published, propertyDocument, fingerprint};
