const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const { auth } = require('../middleware/auth');

const emailOk = e => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 150;
const sign = id => jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '7d' });
const publicUser = u => ({ id: u.id, name: u.name, email: u.email, role: u.role });

router.post('/register', async (req, res) => {
  const name = String(req.body.name ?? '').trim();
  const email = String(req.body.email ?? '').trim().toLowerCase();
  const password = String(req.body.password ?? '');
  if (name.length < 2 || name.length > 100) return res.status(400).json({ error: 'Saisissez votre nom complet.' });
  if (!emailOk(email)) return res.status(400).json({ error: 'Adresse e-mail invalide.' });
  if (password.length < 6 || password.length > 72) return res.status(400).json({ error: 'Le mot de passe doit contenir de 6 à 72 caractères.' });

  const hash = await bcrypt.hash(password, 10);
  try {
    const [r] = await pool.execute('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, "user")', [name, email, hash]);
    res.status(201).json({ token: sign(r.insertId), user: { id: r.insertId, name, email, role: 'user' } });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Cette adresse e-mail est déjà utilisée.' });
    throw e;
  }
});

router.post('/login', async (req, res) => {
  const email = String(req.body.email ?? '').trim().toLowerCase();
  const password = String(req.body.password ?? '');
  const [rows] = await pool.execute('SELECT * FROM users WHERE email = ?', [email]);
  const u = rows[0];
  if (!u || !(await bcrypt.compare(password, u.password_hash)))
    return res.status(401).json({ error: 'E-mail ou mot de passe incorrect.' });
  res.json({ token: sign(u.id), user: publicUser(u) });
});

router.get('/me', auth, (req, res) => res.json({ user: req.user }));

module.exports = router;
