window.WCMAdmin = window.WCMAdmin || {};
Object.assign(WCMAdmin, {
  redirect(path, replace = false) { location[replace ? 'replace' : 'assign'](WCMAdmin.href(path)); },
  el(tag, text, className) {
    const node = document.createElement(tag); if (text != null) node.textContent = text; if (className) node.className = className; return node;
  },
  notify(text, error = false, href = null) {
    const box = document.querySelector('#feedback'); box.replaceChildren(document.createTextNode(text)); box.hidden = !text; box.classList.toggle('error', error);
    if (href) { const link = WCMAdmin.el('a', 'View on website'); link.href = href; link.target = '_blank'; link.rel = 'noopener'; box.append(' ', link); }
  },
  badge(status) { return WCMAdmin.el('span', status === 'published' ? 'Published' : 'Draft', 'badge ' + (status === 'published' ? 'published' : 'draft')); },
  date(value) { const date = new Date(value); return Number.isNaN(date.getTime()) ? 'Not yet saved' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date); },
  media(value) {
    if (typeof value !== 'string' || !value.trim()) return '';
    try {
      const api = new URL(WCMAdmin.apiBaseUrl);
      // Root-relative upload paths belong to the API, not the static dashboard.
      const url = new URL(value, api.origin);
      const upload = /^\/api\/v1\/media\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(url.pathname) && !url.search && !url.hash;
      if (!/^[a-z][a-z0-9+.-]*:/i.test(value.trim()) && !(value.trim().startsWith('/api/v1/media/') && upload && url.origin === api.origin)) return '';
      const local = ['127.0.0.1', 'localhost'].includes(location.hostname);
      const localApi = api.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(api.hostname);
      return !url.username && !url.password && (url.protocol === 'https:' || (local && localApi && upload && url.origin === api.origin)) ? url.href : '';
    } catch (_) { return ''; }
  },
  async action(button, task) {
    if (button.disabled) return; button.disabled = true;
    try { await task(); } catch (error) { WCMAdmin.notify(error.message, true); } finally { button.disabled = false; }
  },
});
