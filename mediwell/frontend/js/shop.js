const me = API.user();
if (!API.token() || !me) { location.replace('auth.html'); throw new Error('Non connecté'); }
if (me.role === 'admin') { location.replace('dashboard.html'); throw new Error('Utilisez le tableau de bord'); }

const $ = s => document.querySelector(s);
const today = new Date().toISOString().slice(0, 10);
const money = n => n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/[\u202f\u00a0]/g, ' ') + ' TND';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const STYLE = { Antidouleurs: ['💊', '#d7f0a8'], Antibiotiques: ['🧪', '#9ad9cf'], Vitamines: ['🍊', '#f6d28b'], Sirops: ['🍯', '#f5b8bc'], Cardiologie: ['❤️', '#f5b8bc'], 'Matériel': ['🩺', '#b8bcf0'] };
const styleOf = c => STYLE[c] || ['💊', '#a8cdf0'];

const CART_KEY = 'mw_cart_' + me.id;
let cart = (() => { try { return JSON.parse(localStorage.getItem(CART_KEY)) || {}; } catch { return {}; } })();
let products = [], view = 'shop', cat = 'Tous', query = '';

$('#uname').textContent = me.name; $('#uemail').textContent = me.email; $('#avatar').textContent = me.name[0].toUpperCase();
$('#logout').onclick = () => { API.clear(); location.href = 'index.html'; };
document.querySelectorAll('.nav[data-view]').forEach(b => b.onclick = () => go(b.dataset.view));
$('#search').addEventListener('input', e => { query = e.target.value.toLowerCase(); if (view !== 'shop') go('shop'); else draw(); });

function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2600); }
const find = id => products.find(p => p.id === id);

/* Boutique */
function card(p) {
  const [emoji, bg] = styleOf(p.category), out = p.stock <= 0, n = cart[p.id] || 0;
  return `<div class="pcard"><div class="pimg" style="background:${bg}">${emoji}</div><small>${esc(p.category)}</small><b>${esc(p.name)}</b>
   <span class="price">${money(p.price)}</span><small>${out ? 'Rupture de stock' : p.stock <= 10 ? 'Plus que ' + p.stock + ' en stock' : 'En stock'}</small>
   <button class="btn btn-dark" data-add="${p.id}" ${out || n >= p.stock ? 'disabled' : ''}>${n ? 'Ajouter encore (' + n + ' au panier)' : 'Ajouter au panier'}</button></div>`;
}
function shopHtml() {
  const avail = products.filter(p => p.expiry >= today);
  const cats = ['Tous', ...new Set(avail.map(p => p.category))];
  const list = avail.filter(p => (cat === 'Tous' || p.category === cat) && (p.name + p.category).toLowerCase().includes(query));
  return `<h1 class="hello">Boutique</h1><div class="chips">${cats.map(c => `<button class="chip ${c === cat ? 'active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</div>
   ${list.length ? `<div class="pgrid">${list.map(card).join('')}</div>` : '<div class="empty">Aucun produit trouvé.</div>'}`;
}
function draw() { if (view === 'shop') $('#view').innerHTML = shopHtml(); }

/* Mes commandes */
async function ordersHtml() {
  const orders = await API.get('/orders/mine');
  const label = { pending: 'En attente', delivered: 'Livrée', cancelled: 'Annulée' }, cls = { pending: 'low', delivered: 'ok', cancelled: 'exp' };
  return `<h1 class="hello">Mes commandes</h1>` + (orders.length ? orders.map(o => `<div class="panel ocard">
   <div class="meta"><b>Commande n°${o.id} · ${o.created_at.slice(0, 16)}</b><span class="tag ${cls[o.status]}">${label[o.status]}</span></div>
   <ul>${o.items.map(i => `<li><span>${esc(i.name)} × ${i.quantity}</span><span>${money(i.price * i.quantity)}</span></li>`).join('')}</ul>
   <b>Total : ${money(o.total)}</b></div>`).join('') : '<div class="panel empty">Vous n\'avez pas encore passé de commande.</div>');
}

/* Navigation */
async function go(v) {
  view = v;
  document.querySelectorAll('.nav[data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === v));
  try {
    if (v === 'shop') { await loadProducts(); draw(); }
    else $('#view').innerHTML = await ordersHtml();
  } catch (e) { toast(e.message); }
}
async function loadProducts() {
  products = await API.get('/products');
  let changed = false;
  for (const id of Object.keys(cart)) { const p = find(+id); if (!p || p.expiry < today || p.stock <= 0) { delete cart[id]; changed = true; } else if (cart[id] > p.stock) { cart[id] = p.stock; changed = true; } }
  if (changed) localStorage.setItem(CART_KEY, JSON.stringify(cart));
  refreshCart();
}

/* Panier */
function saveCart() { localStorage.setItem(CART_KEY, JSON.stringify(cart)); refreshCart(); draw(); }
function add(id) { const p = find(id); if (!p) return; const q = (cart[id] || 0) + 1; if (q > p.stock) return toast('Stock maximum atteint.'); cart[id] = q; saveCart(); toast('Ajouté au panier.'); }
function setQty(id, q) { const p = find(id); if (!p || q <= 0) delete cart[id]; else cart[id] = Math.min(q, p.stock); saveCart(); }
function refreshCart() {
  const entries = Object.entries(cart).map(([id, q]) => [find(+id), q]).filter(([p]) => p);
  $('#cartCount').textContent = entries.reduce((s, [, q]) => s + q, 0);
  $('#cartList').innerHTML = entries.length ? entries.map(([p, q]) => `<div class="line">
    <div><b>${esc(p.name)}</b><br><small style="color:var(--mute)">${money(p.price)} l'unité</small></div><b>${money(p.price * q)}</b>
    <div class="step"><button data-dec="${p.id}" aria-label="Retirer un">−</button>${q}<button data-inc="${p.id}" aria-label="Ajouter un">+</button></div>
    <button class="btn btn-red btn-sm" data-rm="${p.id}">Retirer</button></div>`).join('') : '<div class="empty">Votre panier est vide.</div>';
  const total = entries.reduce((s, [p, q]) => s + p.price * q, 0);
  $('#cartFoot').innerHTML = `<div class="total"><span>Total</span><span>${money(total)}</span></div>
   <button class="btn btn-dark" style="width:100%" id="checkout" ${entries.length ? '' : 'disabled'}>Passer la commande</button><p class="note">Paiement à la livraison.</p>`;
}
const openCart = o => { $('#drawer').classList.toggle('open', o); $('#scrim').classList.toggle('open', o); };
$('#cartBtn').onclick = () => openCart(true);
$('#closeCart').onclick = $('#scrim').onclick = () => openCart(false);
document.addEventListener('keydown', e => { if (e.key === 'Escape') openCart(false); });

async function checkout() {
  const items = Object.entries(cart).map(([id, q]) => ({ productId: +id, quantity: q }));
  if (!items.length) return;
  $('#checkout').disabled = true;
  try {
    const o = await API.post('/orders', { items });
    cart = {}; localStorage.setItem(CART_KEY, JSON.stringify(cart));
    openCart(false); toast(`Commande n°${o.id} enregistrée. Merci !`); go('orders');
  } catch (e) { toast(e.message); await loadProducts().catch(() => {}); draw(); }
}

document.addEventListener('click', e => {
  const t = e.target.closest('[data-add],[data-inc],[data-dec],[data-rm],[data-cat],#checkout');
  if (!t) return;
  if (t.dataset.add) add(+t.dataset.add);
  else if (t.dataset.inc) setQty(+t.dataset.inc, (cart[t.dataset.inc] || 0) + 1);
  else if (t.dataset.dec) setQty(+t.dataset.dec, (cart[t.dataset.dec] || 0) - 1);
  else if (t.dataset.rm) setQty(+t.dataset.rm, 0);
  else if (t.dataset.cat !== undefined) { cat = t.dataset.cat; draw(); }
  else if (t.id === 'checkout') checkout();
});

go('shop');
API.get('/auth/me').then(d => { if (d.user.role === 'admin') location.replace('dashboard.html'); }).catch(() => {});
