/* Client de l'API Express (JWT conservé dans le localStorage) */
const API = {
  token: () => localStorage.getItem('mw_token'),
  user() { try { return JSON.parse(localStorage.getItem('mw_user')); } catch { return null; } },
  setSession(token, user) { localStorage.setItem('mw_token', token); localStorage.setItem('mw_user', JSON.stringify(user)); },
  home: () => (API.user() && API.user().role === 'admin' ? 'dashboard.html' : 'shop.html'),
  clear() { localStorage.removeItem('mw_token'); localStorage.removeItem('mw_user'); },
  async req(method, url, body) {
    const t = API.token();
    let r;
    try {
      r = await fetch('/api' + url, {
        method,
        headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: 'Bearer ' + t } : {}) },
        body: body ? JSON.stringify(body) : undefined
      });
    } catch { throw new Error('Serveur injoignable. Vérifiez que le back-end est démarré.'); }
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      if (r.status === 401 && t) { API.clear(); location.href = 'auth.html'; }
      throw new Error(data.error || 'Erreur serveur.');
    }
    return data;
  },
  get: u => API.req('GET', u),
  post: (u, b) => API.req('POST', u, b),
  put: (u, b) => API.req('PUT', u, b),
  patch: (u, b) => API.req('PATCH', u, b),
  del: u => API.req('DELETE', u)
};
