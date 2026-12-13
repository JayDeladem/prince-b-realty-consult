const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {JSDOM}=require('jsdom');
const root=path.resolve(__dirname,'..');
const prefix='https://jaydeladem.github.io/prince-b-realty-consult/';
const api='https://api.princebrealty.com/api/v1';
const localApi='http://127.0.0.1:3000/api/v1';
const clone=value=>JSON.parse(JSON.stringify(value));
function fixture(){
 const properties=JSON.parse(fs.readFileSync(path.join(root,'listings.json'),'utf8')).map((item,index)=>({...item,slug:item.id,listing_type:index===1?'rent':'sale',featured:true,publication_status:'published',sort_order:index,image_alts:[item.title],videos:index===0?['https://media.example.test/property-tour.mp4']:[],updated_at:'2026-11-25T12:00:00Z'}));
 const gallery=['a11.jpeg','a10.jpeg','property8.avif','office.avif','a12.jpeg','a1.jpeg'].map((image,index)=>({id:'gallery-'+index,title:'Gallery '+index,caption:'A project',alt:'Project photo',image_url:prefix+'images/'+image,sort_order:index,publication_status:'published',updated_at:'2026-11-25T12:00:00Z'}));
 const faqs=JSON.parse(fs.readFileSync(path.join(root,'faqs.json'),'utf8')).map((item,index)=>({...item,featured:index<6,publication_status:'published',sort_order:index,updated_at:'2026-11-25T12:00:00Z'}));
 const services=[{id:'valuation',title:'Property Valuation',description:'Professional valuation services.',icon:'⚖',sort_order:0,publication_status:'published',updated_at:'2026-11-25T12:00:00Z'},{id:'property-sales',title:'Buying and Selling',description:'Support for buyers and sellers.',icon:'⌂',sort_order:1,publication_status:'published',updated_at:'2026-11-25T12:00:00Z'}];
 return {properties,gallery,faqs,services,exchangeRate:{rate:0.0001,asOf:'2026-11-30',stale:true},user:null,token:'anonymous-csrf',blocked:false,calls:[],sequence:0};
}
async function wait(check){for(let i=0;i<200;i++){if(check())return;await new Promise(resolve=>setTimeout(resolve,5));}throw new Error('UI state did not settle');}
async function page(file,state,query='',pageOrigin=prefix){
 const dom=new JSDOM(fs.readFileSync(path.join(root,file),'utf8'),{url:new URL(file+query,pageOrigin).href,runScripts:'outside-only'}),w=dom.window,redirects=[];
 if(state.welcomed)w.localStorage.setItem('princeb-prinbot-welcomed','1');
 if(state.viewport){
  Object.defineProperty(w,'innerWidth',{value:state.viewport.width,writable:true});
  Object.defineProperty(w,'innerHeight',{value:state.viewport.height,writable:true});
  const viewport=Object.assign(new w.EventTarget(),state.viewport);
  Object.defineProperty(w,'visualViewport',{value:viewport,configurable:true});
 }
 w.AbortSignal=AbortSignal;w.HTMLElement.prototype.scrollIntoView=function(){};w.requestAnimationFrame=fn=>{fn();return 1;};w.cancelAnimationFrame=()=>{};w.confirm=()=>true;
 w.fetch=async(url,options={})=>{
  state.calls.push({url:String(url),options});
  const answer=(status,body)=>({ok:status>=200&&status<300,status,json:async()=>clone(body)});
  if(String(url)===w.WCM.chatUrl)return answer(200,{reply:'PrinBot still connected',listings:[],demo:false,moderation:'clean'});
  const activeApi=w.WCM.apiBaseUrl.replace(/\/$/,'');
  assert(String(url).startsWith(activeApi+'/'),'Unexpected API URL: '+url);assert(!String(url).includes('/api/v1/api/v1'));
  const endpoint=String(url).slice(activeApi.length),route=endpoint.split('?')[0],method=options.method||'GET';
  if(state.failRoutes?.includes(route))return answer(503,{error:'Temporarily unavailable'});
  if(route.startsWith('/auth/')||route.startsWith('/admin/'))assert.equal(options.credentials,'include');
  if(route==='/auth/session'){
   if(state.blocked)state.token='blocked-'+(++state.sequence);
   return answer(200,{user:state.blocked?null:state.user,csrfToken:state.token});
  }
  const body=typeof options.body==='string'?JSON.parse(options.body):null;
  if(method!=='GET'&&options.headers?.['X-CSRF-Token']!==state.token)return answer(403,{error:'CSRF token missing'});
  if(route==='/admin/media'&&method==='POST')return answer(201,{id:'image-1',url:activeApi+'/media/00000000-0000-4000-8000-000000000002'});
  if(route==='/admin/media/videos'&&method==='POST')return answer(201,{id:'video-1',url:activeApi+'/media/00000000-0000-4000-8000-000000000001',content_type:'video/mp4'});
  if(route==='/exchange-rates/ghs-usd')return state.exchangeRate?answer(200,state.exchangeRate):answer(404,{error:'Exchange rate unavailable'});
  if(route==='/auth/sign-in'){
   if(body.email!=='staff@example.test'||body.password!=='test-only-password')return answer(401,{error:'Email or password is incorrect.'});
   state.user={id:'staff-1',email:body.email,role:'super_admin'};state.token='signed-in-csrf';return answer(200,{user:state.user,csrfToken:state.token});
  }
  if(route==='/auth/sign-out'){state.user=null;return answer(204,null);}
  if(route.startsWith('/admin/')&&!state.user)return answer(401,{error:'Sign in to manage content.'});
  const match=/^\/(?:admin\/)?(properties|services|gallery|faqs)(?:\/([^/]+))?$/.exec(route);
  if(match){
   const kind=match[1],id=decodeURIComponent(match[2]||''),admin=route.startsWith('/admin/'),records=state[kind];
   if(method==='GET'){
    if(id){const record=records.find(item=>(admin?item.id:item.slug)===id&&(admin||item.publication_status==='published'));return answer(record?200:404,record||{error:'Content not found'});}
    return answer(200,records.filter(item=>admin||item.publication_status==='published').sort((a,b)=>a.sort_order-b.sort_order));
   }
   if(method==='POST'){
    const record={...body,id:'created-'+(++state.sequence),updated_at:'2026-11-25T13:00:00Z'};
    if(kind==='properties')record.url=prefix+'property-details.html?id='+record.slug;
    records.push(record);return answer(201,record);
   }
   const index=records.findIndex(item=>item.id===id);if(index<0)return answer(404,{error:'Content not found'});
   if(method==='PATCH'){Object.assign(records[index],body);return answer(200,records[index]);}
   if(method==='DELETE'){records.splice(index,1);return answer(204,null);}
  }
  if(route==='/admin/users')return answer(200,[state.user]);
  if(route==='/admin/logs')return answer(200,{items:[],total:0,page:1,pageSize:50});
  return answer(404,{error:'Not found'});
 };
 for(const script of Array.from(w.document.querySelectorAll('script[src]'))){
  const url=new URL(script.getAttribute('src'),w.location.href);assert(url.pathname.startsWith('/prince-b-realty-consult/'));
  const relative=url.pathname.slice('/prince-b-realty-consult/'.length);
  if(relative==='admin/admin.js'||relative==='admin/login.js')w.WCMAdmin.redirect=(route,replace)=>redirects.push({url:w.WCMAdmin.href(route),replace});
  await vm.runInContext(fs.readFileSync(path.join(root,relative),'utf8'),dom.getInternalVMContext());
 }
 await wait(()=>Array.from(w.document.querySelectorAll('[data-faqs]')).every(mount=>mount.getAttribute('aria-busy')==='false'));
 return {dom,w,doc:w.document,redirects};
}
function submit(p,form,button=form.querySelector('button[type=submit]')){form.dispatchEvent(new p.w.SubmitEvent('submit',{bubbles:true,cancelable:true,submitter:button}));}

test('mobile visual viewport follows the keyboard, preserves older history and restores normal size',async()=>{
 const p=await page('index.html',{...fixture(),viewport:{width:320,height:700,offsetTop:0,scale:1}});
 const panel=p.doc.querySelector('.property-chat'),history=p.doc.querySelector('.chat-messages');
 const input=p.doc.querySelector('.chat-composer input'),viewport=p.w.visualViewport;
 let historyHeight=300;
 Object.defineProperty(history,'scrollHeight',{get:()=>1200});
 Object.defineProperty(history,'clientHeight',{get:()=>historyHeight});
 p.doc.querySelector('.chat-launcher').click();
 assert.equal(panel.style.getPropertyValue('--chat-mobile-height'),'588px');
 history.scrollTop=900;history.dispatchEvent(new p.w.Event('scroll'));
 input.focus();historyHeight=180;viewport.height=340;viewport.offsetTop=30;
 viewport.dispatchEvent(new p.w.Event('resize'));
 assert(panel.classList.contains('chat-keyboard-open'));
 assert.equal(panel.style.getPropertyValue('--chat-mobile-height'),'324px');
 assert.equal(panel.style.getPropertyValue('--chat-mobile-top'),'38px');
 assert.equal(history.scrollTop,1200); // Real layout clamps this to the new bottom.
 history.scrollTop=300;history.dispatchEvent(new p.w.Event('scroll'));
 viewport.height=320;viewport.offsetTop=45;viewport.dispatchEvent(new p.w.Event('resize'));
 assert.equal(history.scrollTop,300);
 viewport.offsetTop=50;viewport.dispatchEvent(new p.w.Event('scroll'));
 assert.equal(history.scrollTop,300);
 input.value='Hello';
 const tap=new p.w.Event('pointerdown',{bubbles:true,cancelable:true});
 p.doc.querySelector('.chat-send').dispatchEvent(tap);assert(tap.defaultPrevented);
 submit(p,p.doc.querySelector('.chat-form'));
 await wait(()=>p.doc.querySelector('.chat-messages').textContent.includes('PrinBot still connected'));
 assert(panel.classList.contains('chat-keyboard-open'));
 assert.equal(p.doc.querySelector('.chat-question').textContent,'Hello');
 assert.equal(p.doc.querySelector('.chat-send').disabled,false);
 assert.equal(p.doc.activeElement,input);
 history.scrollTop=300;history.dispatchEvent(new p.w.Event('scroll'));
 historyHeight=400;viewport.height=700;viewport.offsetTop=0;viewport.dispatchEvent(new p.w.Event('resize'));
 assert(!panel.classList.contains('chat-keyboard-open'));
 assert.equal(panel.style.getPropertyValue('--chat-mobile-height'),'588px');
 assert.equal(history.scrollTop,300);
 p.dom.window.close();
});

test('mobile fallback tracks a resized window without visualViewport and ignores pinch zoom as a keyboard',async()=>{
 const p=await page('index.html',{...fixture(),viewport:{width:360,height:740,offsetTop:0,scale:1}});
 const panel=p.doc.querySelector('.property-chat'),viewport=p.w.visualViewport;
 p.doc.querySelector('.chat-launcher').click();
 viewport.scale=2;viewport.height=370;viewport.dispatchEvent(new p.w.Event('resize'));
 assert(!panel.classList.contains('chat-keyboard-open'));
 viewport.scale=1;viewport.height=740;viewport.dispatchEvent(new p.w.Event('resize'));
 Object.defineProperty(p.w,'visualViewport',{value:null});
 p.w.innerHeight=350;p.w.dispatchEvent(new p.w.Event('resize'));
 assert(panel.classList.contains('chat-keyboard-open'));
 assert.equal(panel.style.getPropertyValue('--chat-mobile-height'),'334px');
 p.w.innerHeight=740;p.w.dispatchEvent(new p.w.Event('resize'));
 assert(!panel.classList.contains('chat-keyboard-open'));
 p.dom.window.close();
});

test('launcher welcomes first-time visitors, supports dismissal and stays quiet on return visits',async()=>{
 const p=await page('index.html',fixture());
 assert.equal(p.doc.querySelector('.chat-launcher-welcome').hidden,false);
 assert.equal(p.w.localStorage.getItem('princeb-prinbot-welcomed'),'1');
 p.doc.querySelector('.chat-welcome-open').click();
 assert.equal(p.doc.querySelector('.property-chat').hidden,false);
 assert.equal(p.doc.querySelectorAll('.chat-portraits img').length,3);
 for(const image of p.doc.querySelectorAll('.chat-portraits img')){
  assert.equal(image.alt,'');
  const url=new URL(image.src);
  assert.equal(url.protocol,'https:');
  assert.equal(url.hostname,'res.cloudinary.com');
  assert.match(url.pathname,/\/image\/upload\/.*\/prince-b\/frontend\/prinbot-customer(?:-[23])?\.png\.png$/);
 }
 const pause=p.doc.querySelector('.chat-slideshow-toggle');pause.click();
 assert.equal(pause.getAttribute('aria-pressed'),'true');
 assert(p.doc.querySelector('.chat-header').classList.contains('chat-slideshow-paused'));
 pause.click();assert.equal(pause.getAttribute('aria-pressed'),'false');
 assert.equal(p.doc.querySelector('.chat-launcher-welcome').hidden,true);
 p.doc.querySelector('.chat-close').click();
 assert.equal(p.doc.querySelector('.property-chat').hidden,true);
 assert.equal(p.doc.activeElement,p.doc.querySelector('.chat-launcher'));
 p.dom.window.close();
 const returning=await page('properties.html',{...fixture(),welcomed:true});
 await wait(()=>returning.doc.querySelectorAll('.property-item').length===3);
 assert.equal(returning.doc.querySelector('.chat-launcher-welcome').hidden,true);
 assert.equal(returning.doc.querySelector('.chat-starter'),null);
 returning.dom.window.close();
 const dismiss=await page('index.html',fixture());
 dismiss.doc.querySelector('.chat-welcome-close').click();
 assert.equal(dismiss.doc.querySelector('.chat-launcher-welcome').hidden,true);
 assert.equal(dismiss.doc.querySelector('.property-chat').hidden,true);
 dismiss.dom.window.close();
});
test('admin HTML and every local asset resolve under the GitHub Pages project path',()=>{
 for(const file of ['admin/index.html','admin/login.html']){
  const dom=new JSDOM(fs.readFileSync(path.join(root,file),'utf8'),{url:prefix+file});
  for(const node of dom.window.document.querySelectorAll('script[src],link[href],img[src]')){
   const value=node.getAttribute('src')||node.getAttribute('href'),url=new URL(value,prefix+file);
   if(url.origin!==new URL(prefix).origin)continue;
   assert(url.href.startsWith(prefix),value);assert(fs.existsSync(path.join(root,url.pathname.slice('/prince-b-realty-consult/'.length))),value);
  }dom.window.close();
 }
 assert(!/^\s*-\s*admin\s*$/m.test(fs.readFileSync(path.join(root,'_config.yml'),'utf8')));
});
test('WCM and PrinBot select local endpoints on localhost and deployed endpoints on GitHub Pages',async()=>{
 for(const [url,expected,expectedChat] of [
  ['http://127.0.0.1:8765/prince-b-realty-consult/',localApi,'http://127.0.0.1:8000/chat'],
  ['https://jaydeladem.github.io/prince-b-realty-consult/',api,'https://chatbot.princebrealty.com/chat'],
 ]){
  const dom=new JSDOM('',{url,runScripts:'outside-only'});
  const calls=[];
  dom.window.AbortSignal=AbortSignal;
  dom.window.fetch=async request=>{
   calls.push(String(request));
   return {ok:true,status:200,json:async()=>({rate:0.0001,asOf:'2026-11-30'})};
  };
  await vm.runInContext(fs.readFileSync(path.join(root,'js/config.js'),'utf8'),dom.getInternalVMContext());
  assert.equal(dom.window.WCM.apiBaseUrl,expected);
  assert.equal(dom.window.WCM.chatUrl,expectedChat);
  await vm.runInContext(fs.readFileSync(path.join(root,'js/pricing.js'),'utf8'),dom.getInternalVMContext());
  const target=dom.window.document.createElement('div');target.className='price-usd';target.hidden=true;dom.window.document.body.append(target);
  dom.window.WCMPrice.attach(target,10000,'GHS 10,000 per month');
  await wait(()=>!target.hidden);
  assert.deepEqual(calls,[expected+'/exchange-rates/ghs-usd']);
  assert.match(target.textContent,/≈ \$1 per month/);
  dom.window.close();
 }
});
test('local frontend sends PrinBot messages to the local chatbot endpoint',async()=>{
 const origin='http://127.0.0.1:8765/prince-b-realty-consult/';
 const state=fixture(),p=await page('properties.html',state,'',origin);
 await wait(()=>p.doc.querySelectorAll('.property-item').length===3);
 p.doc.querySelector('.chat-launcher').click();
 p.doc.querySelector('.chat-composer input').value='Show me houses';
 submit(p,p.doc.querySelector('.chat-form'));
 await wait(()=>p.doc.querySelector('.chat-messages').textContent.includes('PrinBot still connected'));
 assert(state.calls.some(call=>call.url==='http://127.0.0.1:8000/chat'&&call.options.method==='POST'));
 p.dom.window.close();
});
test('unavailable service, property, gallery and FAQ placeholders use centered state styling',async()=>{
 const cases=[
  ['index.html','/services','#home-services-list > .content-unavailable'],
  ['services.html','/services','.all-services-grid > .content-unavailable'],
  ['properties.html','/properties','.property-grid > .content-unavailable'],
  ['gallery.html','/gallery','.gallery-grid > .content-unavailable'],
  ['faq.html','/faqs','[data-faqs] > .faq-unavailable'],
 ];
 for(const [file,route,selector] of cases){
  const state=fixture();state.failRoutes=[route];
  const p=await page(file,state);
  await wait(()=>p.doc.querySelector(selector));
  assert(p.doc.querySelector(selector),`${file} should render the centered unavailable state`);
  p.dom.window.close();
 }
});
test('public featured cards and property details show one dated GHS-based USD estimate per page',async()=>{
 const state=fixture();
 const home=await page('index.html',state);
 await wait(()=>home.doc.querySelector('.property-price .price-usd:not([hidden])'));
 const featured=Array.from(home.doc.querySelectorAll('.property-item'));
 assert.equal(featured.length,3);
 assert(featured.every(card=>card.querySelector('.price-usd:not([hidden])')));
 assert.match(featured[0].querySelector('.property-price').textContent,/GH₵ 850,000.*≈ \$85/);
 assert.match(featured[0].querySelector('.price-rate-date').textContent,/Rate effective: Nov 30, 2026/);
 assert.equal(state.calls.filter(call=>call.url.endsWith('/exchange-rates/ghs-usd')).length,1);
 home.dom.window.close();

 state.properties[1].price='GHS 420,000 per month';
 state.exchangeRate={rate:0.0001,fetchedAt:'2026-11-30T10:00:00Z',stale:true};
 const detail=await page('property-details.html',state,'?id=apartment-1');
 await wait(()=>!detail.doc.querySelector('#detail-price-usd').hidden);
 assert.equal(detail.doc.querySelector('#detail-price').textContent,'GH₵ 420,000 per month');
 assert.match(detail.doc.querySelector('#detail-price-usd').textContent,/≈ \$42 per month/);
 assert.match(detail.doc.querySelector('.price-rate-date').textContent,/Rate fetched: Nov 30, 2026/);
 assert.equal(state.calls.filter(call=>call.url.endsWith('/exchange-rates/ghs-usd')).length,2);
 detail.dom.window.close();

 state.properties[2].price='Price on request';
 const request=await page('property-details.html',state,'?id=land-1');
 await wait(()=>!request.doc.querySelector('#property-details-content').hidden);
 assert.equal(request.doc.querySelector('#detail-price').textContent,'Price on request');
 assert.equal(request.doc.querySelector('#detail-price-usd').hidden,true);
 request.dom.window.close();
});
test('public prices remain GHS-only when the exchange rate is unavailable',async()=>{
 const state=fixture();state.exchangeRate=null;
 const p=await page('index.html',state);
 await wait(()=>p.doc.querySelectorAll('.property-item').length===3);
 await new Promise(resolve=>setTimeout(resolve,0));
 assert.equal(state.calls.filter(call=>call.url.endsWith('/exchange-rates/ghs-usd')).length,1);
 assert.equal(p.doc.querySelector('.property-price').textContent,'GH₵ 850,000');
 assert.equal(p.doc.querySelector('.price-usd').hidden,true);
 p.dom.window.close();
});
test('public property search continues to match the GHS price, not its USD estimate',async()=>{
 const p=await page('properties.html',fixture());
 await wait(()=>p.doc.querySelectorAll('.property-item').length===3);
 await wait(()=>!p.doc.querySelector('.price-usd').hidden);
 const search=p.doc.querySelector('#property-search');
 search.value='US$85';search.dispatchEvent(new p.w.Event('input'));
 assert.equal(Array.from(p.doc.querySelectorAll('.property-item')).filter(card=>card.style.display!=='none').length,0);
 search.value='GH₵ 850,000';search.dispatchEvent(new p.w.Event('input'));
 assert.equal(Array.from(p.doc.querySelectorAll('.property-item')).filter(card=>card.style.display!=='none').length,1);
 p.dom.window.close();
});
test('public properties, filters, details, gallery, FAQ preview and PrinBot keep their contracts',async()=>{
 const state=fixture(),p=await page('properties.html',state);await wait(()=>p.doc.querySelectorAll('.property-item').length===3);
 const search=p.doc.querySelector('#property-search');search.value='East Legon';search.dispatchEvent(new p.w.Event('input'));assert.equal(Array.from(p.doc.querySelectorAll('.property-item')).filter(card=>card.style.display!=='none').length,1);
 assert(Array.from(p.doc.querySelectorAll('.sale-tag')).some(tag=>tag.textContent==='FOR RENT'));
 assert(p.doc.querySelector('.property-info a').href.startsWith(prefix+'property-details.html?id='));
 p.doc.querySelector('.chat-launcher').click();assert.equal(p.doc.querySelector('.chat-starter'),null);p.doc.querySelector('.chat-composer input').value='Show me houses for sale';submit(p,p.doc.querySelector('.chat-form'));await wait(()=>p.doc.querySelector('.chat-messages').textContent.includes('PrinBot still connected'));p.dom.window.close();
 const detail=await page('property-details.html',state,'?id=house-1');await wait(()=>!detail.doc.querySelector('#property-details-content').hidden);assert.equal(detail.doc.querySelector('#detail-price').textContent,'GH₵ 850,000');assert.equal(detail.doc.querySelector('.property-status').textContent,'FOR SALE');assert.equal(detail.doc.querySelectorAll('#property-video-list video').length,1);assert.equal(detail.doc.querySelector('#property-video-list video').controls,true);detail.dom.window.close();
 const rentalDetail=await page('property-details.html',state,'?id=apartment-1');await wait(()=>!rentalDetail.doc.querySelector('#property-details-content').hidden);assert.equal(rentalDetail.doc.querySelector('.property-status').textContent,'FOR RENT');rentalDetail.dom.window.close();
 const gallery=await page('gallery.html',state);await wait(()=>gallery.doc.querySelectorAll('.gallery-card').length===6);assert.equal(gallery.doc.querySelector('.gallery-card img').src,require('../content/cloudinary-images.json')[prefix+'images/a11.jpeg']);gallery.dom.window.close();
 const services=await page('services.html',state);await wait(()=>services.doc.querySelectorAll('.full-service-card').length===2);assert.equal(services.doc.querySelector('.full-service-card h3').textContent,'Property Valuation');assert(state.calls.some(call=>call.url===api+'/services'));services.dom.window.close();
 const home=await page('index.html',state);assert.equal(home.doc.querySelectorAll('[data-faqs=featured] .faq-item').length,5);await wait(()=>home.doc.querySelectorAll('#home-services-list .service-card').length===2);assert.equal(home.doc.querySelector('#home-services-list .service-card h3').textContent,'Property Valuation');assert(state.calls.some(call=>call.url===api+'/services'));home.dom.window.close();
 const faq=await page('faq.html',state,'#faq-24');assert(faq.doc.getElementById('faq-24').open);faq.dom.window.close();
 assert(state.calls.filter(c=>!c.url.includes('/chat')).every(c=>c.options.credentials==='omit'));
});
test('static query routes, editor links and safe redirects survive refresh under the project subpath',async()=>{
 const state=fixture();state.user={id:'staff-1',email:'staff@example.test',role:'super_admin'};
 const p=await page('admin/index.html',state);
 for(const module of ['properties','services','gallery','faqs','users','logs']){
  const url=p.w.WCMAdmin.href('/admin/'+module+'?edit=a');assert.equal(url,prefix+'admin/index.html?view='+module+'&edit=a');
  assert.equal(p.w.WCMAdmin.logicalRoute(url),'/admin/'+module+'?edit=a');
 }
 assert.equal(p.w.WCMAdmin.href('https://untrusted.example/'),prefix+'admin/index.html');
 assert.equal(p.w.WCMAdmin.href('/admin/login?expired=1'),prefix+'admin/login.html?expired=1');
 p.doc.querySelector('nav a[href="./index.html?view=properties"]').click();await wait(()=>p.doc.querySelectorAll('.property-table tbody tr').length===3);assert.equal(p.w.location.search,'?view=properties');
 const refreshed=await page('admin/index.html',state,'?view=properties');assert.equal(refreshed.doc.querySelectorAll('.property-table tbody tr').length,3);refreshed.dom.window.close();p.dom.window.close();
});
test('sign-in verifies cookie continuity; authenticated refresh and sign-out use credentialed API requests',async()=>{
 const state=fixture(),login=await page('admin/login.html',state);const form=login.doc.querySelector('#sign-in-form');
 form.elements.email.value='staff@example.test';form.elements.password.value='incorrect';submit(login,form);await wait(()=>login.doc.querySelector('#feedback').textContent.includes('incorrect'));
 form.elements.password.value='test-only-password';submit(login,form);await wait(()=>login.redirects.length>0);assert.equal(login.redirects[0].url,prefix+'admin/index.html');login.dom.window.close();
 const p=await page('admin/index.html',state);assert.equal(p.doc.querySelectorAll('.stat-card').length,3);
 p.doc.querySelector('#sign-out').click();await wait(()=>p.redirects.length>0);assert.equal(p.redirects[0].url,prefix+'admin/login.html');assert.equal(state.user,null);p.dom.window.close();
 assert(state.calls.some(c=>c.url===api+'/auth/sign-in'&&c.options.headers['X-CSRF-Token']==='anonymous-csrf'));
});
test('blocked third-party cookies and expired sessions give clear failures instead of false sign-ins',async()=>{
 const state=fixture();state.blocked=true;const login=await page('admin/login.html',state);assert(login.doc.querySelector('#feedback').textContent.includes('blocking the sign-in session cookie'));assert.equal(login.redirects.length,0);login.dom.window.close();
 const anonymous=await page('admin/index.html',fixture(),'?view=gallery');assert(anonymous.redirects[0].url.startsWith(prefix+'admin/login.html?next='));anonymous.dom.window.close();
});
test('property/service/gallery edits and publication flow work through static routes and refresh public content',async()=>{
 for(const kind of ['properties','services','gallery']){
  const state=fixture();state.user={id:'staff-1',email:'staff@example.test',role:'super_admin'};
  const p=await page('admin/index.html',state,'?view='+kind);p.doc.querySelector('.page-heading a').click();await wait(()=>!p.doc.querySelector('#editor').hidden);
  const form=p.doc.querySelector('#content-form'),values=kind==='properties'?{title:'Integration property',slug:'integration-property',location:'Tema',display_location:'Tema, Ghana',listing_type:'rent',status:'active',description:'A confirmed description',images:prefix+'images/hse2.avif'}:kind==='services'?{title:'Integration service',icon:'✦',description:'A service description with <img src=x onerror=alert(1)>.'}:{title:'Integration gallery',image_url:prefix+'images/a11.jpeg',alt:'Accessible description'};
  if(kind==='properties'){
   const videoInput=p.doc.querySelector('#upload-videos');assert.equal(videoInput.accept,'video/mp4,video/webm');
   Object.defineProperty(videoInput,'files',{configurable:true,value:[new p.w.File(['sample video'],'tour.mp4',{type:'video/mp4'})]});
   videoInput.dispatchEvent(new p.w.Event('change',{bubbles:true}));
   await wait(()=>form.elements.videos.value.includes('/media/00000000-0000-4000-8000-000000000001'));
  }
  for(const [key,value]of Object.entries(values))form.elements.namedItem(key).value=value;
  submit(p,form);await wait(()=>p.doc.querySelector('#editor').hidden&&p.doc.querySelector('#view').getAttribute('aria-busy')==='false');
  const created=state[kind].find(item=>item.title===values.title);assert.equal(created.publication_status,'draft');
  if(kind==='properties'){assert.deepEqual(created.videos,[api+'/media/00000000-0000-4000-8000-000000000001']);assert.equal(created.listing_type,'rent');}
  p.doc.querySelector('[data-item-id="'+created.id+'"] a').click();await wait(()=>!p.doc.querySelector('#editor').hidden);submit(p,form,p.doc.querySelector('#publish-item'));
  await wait(()=>p.doc.querySelector('#editor').hidden&&p.doc.querySelector('#view').getAttribute('aria-busy')==='false');assert.equal(created.publication_status,'published');
  const publicPage=await page(kind==='properties'?'properties.html':kind==='services'?'services.html':'gallery.html',state);await wait(()=>publicPage.doc.body.textContent.includes(values.title));
  if(kind==='services'){const card=Array.from(publicPage.doc.querySelectorAll('.full-service-card')).find(node=>node.querySelector('h3').textContent===values.title);assert.equal(card.querySelector('p').textContent,values.description);assert.equal(card.querySelector('img'),null);}
  publicPage.dom.window.close();
  p.doc.querySelector('[data-item-id="'+created.id+'"] a').click();await wait(()=>!p.doc.querySelector('#editor').hidden);form.elements.title.value='Edited '+values.title;submit(p,form);
  await wait(()=>p.doc.querySelector('#editor').hidden&&p.doc.querySelector('#view').getAttribute('aria-busy')==='false');assert(created.title.startsWith('Edited '));
  p.doc.querySelector('[data-item-id="'+created.id+'"] a').click();await wait(()=>!p.doc.querySelector('#editor').hidden);p.doc.querySelector('#unpublish-item').click();await wait(()=>p.doc.querySelector('#editor').hidden&&p.doc.querySelector('#view').getAttribute('aria-busy')==='false');assert.equal(created.publication_status,'draft');
  if(kind==='services'){const publicPage=await page('services.html',state);await wait(()=>publicPage.doc.querySelector('#services-list').getAttribute('aria-busy')==='false');assert(!publicPage.doc.body.textContent.includes('Edited '+values.title));publicPage.dom.window.close();}
  p.dom.window.close();
 }
});


test('admin image previews retain API upload URLs after save, refresh and reopen locally and on Pages',async()=>{
 for(const origin of ['http://127.0.0.1:5500/prince-b-realty-consult/',prefix]){
  const state=fixture();state.user={id:'staff-1',email:'staff@example.test',role:'super_admin'};
  const p=await page('admin/index.html',state,'?view=properties&new=1',origin);
  await wait(()=>!p.doc.querySelector('#editor').hidden);
  const form=p.doc.querySelector('#content-form'),input=p.doc.querySelector('#upload-images');
  Object.defineProperty(input,'files',{configurable:true,value:[new p.w.File(['sample image'],'property.png',{type:'image/png'})]});
  input.dispatchEvent(new p.w.Event('change',{bubbles:true}));
  await wait(()=>!p.w.WCMAdmin.busy&&form.elements.images.value.includes('/media/'));
  const expected=p.w.WCM.apiBaseUrl+'/media/00000000-0000-4000-8000-000000000002';
  const preview=p.doc.querySelector('#image-preview');
  assert.equal(form.elements.images.value,expected);
  assert.equal(preview.getAttribute('src'),expected);assert.equal(preview.hidden,false);
  assert.equal(p.w.WCMAdmin.media('/api/v1/media/00000000-0000-4000-8000-000000000002'),expected);
  assert.equal(p.w.WCMAdmin.media('javascript:alert(1)'),'');
  assert.equal(p.w.WCMAdmin.media('http://untrusted.example/api/v1/media/00000000-0000-4000-8000-000000000002'),'');
  for(const [key,value]of Object.entries({title:'Upload preview',slug:'upload-preview',location:'Tema',display_location:'Tema, Ghana',property_type:'house',listing_type:'sale',status:'active',price:'Price on request',sort_order:'0',description:'Preview regression property'}))form.elements.namedItem(key).value=value;
  submit(p,form);await wait(()=>p.doc.querySelector('#editor').hidden&&p.doc.querySelector('#view').getAttribute('aria-busy')==='false');
  const saved=state.properties.find(item=>item.slug==='upload-preview');assert.deepEqual(saved.images,[expected]);
  const refreshed=await page('admin/index.html',state,'?view=properties',origin);
  await wait(()=>refreshed.doc.querySelector('[data-item-id="'+saved.id+'"] a'));
  assert.equal(refreshed.doc.querySelector('[data-item-id="'+saved.id+'"] img').getAttribute('src'),expected);
  refreshed.doc.querySelector('[data-item-id="'+saved.id+'"] a').click();
  await wait(()=>!refreshed.doc.querySelector('#editor').hidden);
  assert.equal(refreshed.doc.querySelector('#image-preview').getAttribute('src'),expected);
  assert.equal(refreshed.doc.querySelector('#image-preview').hidden,false);
  p.dom.window.close();refreshed.dom.window.close();
 }
});
