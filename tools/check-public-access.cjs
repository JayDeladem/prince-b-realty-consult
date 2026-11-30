// Read-only smoke test of the deployed site. A spoofed UA is not proof of
// reachability from OpenAI IPs or evidence of indexing/citation.
const fs = require('node:fs/promises');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const {SITE} = require('./seo.cjs');
const AGENT = 'Mozilla/5.0 (compatible; OAI-SearchBot/1.4; +https://openai.com/searchbot)';
async function request(url) {
  const response = await fetch(url,{headers:{'User-Agent':AGENT},signal:AbortSignal.timeout(30000),redirect:'follow'});
  return {status:response.status,body:await response.text(),url:response.url,robots:response.headers.get('x-robots-tag')};
}
async function audit() {
  let failures = 0;
  const root = new URL('/robots.txt',SITE).href, robots = await request(root);
  console.log(`Effective robots.txt: ${root} → HTTP ${robots.status}`);
  if (robots.status === 404 || robots.status === 410) console.log('No robots.txt restriction is published at the effective domain root.');
  else {
    // Do not silently misinterpret changed domain-level rules with an ad-hoc parser.
    console.log('Domain-root robots response needs review for OAI-SearchBot before declaring access:',robots.body);
    failures++;
  }
  const sitemap = new JSDOM(await fs.readFile(path.resolve(__dirname,'../dist/sitemap.xml'),'utf8'),{contentType:'text/xml'}).window.document;
  const urls = [...sitemap.querySelectorAll('loc')].map(el=>el.textContent);
  for (const url of [...urls,new URL('sitemap.xml',SITE).href]) {
    const response = await request(url);
    let problem = response.status === 200 ? '' : 'not HTTP 200';
    if (/noindex/i.test(response.robots || '')) problem ||= 'X-Robots-Tag prohibits indexing';
    if (url.endsWith('sitemap.xml') && response.status === 200) {
      const xml=new JSDOM(response.body,{contentType:'text/xml'}).window.document;
      const deployed=[...xml.querySelectorAll('loc')].map(el=>el.textContent);
      if (JSON.stringify(deployed.sort()) !== JSON.stringify([...urls].sort())) problem ||= 'deployed sitemap differs from validated artifact';
    } else if (response.status === 200) {
      const document=new JSDOM(response.body,{url}).window.document;
      if (document.querySelector('link[rel="canonical"]')?.href !== url) problem ||= 'canonical is missing or differs';
      if (/noindex/i.test(document.querySelector('meta[name="robots"]')?.content || '')) problem ||= 'HTML prohibits indexing';
      if (url.endsWith('/services.html') && !document.querySelector('#company-service-answers')) problem ||= 'approved company answers are not deployed';
      if (url.endsWith('/faq.html') && !document.querySelector('.faq-answer')) problem ||= 'FAQ answers missing from initial HTML';
      if (url.includes('/properties/') && (!document.querySelector('#detail-type')?.textContent.trim() || document.querySelector('#property-details-content')?.hidden !== false)) problem ||= 'property content missing from initial HTML';
    }
    console.log(`${problem ? 'FAIL' : 'PASS'} HTTP ${response.status} ${url}${problem ? ' — '+problem : ''}`);
    if (problem) failures++;
  }
  console.log('This checks HTTP access and initial HTML only; search citations require a separate ChatGPT Search test.');
  if (failures) process.exitCode=1;
  return failures;
}
if (require.main === module) audit().catch(error => { console.error('Public access audit failed:',error.message); process.exitCode=1; });
module.exports={audit};
