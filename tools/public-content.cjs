const company = require('../content/company.json');
function node(document, tag, cls, value) {
  const el = document.createElement(tag); if (cls) el.className = cls; if (value != null) el.textContent = value; return el;
}
function services(document) {
  for (const [selector, full] of [['#services-list',true],['#home-services-list',false]]) {
    const mount = document.querySelector(selector); if (!mount) continue;
    mount.replaceChildren(); mount.dataset.prerendered = 'true'; mount.setAttribute('aria-busy','false');
    (full ? company.services : company.services.slice(0,3)).forEach(service => {
      const article = node(document,'article',full ? 'full-service-card' : 'service-card');
      const icon = node(document,'div','service-icon',service.icon); icon.setAttribute('aria-hidden','true');
      article.append(icon,node(document,'h3','',service.title),node(document,'p','',service.description));
      if (full) { const link=node(document,'a','service-link','Enquire About This Service'); link.href='contact.html'; article.append(link); }
      mount.append(article);
    });
  }
}
function validateFAQs(records) {
  if (!Array.isArray(records)) throw new Error('WCM FAQs must be a complete public array');
  const ids = new Set();
  return records.filter(record => {
    if (!record || (record.publication_status !== undefined && !['published','draft','unpublished','archived'].includes(record.publication_status))) throw new Error('Invalid FAQ publication status');
    return record.publication_status === undefined || record.publication_status === 'published';
  }).map(record => {
    if (typeof record.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]*$/.test(record.id) || ids.has(record.id)
      || ['category','question','answer'].some(key => typeof record[key] !== 'string' || !record[key].trim())
      || (record.featured !== undefined && typeof record.featured !== 'boolean')) throw new Error('Incomplete or duplicate published FAQ');
    ids.add(record.id); return record;
  });
}
// Match the public accordion's plain-text paragraphs and list markers.
function answer(document, value) {
  const content = node(document,'div','faq-answer');
  let paragraph = [], list = null, last = null;
  function flush() { if (paragraph.length) content.append(node(document,'p','',paragraph.join('\n'))); paragraph=[]; }
  for (const line of value.replace(/\r\n?/g,'\n').split('\n')) {
    if (!line.trim()) { flush(); list=null; last=null; continue; }
    const bullet = /^\s*([•*-])\s+(.*)$/.exec(line), numbered = /^\s*(\d+)[.)]\s+(.*)$/.exec(line);
    if (bullet || numbered) {
      flush(); const type = numbered ? 'OL' : 'UL';
      if (!list || list.tagName !== type) { list=node(document,type.toLowerCase()); content.append(list); }
      last=node(document,'li','',numbered ? numbered[2] : bullet[2]); if (numbered) last.value=Number(numbered[1]); list.append(last);
    } else if (list && last && /^\s+\S/.test(line)) last.append(document.createTextNode('\n'+line));
    else { list=null; last=null; paragraph.push(line); }
  }
  flush(); return content;
}
function faqs(document, records) {
  document.querySelectorAll('[data-faqs]').forEach(mount => {
    const featured = mount.dataset.faqs === 'featured';
    const selected = featured ? records.filter(record => record.featured === true).slice(0,5) : records;
    mount.replaceChildren(); mount.setAttribute('aria-busy','false');
    const groups = new Map();
    selected.forEach(record => {
      let parent = mount;
      if (!featured) {
        if (!groups.has(record.category)) { const section=node(document,'section','faq-group'); section.append(node(document,'h2','',record.category)); groups.set(record.category,section); mount.append(section); }
        parent=groups.get(record.category);
      }
      const details=node(document,'details','faq-item'); details.id=record.id;
      const summary=node(document,'summary','faq-question'), marker=node(document,'span','faq-marker','+'); marker.setAttribute('aria-hidden','true');
      summary.append(node(document,'h3','',record.question),marker); details.append(summary,answer(document,record.answer)); parent.append(details);
    });
    if (!selected.length) { const empty=node(document,'p','faq-state content-unavailable',featured ? 'No featured questions have been published yet.' : 'No FAQs have been published yet. Please contact our team with your questions.'); empty.setAttribute('role','status'); mount.append(empty); }
  });
  if (document.querySelector('[data-faqs]')) {
    const data=node(document,'script'); data.id='static-faq-data'; data.type='application/json';
    data.textContent=JSON.stringify(records).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029'); document.head.append(data);
  }
}
module.exports = {company, services, validateFAQs, faqs};
