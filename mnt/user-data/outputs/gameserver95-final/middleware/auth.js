const db = require('../db');

exports.requireLogin = (req, res, next) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  next();
};

exports.requireAdmin = async (req, res, next) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const [[user]] = await db.query('SELECT role FROM users WHERE id=?', [req.session.userId]);
  if (!user || user.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
  next();
};

exports.getCurrentUser = async (req) => {
  if (!req.session.userId) return null;
  const [[user]] = await db.query('SELECT * FROM users WHERE id=?', [req.session.userId]);
  return user || null;
};
