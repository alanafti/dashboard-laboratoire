const router = require('express').Router();
const pool = require('../config/db');
const { auth, adminOnly } = require('../middleware/auth');

const SELECT = `SELECT p.id, p.name, c.name AS category, p.price, p.stock, p.expiry
                FROM products p JOIN categories c ON c.id = p.category_id`;

function clean(b) {
  const name = String(b.name ?? '').trim();
  const category = String(b.category ?? '').trim();
  const price = Number(b.price), stock = Number(b.stock);
  const expiry = String(b.expiry ?? '');
  if (!name || name.length > 150) return { error: 'Nom du produit invalide.' };
  if (!category || category.length > 80) return { error: 'Catégorie invalide.' };
  if (!Number.isFinite(price) || price < 0 || price > 99999999) return { error: 'Prix invalide.' };
  if (!Number.isInteger(stock) || stock < 0) return { error: 'Stock invalide.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expiry) || Number.isNaN(Date.parse(expiry))) return { error: "Date d'expiration invalide." };
  return { value: { name, category, price, stock, expiry } };
}

async function categoryId(name) {
  const [r] = await pool.execute(
    'INSERT INTO categories (name) VALUES (?) ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)', [name]);
  return r.insertId;
}
async function findOne(id) {
  const [rows] = await pool.execute(SELECT + ' WHERE p.id = ?', [id]);
  return rows[0];
}
const idOf = req => { const n = Number(req.params.id); return Number.isInteger(n) && n > 0 ? n : null; };

router.use(auth);

router.get('/', async (req, res) => {
  const [rows] = await pool.query(SELECT + ' ORDER BY p.id');
  res.json(rows);
});

router.get('/:id', async (req, res) => {
  const id = idOf(req); if (!id) return res.status(400).json({ error: 'Identifiant invalide.' });
  const p = await findOne(id);
  p ? res.json(p) : res.status(404).json({ error: 'Produit introuvable.' });
});

router.post('/', adminOnly, async (req, res) => {
  const { value, error } = clean(req.body);
  if (error) return res.status(400).json({ error });
  const cid = await categoryId(value.category);
  const [r] = await pool.execute(
    'INSERT INTO products (name, category_id, price, stock, expiry) VALUES (?, ?, ?, ?, ?)',
    [value.name, cid, value.price, value.stock, value.expiry]);
  res.status(201).json(await findOne(r.insertId));
});

router.put('/:id', adminOnly, async (req, res) => {
  const id = idOf(req); if (!id) return res.status(400).json({ error: 'Identifiant invalide.' });
  const { value, error } = clean(req.body);
  if (error) return res.status(400).json({ error });
  const cid = await categoryId(value.category);
  const [r] = await pool.execute(
    'UPDATE products SET name = ?, category_id = ?, price = ?, stock = ?, expiry = ? WHERE id = ?',
    [value.name, cid, value.price, value.stock, value.expiry, id]);
  if (!r.affectedRows) return res.status(404).json({ error: 'Produit introuvable.' });
  res.json(await findOne(id));
});

router.delete('/:id', adminOnly, async (req, res) => {
  const id = idOf(req); if (!id) return res.status(400).json({ error: 'Identifiant invalide.' });
  const [r] = await pool.execute('DELETE FROM products WHERE id = ?', [id]);
  r.affectedRows ? res.json({ ok: true }) : res.status(404).json({ error: 'Produit introuvable.' });
});

module.exports = router;
