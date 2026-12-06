const jwt = require('jsonwebtoken');
const pool = require('../config/db');

async function auth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Authentification requise.' });
  let payload;
  try { payload = jwt.verify(token, process.env.JWT_SECRET); }
  catch { return res.status(401).json({ error: 'Session expirée, reconnectez-vous.' }); }
  const [rows] = await pool.execute('SELECT id, name, email, role FROM users WHERE id = ?', [payload.id]);
  if (!rows.length) return res.status(401).json({ error: 'Compte introuvable.' });
  req.user = rows[0];
  next();
}

const adminOnly = (req, res, next) =>
  req.user.role === 'admin' ? next() : res.status(403).json({ error: 'Réservé aux administrateurs.' });

module.exports = { auth, adminOnly };
