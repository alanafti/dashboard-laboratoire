const router = require('express').Router();
const pool = require('../config/db');
const { auth, adminOnly } = require('../middleware/auth');

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

const LIST = `SELECT o.id, o.total, o.status, o.created_at, u.name AS customer, u.email
              FROM orders o JOIN users u ON u.id = o.user_id`;

async function withItems(orders) {
  if (!orders.length) return orders;
  const [items] = await pool.query(
    'SELECT order_id, product_name AS name, unit_price AS price, quantity FROM order_items WHERE order_id IN (?)',
    [orders.map(o => o.id)]);
  const map = new Map(orders.map(o => [o.id, { ...o, items: [] }]));
  items.forEach(i => map.get(i.order_id).items.push({ name: i.name, price: i.price, quantity: i.quantity }));
  return [...map.values()];
}

// Client : passer une commande (transaction : le stock est verrouillé puis décrémenté)
router.post('/', auth, async (req, res) => {
  if (req.user.role !== 'user') return res.status(403).json({ error: 'Seuls les clients peuvent passer commande.' });
  const raw = Array.isArray(req.body.items) ? req.body.items : [];
  const wanted = new Map();
  for (const it of raw) {
    const id = Number(it.productId), q = Number(it.quantity);
    if (!Number.isInteger(id) || id < 1 || !Number.isInteger(q) || q < 1 || q > 100)
      return res.status(400).json({ error: 'Panier invalide.' });
    wanted.set(id, (wanted.get(id) || 0) + q);
  }
  if (!wanted.size || wanted.size > 50) return res.status(400).json({ error: 'Panier invalide.' });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    let total = 0;
    const lines = [];
    for (const id of [...wanted.keys()].sort((a, b) => a - b)) { // ordre fixe : évite les blocages entre commandes
      const qty = wanted.get(id);
      const [[p]] = await conn.execute(
        'SELECT id, name, price, stock, (expiry >= CURDATE()) AS valid FROM products WHERE id = ? FOR UPDATE', [id]);
      if (!p) throw new HttpError(400, "Un produit de votre panier n'existe plus.");
      if (!p.valid) throw new HttpError(400, `« ${p.name} » est périmé.`);
      if (p.stock < qty) throw new HttpError(400, `Stock insuffisant pour « ${p.name} » (disponible : ${p.stock}).`);
      await conn.execute('UPDATE products SET stock = stock - ? WHERE id = ?', [qty, id]);
      total += p.price * qty;
      lines.push([id, p.name, p.price, qty]);
    }
    total = Math.round(total * 100) / 100;
    const [o] = await conn.execute('INSERT INTO orders (user_id, total) VALUES (?, ?)', [req.user.id, total]);
    for (const l of lines)
      await conn.execute('INSERT INTO order_items (order_id, product_id, product_name, unit_price, quantity) VALUES (?, ?, ?, ?, ?)', [o.insertId, ...l]);
    await conn.commit();
    res.status(201).json({ id: o.insertId, total });
  } catch (e) {
    await conn.rollback();
    if (e instanceof HttpError) return res.status(e.status).json({ error: e.message });
    throw e;
  } finally { conn.release(); }
});

// Client : ses commandes
router.get('/mine', auth, async (req, res) => {
  const [rows] = await pool.query(LIST + ' WHERE o.user_id = ? ORDER BY o.id DESC', [req.user.id]);
  res.json(await withItems(rows));
});

// Admin : toutes les commandes
router.get('/', auth, adminOnly, async (req, res) => {
  const [rows] = await pool.query(LIST + ' ORDER BY o.id DESC');
  res.json(await withItems(rows));
});

// Admin : livrer ou annuler (l'annulation remet le stock)
router.patch('/:id/status', auth, adminOnly, async (req, res) => {
  const id = Number(req.params.id), status = req.body.status;
  if (!Number.isInteger(id) || id < 1 || !['delivered', 'cancelled'].includes(status))
    return res.status(400).json({ error: 'Requête invalide.' });
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[o]] = await conn.execute('SELECT status FROM orders WHERE id = ? FOR UPDATE', [id]);
    if (!o) { await conn.rollback(); return res.status(404).json({ error: 'Commande introuvable.' }); }
    if (o.status !== 'pending') { await conn.rollback(); return res.status(409).json({ error: "Cette commande n'est plus modifiable." }); }
    if (status === 'cancelled') {
      const [items] = await conn.execute('SELECT product_id, quantity FROM order_items WHERE order_id = ? AND product_id IS NOT NULL', [id]);
      for (const i of items) await conn.execute('UPDATE products SET stock = stock + ? WHERE id = ?', [i.quantity, i.product_id]);
    }
    await conn.execute('UPDATE orders SET status = ? WHERE id = ?', [status, id]);
    await conn.commit();
    res.json({ ok: true });
  } catch (e) { await conn.rollback(); throw e; }
  finally { conn.release(); }
});

module.exports = router;
