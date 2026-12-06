require('dotenv').config();
const path = require('path');
const express = require('express');
const rateLimit = require('express-rate-limit');

if (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'changez-moi') {
  console.error('Définissez un JWT_SECRET sécurisé dans backend/.env');
  process.exit(1);
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));

app.use('/api/auth', rateLimit({
  windowMs: 15 * 60 * 1000, limit: 50, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Trop de tentatives, réessayez dans quelques minutes.' }
}));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/products', require('./routes/products'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api/stats', require('./routes/stats'));
app.use('/api/users', require('./routes/users'));
app.use('/api', (req, res) => res.status(404).json({ error: 'Route introuvable.' }));

// Le front-end est servi par Express : un seul serveur, pas de CORS.
app.use(express.static(path.join(__dirname, '../frontend')));

app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON invalide.' });
  console.error(err);
  res.status(500).json({ error: 'Erreur serveur.' });
});

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => console.log(`MediWell Pharma : http://localhost:${port}`));
