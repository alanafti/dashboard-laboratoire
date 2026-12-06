const me = API.user();
if (!API.token() || !me) { location.replace('auth.html'); throw new Error('Non connecté'); }
if (me.role !== 'admin') { location.replace('shop.html'); throw new Error('Espace réservé à l\'administrateur'); }
const isAdmin = me.role === 'admin';
let cache = [];
const COLORS = ['#d7f0a8', '#9ad9cf', '#f5b8bc', '#b8bcf0', '#f6d28b', '#a8cdf0'];
const $ = s => document.querySelector(s);
const today = new Date().toISOString().slice(0, 10);
const money = n => n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/[\u202f\u00a0]/g, ' ') + ' TND';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let view = 'dashboard', query = '';

/* En-tête utilisateur */
$('#uname').textContent = me.name; $('#uemail').textContent = me.email;
$('#avatar').textContent = me.name[0].toUpperCase();
$('#urole').textContent = isAdmin ? 'Admin' : 'Utilisateur';
if (!isAdmin) $('#navUsers').style.display = 'none';

document.querySelectorAll('.nav[data-view]').forEach(b => b.addEventListener('click', () => go(b.dataset.view)));
$('#logout').addEventListener('click', () => { API.clear(); location.href = 'index.html'; });
$('#search').addEventListener('input', e => { query = e.target.value.toLowerCase(); if (view !== 'products') go('products'); else render(); });
function go(v) { view = v; document.querySelectorAll('.nav[data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === v)); render(); }

/* Calculs */
async function loadStats() {
  const [st, list] = await Promise.all([API.get('/stats'), API.get('/products')]);
  cache = list;
  const cats = {};
  st.categories.forEach(c => { cats[c.name] = { count: c.count, stock: c.stock, value: c.value }; });
  const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const byDay = new Map(st.daily.map(d => [d.day, d.total]));
  const sales = [];
  for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); sales.push({ label: d.toLocaleDateString('fr-FR', { weekday: 'short' }), total: byDay.get(ymd(d)) || 0 }); }
  return { p: list, cats, sales, totalValue: st.totalValue, units: st.units, expired: st.expired, low: st.low, users: st.users, orders: st.orders, revenue: st.revenue, pending: st.pending };
}
const status = x => x.expiry < today ? '<span class="tag exp">Expiré</span>' : x.stock <= 10 ? '<span class="tag low">Stock faible</span>' : '<span class="tag ok">Disponible</span>';

/* Vues */
async function render() {
  const v = $('#view');
  let s;
  try { s = await loadStats(); } catch (e) { return toast(e.message); }
  if (view === 'dashboard') v.innerHTML = `<h1 class="hello">Bienvenue, ${esc(me.name.split(' ')[0])} !</h1>${kpis(s)}${salesPanel(s)}${charts(s)}${recent(s)}`;
  if (view === 'products') v.innerHTML = productsView(s);
  if (view === 'stats') v.innerHTML = `<h1 class="hello">Statistiques</h1>${kpis(s)}${salesPanel(s)}${charts(s)}${lowStock(s)}`;
  if (view === 'users') v.innerHTML = await usersView().catch(e => `<div class="empty">${esc(e.message)}</div>`);
  if (view === 'orders') v.innerHTML = await ordersView().catch(e => `<div class="empty">${esc(e.message)}</div>`);
  if (view === 'reports') v.innerHTML = reportsView();
  bind();
}
function kpis(s) {
  return `<div class="panel"><div class="panel-h"><h3>Résultats de la pharmacie</h3><button class="btn btn-soft btn-sm" data-pdf="full">Exporter en PDF</button></div>
  <div class="kpis">
   <div class="kpi g"><small>Chiffre d'affaires</small><b>${money(s.revenue)}</b><span>${s.orders} commande(s)</span></div>
   <div class="kpi t"><small>Valeur du stock</small><b>${money(s.totalValue)}</b><span>${s.p.length} produits · ${Object.keys(s.cats).length} catégories</span></div>
   <div class="kpi p"><small>Médicaments expirés</small><b>${s.expired}</b><span>${s.low} en stock faible</span></div>
   <div class="kpi l"><small>Commandes en attente</small><b>${s.pending}</b><span>${s.users} clients inscrits</span></div>
  </div></div>`;
}
function salesPanel(s) {
  const max = Math.max(1, ...s.sales.map(d => d.total));
  return `<div class="panel"><div class="panel-h"><h3>Ventes des 7 derniers jours (TND)</h3></div>
   <div class="bars">${s.sales.map((d, i) => `<div class="bar" title="${esc(d.label)}"><em>${d.total ? Math.round(d.total) : ''}</em><i style="height:${d.total / max * 100}%;background-color:${COLORS[i % 6]}"></i></div>`).join('')}</div>
   <div class="labels">${s.sales.map(d => `<span>${esc(d.label)}</span>`).join('')}</div></div>`;
}
async function ordersView() {
  const orders = await API.get('/orders');
  const label = { pending: 'En attente', delivered: 'Livrée', cancelled: 'Annulée' }, cls = { pending: 'low', delivered: 'ok', cancelled: 'exp' };
  const rows = orders.map(o => `<tr><td><b>#${o.id}</b></td><td>${esc(o.customer)}<br><small style="color:var(--mute)">${esc(o.email)}</small></td><td>${o.created_at.slice(0, 16)}</td>
    <td style="white-space:normal;min-width:200px">${o.items.map(i => `${esc(i.name)} × ${i.quantity}`).join('<br>')}</td><td><b>${money(o.total)}</b></td>
    <td><span class="tag ${cls[o.status]}">${label[o.status]}</span></td>
    <td>${o.status === 'pending' ? `<div class="actions"><button class="btn btn-soft btn-sm" data-ostatus="${o.id}:delivered">Marquer livrée</button><button class="btn btn-red btn-sm" data-ostatus="${o.id}:cancelled">Annuler</button></div>` : ''}</td></tr>`).join('');
  return `<h1 class="hello">Commandes</h1><div class="panel"><div class="panel-h"><h3>${orders.length} commande(s)</h3><button class="btn btn-soft" data-pdf="sales">Exporter en PDF</button></div>
   ${orders.length ? `<div class="tablewrap"><table><thead><tr><th>N°</th><th>Client</th><th>Date</th><th>Articles</th><th>Total</th><th>État</th><th>Actions</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<div class="empty">Aucune commande pour le moment.</div>'}</div>`;
}
function charts(s) {
  const names = Object.keys(s.cats), total = s.p.length || 1;
  let acc = 0;
  const grad = names.map((n, i) => { const a = acc / total * 100; acc += s.cats[n].count; return `${COLORS[i % 6]} ${a}% ${acc / total * 100}%`; }).join(',');
  const max = Math.max(1, ...names.map(n => s.cats[n].stock));
  return `<div class="grid2">
  <div class="panel"><div class="panel-h"><h3>Répartition par catégorie</h3></div><div class="donutwrap">
   <div class="donut" style="background:conic-gradient(${grad || '#ddd 0 100%'})"><div><span><b>${s.p.length}</b>produits</span></div></div>
   <div class="legend">${names.map((n, i) => `<span><i style="background:${COLORS[i % 6]}"></i>${esc(n)} (${Math.round(s.cats[n].count / total * 100)}%)</span>`).join('')}</div></div></div>
  <div class="panel"><div class="panel-h"><h3>Stock par catégorie (unités)</h3></div>
   <div class="bars">${names.map((n, i) => `<div class="bar" title="${esc(n)}"><em>${s.cats[n].stock}</em><i style="height:${s.cats[n].stock / max * 100}%;background-color:${COLORS[i % 6]}"></i></div>`).join('')}</div>
   <div class="labels">${names.map(n => `<span>${esc(n)}</span>`).join('')}</div></div></div>`;
}
function recent(s) {
  return `<div class="panel"><div class="panel-h"><h3>Derniers produits ajoutés</h3></div>${table(s.p.slice(-5).reverse(), false)}</div>`;
}
function lowStock(s) {
  const l = s.p.filter(x => x.stock <= 10 || x.expiry < today);
  return `<div class="panel"><div class="panel-h"><h3>Produits à surveiller</h3></div>${table(l, false)}</div>`;
}
function productsView(s) {
  const list = s.p.filter(x => (x.name + x.category).toLowerCase().includes(query));
  return `<h1 class="hello">Gestion des produits</h1><div class="panel"><div class="panel-h"><h3>${list.length} produit(s)</h3>
   <div style="display:flex;gap:8px"><button class="btn btn-soft" data-pdf="products">Exporter en PDF</button>${isAdmin ? '<button class="btn btn-dark" id="add">+ Ajouter un produit</button>' : ''}</div></div>
   ${isAdmin ? '' : '<p style="font-size:.8rem;color:var(--mute);margin-bottom:10px">Lecture seule : seul un administrateur peut modifier les produits.</p>'}
   ${table(list, isAdmin)}</div>`;
}
function table(list, actions) {
  if (!list.length) return '<div class="empty">Aucun produit à afficher.</div>';
  return `<div class="tablewrap"><table><thead><tr><th>Produit</th><th>Catégorie</th><th>Prix</th><th>Stock</th><th>Expiration</th><th>État</th>${actions ? '<th>Actions</th>' : ''}</tr></thead><tbody>
  ${list.map(x => `<tr><td><b>${esc(x.name)}</b></td><td>${esc(x.category)}</td><td>${money(x.price)}</td><td>${x.stock}</td><td>${x.expiry}</td><td>${status(x)}</td>
  ${actions ? `<td><div class="actions"><button class="btn btn-soft btn-sm" data-edit="${x.id}">Modifier</button><button class="btn btn-red btn-sm" data-del="${x.id}">Supprimer</button></div></td>` : ''}</tr>`).join('')}</tbody></table></div>`;
}
async function usersView() {
  const users = await API.get('/users');
  return `<h1 class="hello">Utilisateurs</h1><div class="panel"><div class="tablewrap"><table><thead><tr><th>Nom</th><th>E-mail</th><th>Rôle</th></tr></thead><tbody>
  ${users.map(u => `<tr><td><b>${esc(u.name)}</b></td><td>${esc(u.email)}</td><td>${u.role === 'admin' ? 'Administrateur' : 'Utilisateur'}</td></tr>`).join('')}</tbody></table></div></div>`;
}
function reportsView() {
  return `<h1 class="hello">Rapports PDF</h1><div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(240px,1fr))">
  <div class="kpi g"><small>Rapport complet</small><b style="font-size:1.1rem;margin-bottom:14px">Statistiques + produits</b><button class="btn btn-dark btn-sm" data-pdf="full">Télécharger</button></div>
  <div class="kpi t"><small>Liste des produits</small><b style="font-size:1.1rem;margin-bottom:14px">Catalogue et stocks</b><button class="btn btn-dark btn-sm" data-pdf="products">Télécharger</button></div>
  <div class="kpi p"><small>Produits à surveiller</small><b style="font-size:1.1rem;margin-bottom:14px">Expirés et stock faible</b><button class="btn btn-dark btn-sm" data-pdf="alerts">Télécharger</button></div>
  <div class="kpi l"><small>Ventes</small><b style="font-size:1.1rem;margin-bottom:14px">Commandes et chiffre d'affaires</b><button class="btn btn-dark btn-sm" data-pdf="sales">Télécharger</button></div></div>`;
}

/* Événements des vues */
function bind() {
  document.querySelectorAll('[data-pdf]').forEach(b => b.onclick = () => exportPDF(b.dataset.pdf));
  document.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => openForm(+b.dataset.edit));
  document.querySelectorAll('[data-del]').forEach(b => b.onclick = () => removeProduct(+b.dataset.del));
  const a = $('#add'); if (a) a.onclick = () => openForm();
  document.querySelectorAll('[data-ostatus]').forEach(b => b.onclick = async () => {
    const [id, status] = b.dataset.ostatus.split(':');
    if (status === 'cancelled' && !confirm('Annuler cette commande ? Le stock sera remis à jour.')) return;
    try { await API.patch('/orders/' + id + '/status', { status }); toast('Commande mise à jour.'); render(); } catch (e) { toast(e.message); }
  });
}

/* CRUD produits (administrateur) */
function openForm(id) {
  if (!isAdmin) return;
  const p = id ? cache.find(x => x.id === id) : null;
  $('#mtitle').textContent = p ? 'Modifier le produit' : 'Ajouter un produit';
  $('#pid').value = p ? p.id : '';
  $('#pname').value = p ? p.name : ''; $('#pcat').value = p ? p.category : '';
  $('#pprice').value = p ? p.price : ''; $('#pstock').value = p ? p.stock : ''; $('#pexp').value = p ? p.expiry : '';
  $('#cats').innerHTML = [...new Set(cache.map(x => x.category))].map(c => `<option value="${esc(c)}">`).join('');
  $('#modal').classList.add('open'); $('#pname').focus();
}
const closeForm = () => $('#modal').classList.remove('open');
$('#cancel').onclick = closeForm;
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeForm(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeForm(); });

$('#pform').addEventListener('submit', async e => {
  e.preventDefault();
  if (!isAdmin) return;
  const body = { name: $('#pname').value.trim(), category: $('#pcat').value.trim(), price: parseFloat($('#pprice').value), stock: parseInt($('#pstock').value, 10), expiry: $('#pexp').value };
  if (!body.name || !body.category || isNaN(body.price) || body.price < 0 || isNaN(body.stock) || body.stock < 0 || !body.expiry) return toast('Remplissez tous les champs correctement.');
  const id = +$('#pid').value;
  try {
    if (id) await API.put('/products/' + id, body); else await API.post('/products', body);
    toast(id ? 'Produit modifié.' : 'Produit ajouté.'); closeForm(); render();
  } catch (err) { toast(err.message); }
});
async function removeProduct(id) {
  if (!isAdmin) return;
  const p = cache.find(x => x.id === id);
  if (!p || !confirm(`Supprimer « ${p.name} » ?`)) return;
  try { await API.del('/products/' + id); toast('Produit supprimé.'); render(); } catch (err) { toast(err.message); }
}
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2200); }

/* Export PDF */
async function exportPDF(kind) {
  if (!window.jspdf) { toast('Bibliothèque PDF indisponible : impression du navigateur.'); return window.print(); }
  const { jsPDF } = window.jspdf, doc = new jsPDF();
  let s; try { s = await loadStats(); } catch (e) { return toast(e.message); }
  const titles = { sales: 'Rapport des ventes', full: 'Rapport complet', products: 'Liste des produits', alerts: 'Produits à surveiller' };
  doc.setFontSize(18); doc.setTextColor(13, 59, 54); doc.text('MediWell Pharma – ' + titles[kind], 14, 18);
  doc.setFontSize(10); doc.setTextColor(110); doc.text('Généré le ' + new Date().toLocaleDateString('fr-FR') + ' par ' + me.name, 14, 25);
  let y = 32;
  if (kind === 'sales') {
    const orders = await API.get('/orders').catch(() => []);
    const st = { pending: 'En attente', delivered: 'Livrée', cancelled: 'Annulée' };
    doc.autoTable({ startY: y, head: [['N°', 'Client', 'Date', 'Articles', 'Total', 'État']], headStyles: { fillColor: [13, 59, 54] },
      body: orders.map(o => ['#' + o.id, o.customer, o.created_at.slice(0, 16), o.items.map(i => i.name + ' x' + i.quantity).join(', '), money(o.total), st[o.status]]) });
    doc.save('mediwell-ventes.pdf'); return;
  }
  if (kind === 'full') {
    doc.autoTable({
      startY: y, head: [['Indicateur', 'Valeur']], theme: 'grid', headStyles: { fillColor: [13, 59, 54] },
      body: [['Valeur du stock', money(s.totalValue)], ['Unités en stock', s.units], ['Produits', s.p.length], ['Catégories', Object.keys(s.cats).length], ['Médicaments expirés', s.expired], ['Stock faible', s.low], ['Chiffre d\'affaires', money(s.revenue)], ['Commandes', s.orders], ['Clients', s.users]]
    });
    doc.autoTable({
      startY: doc.lastAutoTable.finalY + 8, head: [['Catégorie', 'Produits', 'Unités', 'Valeur']], headStyles: { fillColor: [13, 59, 54] },
      body: Object.entries(s.cats).map(([n, c]) => [n, c.count, c.stock, money(c.value)])
    });
    y = doc.lastAutoTable.finalY + 8;
  }
  const rows = kind === 'alerts' ? s.p.filter(x => x.stock <= 10 || x.expiry < today) : s.p;
  doc.autoTable({
    startY: y, head: [['Produit', 'Catégorie', 'Prix', 'Stock', 'Expiration', 'État']], headStyles: { fillColor: [13, 59, 54] },
    body: rows.map(x => [x.name, x.category, money(x.price), x.stock, x.expiry, x.expiry < today ? 'Expiré' : x.stock <= 10 ? 'Stock faible' : 'Disponible'])
  });
  doc.save('mediwell-' + kind + '.pdf');
}

render();

// Vérifie la session auprès du serveur
API.get('/auth/me').then(d => { if (d.user.role !== me.role) { API.setSession(API.token(), d.user); location.reload(); } }).catch(() => {});
