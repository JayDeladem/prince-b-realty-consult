const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
for(const width of [390,1440]) test(`contact pending, success and retry at ${width}px`,async()=>{
 const dom=new JSDOM(fs.readFileSync('contact.html','utf8'),{url:'https://jaydeladem.github.io/prince-b-realty-consult/contact.html',runScripts:'outside-only'});
 const w=dom.window;w.innerWidth=width;w.AbortSignal=AbortSignal;w.WCM={apiBaseUrl:'https://prince-b-wcm-backend.onrender.com/api/v1'};
 let resolve;let calls=0;w.fetch=(url,options)=>{calls++;assert.equal(url,w.WCM.apiBaseUrl+'/contact');assert.equal(options.method,'POST');assert.equal(options.headers['Content-Type'],'application/json');assert.deepEqual(JSON.parse(options.body),{name:'Visitor',phone:'0540179637',email:'visitor@example.com',message:'Hello team'});assert.equal(options.credentials,'omit');return new Promise(r=>resolve=r);};
 w.eval(fs.readFileSync('js/script.js','utf8'));
 const form=w.document.querySelector('#contact-form'),button=form.querySelector('button'),status=w.document.querySelector('#contact-status');
 const fill=()=>Object.entries({name:'Visitor',phone:'0540179637',email:'visitor@example.com',message:'Hello team'}).forEach(([k,v])=>form.elements[k].value=v);
 const submit=()=>{const event=new w.Event('submit',{bubbles:true,cancelable:true});form.dispatchEvent(event);assert(event.defaultPrevented);assert.equal(w.location.href,'https://jaydeladem.github.io/prince-b-realty-consult/contact.html');};
 const tick=()=>new Promise(r=>setImmediate(r));
 fill();submit();assert(button.disabled);assert.equal(button.textContent,'Sending\u2026');submit();assert.equal(calls,1);
 resolve({ok:true,json:async()=>({success:true})});await tick();assert.equal(form.elements.name.value,'');assert.equal(status.textContent,'Your message has been sent successfully.');assert(!button.disabled);
 fill();submit();resolve({ok:false});await tick();assert.equal(form.elements.message.value,'Hello team');assert.match(status.textContent,/Please try again/);assert(!button.disabled);
 form.elements.email.value='invalid';submit();assert.equal(calls,2);
 dom.window.close();
});
