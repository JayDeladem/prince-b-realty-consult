/* Shared catalogue rendering. All catalogue and chat content uses textContent. */
function element(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text != null) el.textContent = text;
    return el;
}
function listingLink(record) {
    if (typeof record.url !== 'string' || !record.url.trim()) return null;
    const url = new URL(record.url, location.href);
    if (url.protocol !== 'https:' || url.origin !== 'https://jaydeladem.github.io') return null;
    if (url.pathname === '/prince-b-realty-consult/property-details.html' && window.WCMPropertyRoutes?.[url.searchParams.get('id')]) {
        return WCM.propertyUrl({ slug: url.searchParams.get('id') });
    }
    return url.href;
}
catalogueReady.then(records => {
    document.querySelectorAll('.property-grid').forEach(grid => {
        grid.replaceChildren();
        const visible = records.filter(p => p.status === 'active' && (grid.dataset.featured !== 'true' || p.featured));
        if (!visible.length) {
            const message = element('p', 'content-unavailable', 'No properties are currently published in this selection.');
            message.setAttribute('role', 'status');
            grid.append(message);
        }
        visible.forEach(p => {
            const card = element('article', 'property-card property-item');
            card.dataset.category = p.property_type;
            card.dataset.propertyId = p.id;
            const imageBox = element('div', 'property-image');
            const link = element('a');
            link.href = WCM.propertyUrl(p);
            const image = element('img'); image.src = p.images[0]; image.alt = p.image_alts?.[0] || p.title;
            link.append(image); imageBox.append(link, element('span', 'sale-tag', p.listing_type === 'rent' ? 'FOR RENT' : 'FOR SALE'));
            const info = element('div', 'property-info');
            const price = element('div', 'property-price', WCMPrice.displayGhsLabel(p.price));
            const usdPrice = element('div', 'price-usd');
            usdPrice.hidden = true;
            WCMPrice.attach(usdPrice, p.price_ghs, p.price);
            price.append(usdPrice);
            info.append(element('h3', '', p.title), element('p', 'property-location', p.display_location), price);
            const meta = element('div', 'property-meta');
            [p.bedrooms == null ? null : `${p.bedrooms} Beds`, p.area_sqft ? `${p.area_sqft} sqft` : p.plot_dimensions].filter(Boolean).forEach(text => meta.append(element('span', '', text)));
            const details = element('a', 'btn btn-outline', 'View Details'); details.href = link.href;
            info.append(meta, details); card.append(imageBox, info);
            card.dataset.searchText = card.textContent.toLowerCase();
            grid.append(card);
        });
    });
    propertyCards = document.querySelectorAll('.property-item');
    filterProperties();
}).catch(() => {
    document.querySelectorAll('.property-grid').forEach(grid => {
        const message = element('p', 'content-unavailable', 'Properties are temporarily unavailable. Please try again or contact us.');
        message.setAttribute('role', 'status');
        grid.replaceChildren(message);
    });
});

// PrinBot keeps conversation state in memory and uses the existing FastAPI contract.
function botAvatar() {
    const avatar = element('img', 'chat-avatar');
    avatar.src = 'https://res.cloudinary.com/r2mehwb9/image/upload/v1797171717/prince-b/frontend/prinbot.svg.svg'; avatar.alt = ''; avatar.setAttribute('aria-hidden', 'true');
    return avatar;
}
function iconButton(className, label, symbol) {
    const button = element('button', className); button.type = 'button';
    button.setAttribute('aria-label', label);
    const icon = element('span', '', symbol); icon.setAttribute('aria-hidden', 'true'); button.append(icon);
    return button;
}
const launcher = element('button', 'chat-launcher'); launcher.type = 'button';
launcher.append(botAvatar());
launcher.setAttribute('aria-label', 'Chat with PrinBot');
launcher.setAttribute('aria-expanded', 'false'); launcher.setAttribute('aria-controls', 'property-chat');
const panel = element('section', 'property-chat'); panel.id = 'property-chat'; panel.hidden = true;
panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-labelledby', 'prinbot-title');
const header = element('div', 'chat-header');
const portraits = element('div', 'chat-portraits'); portraits.setAttribute('aria-hidden', 'true');
['prinbot-customer.png', 'prinbot-customer-2.png', 'prinbot-customer-3.png'].forEach(filename => {
    const portrait = element('img', 'chat-portrait'); portrait.src = {"prinbot-customer-2.png":"https://res.cloudinary.com/r2mehwb9/image/upload/v1797171656/prince-b/frontend/prinbot-customer-2.png.png","prinbot-customer-3.png":"https://res.cloudinary.com/r2mehwb9/image/upload/v1797171666/prince-b/frontend/prinbot-customer-3.png.png","prinbot-customer.png":"https://res.cloudinary.com/r2mehwb9/image/upload/v1797171703/prince-b/frontend/prinbot-customer.png.png"}[filename];
    portrait.alt = ''; portrait.decoding = 'async'; portraits.append(portrait);
});
const heading = element('div', 'chat-heading');
heading.append(element('p', 'chat-eyebrow', 'PRINCE B REALTY CONSULT'));
const title = element('h2', '', 'Chat with PrinBot'); title.id = 'prinbot-title';
heading.append(title, element('p', 'chat-subtitle', "Prince 'B' assistant"));
const close = iconButton('chat-close', 'Close PrinBot chat', '×');
const headerControls = element('div', 'chat-header-controls');
const slideshowToggle = iconButton('chat-slideshow-toggle', 'Pause header slideshow', '\u2161');
slideshowToggle.setAttribute('aria-pressed', 'false');
slideshowToggle.addEventListener('click', () => {
    const paused = header.classList.toggle('chat-slideshow-paused');
    slideshowToggle.setAttribute('aria-pressed', String(paused));
    slideshowToggle.setAttribute('aria-label', paused ? 'Resume header slideshow' : 'Pause header slideshow');
    slideshowToggle.firstChild.textContent = paused ? '\u25b6' : '\u2161';
});
headerControls.append(slideshowToggle, close);
header.append(portraits, heading, headerControls);
const messages = element('div', 'chat-messages'); messages.setAttribute('role', 'log'); messages.setAttribute('aria-label', 'Conversation with PrinBot'); messages.setAttribute('aria-live', 'polite'); messages.setAttribute('aria-relevant', 'additions text');
const form = element('form', 'chat-form');
const composer = element('div', 'chat-composer');
const input = element('input'); input.placeholder = 'Ask about a property…'; input.maxLength = 1200; input.required = true; input.setAttribute('aria-label','Your property question'); input.autocomplete = 'off';
const send = iconButton('chat-send', 'Send message', '➤'); send.type = 'submit';
// Keep the software keyboard open on touch submission; keyboard activation is unchanged.
send.addEventListener('pointerdown', event => {
    if (window.innerWidth <= 600 && document.activeElement === input) event.preventDefault();
});
composer.append(input, send); form.append(composer, element('p', 'chat-note', 'Here to help you find your place.'));
panel.append(header, messages, form);
const welcome = element('div', 'chat-launcher-welcome'); welcome.hidden = true;
const welcomeOpen = element('button', 'chat-welcome-open', 'Hi, I\u2019m PrinBot. Looking for a property? Let\u2019s chat.'); welcomeOpen.type = 'button';
const welcomeClose = iconButton('chat-welcome-close', 'Dismiss welcome message', '\u00d7');
welcome.append(welcomeOpen, welcomeClose); document.body.append(launcher, welcome, panel);
// Show the launcher greeting once per browser, across site pages and return visits.
try {
    if (!localStorage.getItem('princeb-prinbot-welcomed')) {
        welcome.hidden = false;
        localStorage.setItem('princeb-prinbot-welcomed', '1');
    }
} catch (_) { welcome.hidden = false; }
welcomeOpen.addEventListener('click', () => toggleChat(true));
welcomeClose.addEventListener('click', () => { welcome.hidden = true; launcher.focus({preventScroll:true}); });
// Remember the reader's intent before a keyboard resize changes the scroll range.
let followLatest = true, historyTop = 0;
let restingViewportHeight = window.visualViewport?.height || window.innerHeight;
let restingViewportWidth = window.visualViewport?.width || window.innerWidth;
let viewportFrame = 0;
function keepLatestVisible() {
    followLatest = true;
    messages.scrollTop = messages.scrollHeight;
    historyTop = messages.scrollTop;
}
messages.addEventListener('scroll', () => {
    historyTop = messages.scrollTop;
    followLatest = messages.scrollHeight - messages.clientHeight - historyTop <= 24;
}, {passive:true});
function syncViewport() {
    const viewport = window.visualViewport;
    const height = viewport?.height || window.innerHeight;
    const width = viewport?.width || window.innerWidth;
    const top = viewport?.offsetTop || 0;
    const mobile = window.innerWidth <= 600;
    if (Math.abs(width - restingViewportWidth) > 80) {
        restingViewportHeight = height; restingViewportWidth = width;
    }
    const keyboardOpen = mobile && (viewport?.scale || 1) < 1.05 &&
        Math.max(restingViewportHeight, window.innerHeight) - height > 120;
    if (!keyboardOpen) restingViewportHeight = height;
    panel.classList.toggle('chat-keyboard-open', keyboardOpen);
    // Use almost all visible height above the keyboard; retain page space otherwise.
    const gap = keyboardOpen ? 8 : 12;
    const panelHeight = keyboardOpen ? Math.max(0, height - gap * 2) : Math.min(620, height * .84, height - gap * 2);
    panel.style.setProperty('--chat-mobile-height', `${panelHeight}px`);
    panel.style.setProperty('--chat-mobile-top', `${top + height - panelHeight - gap}px`);
    if (!mobile || panel.hidden) return;
    const stickToBottom = followLatest, savedTop = historyTop;
    const restoreHistory = () => {
        messages.scrollTop = stickToBottom ? messages.scrollHeight : savedTop;
        historyTop = messages.scrollTop;
        followLatest = stickToBottom;
    };
    restoreHistory();
    cancelAnimationFrame(viewportFrame);
    viewportFrame = requestAnimationFrame(restoreHistory);
}
window.visualViewport?.addEventListener('resize', syncViewport);
window.visualViewport?.addEventListener('scroll', syncViewport);
window.addEventListener('resize', syncViewport);
input.addEventListener('focus', syncViewport);
input.addEventListener('blur', syncViewport);
function toggleChat(open) {
    if (open) welcome.hidden = true;
    panel.hidden = !open; launcher.setAttribute('aria-expanded', String(open));
    syncViewport(); (open ? input : launcher).focus({preventScroll:true});
}
launcher.addEventListener('click', () => toggleChat(panel.hidden)); close.addEventListener('click', () => toggleChat(false));
panel.addEventListener('keydown', e => {
    if(e.key === 'Escape') { e.preventDefault(); toggleChat(false); }
    if(e.key === 'Tab') {
        const controls = Array.from(panel.querySelectorAll('button:not(:disabled), input:not(:disabled), a[href]')).filter(el => !el.closest('[hidden]'));
        const first = controls[0], last = controls[controls.length-1];
        if(e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if(!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
});
function addBotMessage(text) {
    const row = element('div', 'chat-bot-row');
    const bubble = element('div', 'chat-reply', text);
    row.append(botAvatar(), bubble); messages.append(row);
    return bubble;
}
addBotMessage('Hi, I’m PrinBot, your Prince B Realty property assistant. Tell me what you’re looking for, and I’ll help you explore your options.');
let previousQuery = null, previousIds = [], busy = false;
async function sendMessage(message, retryBubble = null) {
    message = message.trim(); if(!message || busy) return;
    busy = true; send.disabled = true; form.setAttribute('aria-busy','true');
    // Keep the input available so closing and reopening while loading can always focus it.
    if(!retryBubble) { messages.append(element('p', 'chat-question', message)); input.value = ''; }
    const pending = retryBubble || addBotMessage(''); pending.replaceChildren(); pending.classList.add('chat-loading');
    const typing = element('span', 'chat-typing');
    typing.setAttribute('role', 'status');
    typing.setAttribute('aria-label', 'PrinBot is typing');
    for (let i = 0; i < 3; i++) {
        const dot = element('span', '', '.');
        dot.setAttribute('aria-hidden', 'true');
        typing.append(dot);
    }
    pending.append(typing);
    keepLatestVisible();
    try {
        const response = await fetch(WCM.chatUrl, {
            method:'POST', headers:{'Content-Type':'application/json'}, signal:AbortSignal.timeout(60000),
            body:JSON.stringify({message, previous_query:previousQuery, previous_listing_ids:previousIds})
        });
        if(!response.ok) throw new Error('Service unavailable');
        const data = await response.json();
        if(typeof data.reply !== 'string' || !Array.isArray(data.listings)) throw new Error('Invalid response');
        const stickToReply = followLatest;
        pending.textContent = data.reply;
        if(data.demo === true && data.listings.length > 0) pending.append(element('p','chat-demo','Demo catalogue — please confirm details with our team.'));
        data.listings.forEach(p => {
            let href; try { href = listingLink(p); } catch (_) { return; }
            if(!href) return;
            const card = element('a','chat-listing'); card.href = href;
            card.append(element('span','chat-listing-label','EXPLORE PROPERTY'), element('strong','',p.title), element('span','',`${p.location} · ${p.price_ghs == null ? 'Price unknown' : 'GH₵ '+Number(p.price_ghs).toLocaleString()} · ${p.status === 'active' ? 'For sale' : 'Availability unknown'}`));
            pending.append(card);
        });
        if(data.moderation !== 'threat') {
            if(typeof data.search_query === 'string') previousQuery = data.search_query;
            else if(data.intent === 'search_property') previousQuery = /^(and|what about|how about|only)\b/i.test(message) && previousQuery ? previousQuery+'; '+message : message;
            if(data.listings.length) previousIds = data.listings.map(p=>p.id).slice(0,3);
        }
        if (stickToReply) keepLatestVisible();
    } catch (_) {
        pending.textContent = 'PrinBot couldn’t connect just now. Please try again, or contact our team.';
        const retry = element('button','chat-retry','Try again'); retry.type = 'button';
        retry.addEventListener('click', () => sendMessage(message, pending)); pending.append(retry);
    } finally {
        pending.classList.remove('chat-loading'); busy = false; send.disabled = false; form.setAttribute('aria-busy','false');
        if(!panel.hidden && (document.activeElement === send || document.activeElement === document.body)) input.focus({preventScroll:true});
        if (followLatest) keepLatestVisible();
    }
}
form.addEventListener('submit', event => { event.preventDefault(); sendMessage(input.value); });
syncViewport();
