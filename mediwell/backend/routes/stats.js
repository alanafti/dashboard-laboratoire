const router = require('express').Router();
const pool = require('../config/db');
const { auth, adminOnly } = require('../middleware/auth');

router.get('/', auth, adminOnly, async (req, res) => {
  const [[t]] = await pool.query(`
    SELECT COUNT(*) AS products,
           COALESCE(SUM(stock), 0) AS units,
           COALESCE(SUM(stock * price), 0) AS totalValue,
           COALESCE(SUM(expiry < CURDATE()), 0) AS expired,
           COALESCE(SUM(stock <= 10), 0) AS low
    FROM products`);
  const [cats] = await pool.query(`
    SELECT c.name, COUNT(p.id) AS count, COALESCE(SUM(p.stock), 0) AS stock,
           COALESCE(SUM(p.stock * p.price), 0) AS value
    FROM categories c JOIN products p ON p.category_id = c.id
    GROUP BY c.id, c.name ORDER BY c.name`);
  const [[u]] = await pool.query("SELECT COUNT(*) AS n FROM users WHERE role = 'user'");
  const [[o]] = await pool.query(`
    SELECT COUNT(*) AS orders,
           COALESCE(SUM(CASE WHEN status <> 'cancelled' THEN total END), 0) AS revenue,
           COALESCE(SUM(status = 'pending'), 0) AS pending
    FROM orders`);
  const [daily] = await pool.query(`
    SELECT DATE(created_at) AS day, SUM(total) AS total FROM orders
    WHERE status <> 'cancelled' AND created_at >= CURDATE() - INTERVAL 6 DAY
    GROUP BY DATE(created_at)`);
  res.json({
    products: Number(t.products), units: Number(t.units), totalValue: Number(t.totalValue),
    expired: Number(t.expired), low: Number(t.low), users: Number(u.n),
    orders: Number(o.orders), revenue: Number(o.revenue), pending: Number(o.pending),
    daily: daily.map(d => ({ day: String(d.day).slice(0, 10), total: Number(d.total) })),
    categories: cats.map(c => ({ name: c.name, count: Number(c.count), stock: Number(c.stock), value: Number(c.value) }))
  });
});

module.exports = router;
