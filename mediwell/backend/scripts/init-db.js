// Crée la base, les tables, le compte admin et des produits d'exemple.
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

const e = process.env, DB = e.DB_NAME || 'mediwell';
const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

const SAMPLE = [
  ['Paracétamol 500 mg', 'Antidouleurs', 3.5, 120, 400], ['Ibuprofène 400 mg', 'Antidouleurs', 5.2, 8, 200],
  ['Amoxicilline 1 g', 'Antibiotiques', 12.9, 45, 300], ['Azithromycine 250 mg', 'Antibiotiques', 15.4, 30, -12],
  ['Vitamine C 1000 mg', 'Vitamines', 9, 90, 500], ['Vitamine D3', 'Vitamines', 11.5, 60, 450],
  ['Sirop contre la toux', 'Sirops', 6.8, 5, 90], ['Aspirine 100 mg', 'Cardiologie', 4.1, 75, 350],
  ['Thermomètre digital', 'Matériel', 14, 25, 900], ['Gel hydroalcoolique', 'Matériel', 3, 150, 600]
];

(async () => {
  const conn = await mysql.createConnection({
    host: e.DB_HOST || 'localhost', port: Number(e.DB_PORT) || 3306,
    user: e.DB_USER || 'root', password: e.DB_PASSWORD || '', multipleStatements: true
  });
  await conn.query(`CREATE DATABASE IF NOT EXISTS \`${DB}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await conn.query(`USE \`${DB}\``);
  await conn.query(fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8'));

  const email = (e.ADMIN_EMAIL || 'admin@mediwell.com').toLowerCase();
  const [u] = await conn.execute('SELECT id FROM users WHERE email = ?', [email]);
  if (!u.length) {
    const hash = await bcrypt.hash(e.ADMIN_PASSWORD || 'admin123', 10);
    await conn.execute('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, "admin")',
      [e.ADMIN_NAME || 'Administrateur', email, hash]);
    console.log('Admin créé :', email);
  }

  const [[{ n }]] = await conn.query('SELECT COUNT(*) AS n FROM products');
  if (!n) {
    for (const [name, cat, price, stock, off] of SAMPLE) {
      const [c] = await conn.execute('INSERT INTO categories (name) VALUES (?) ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)', [cat]);
      await conn.execute('INSERT INTO products (name, category_id, price, stock, expiry) VALUES (?, ?, ?, ?, ?)', [name, c.insertId, price, stock, day(off)]);
    }
    console.log('Produits d\'exemple ajoutés.');
  }
  await conn.end();
  console.log('Base de données prête.');
})().catch(err => { console.error('Échec :', err.message); process.exit(1); });
