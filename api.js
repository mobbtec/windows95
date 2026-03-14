const express = require('express');
const axios   = require('axios');
const db      = require('../db');
const { requireLogin, requireAdmin, getCurrentUser } = require('../middleware/auth');
const router  = express.Router();

// Helper — načte usera z DB podle session.userId
async function getUser(req) {
  return getCurrentUser(req);
}

router.get('/me', requireLogin, async (req, res) => {
  const user = await getUser(req);
  res.json({ user });
});

/* WHITELIST */
router.get('/whitelist/my', requireLogin, async (req, res) => {
  const [[f]] = await db.query('SELECT * FROM whitelist_forms WHERE user_id=? ORDER BY created_at DESC LIMIT 1', [req.session.userId]);
  res.json({ form: f || null });
});

router.post('/whitelist', requireLogin, async (req, res) => {
  const { character_name, character_age, story, rp_experience, reason, rp_hours } = req.body;
  if (!character_name || !character_age || !story || story.length < 30)
    return res.status(400).json({ error: 'Vyplnte povinna pole (pribeh min 30 znaku)' });
  try {
    await db.query(`DELETE FROM whitelist_forms WHERE user_id=? AND status='denied'`, [req.session.userId]);
    const [[ex]] = await db.query(`SELECT id FROM whitelist_forms WHERE user_id=? AND status IN ('pending','approved')`, [req.session.userId]);
    if (ex) return res.status(400).json({ error: 'Mate jiz aktivni zadost' });
    const [r] = await db.query(
      `INSERT INTO whitelist_forms (user_id,character_name,character_age,story,rp_experience,reason,rp_hours) VALUES (?,?,?,?,?,?,?)`,
      [req.session.userId, character_name, +character_age, story, rp_experience || '', reason || '', +rp_hours || 0]);
    await db.query(`UPDATE users SET whitelist_status='pending' WHERE id=?`, [req.session.userId]);
    const user = await getUser(req);
    await webhook('new', { id: r.insertId, character_name, character_age, story, rp_hours }, user);
    res.json({ ok: true });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Chyba serveru' }); }
});

/* ADMIN WHITELIST */
router.get('/admin/whitelist', requireAdmin, async (_req, res) => {
  const [rows] = await db.query(`SELECT wf.*,u.username,u.avatar,u.discord_id FROM whitelist_forms wf JOIN users u ON u.id=wf.user_id ORDER BY wf.created_at DESC`);
  res.json({ forms: rows });
});
router.post('/admin/whitelist/:id/approve', requireAdmin, async (req, res) => {
  const user = await getUser(req);
  await db.query(`UPDATE whitelist_forms SET status='approved',admin_note=?,reviewed_by=?,reviewed_at=NOW() WHERE id=?`, [req.body.note || '', req.session.userId, req.params.id]);
  await db.query(`UPDATE users u JOIN whitelist_forms wf ON wf.user_id=u.id SET u.whitelist_status='approved' WHERE wf.id=?`, [req.params.id]);
  await webhook('approved', { id: req.params.id }, user);
  res.json({ ok: true });
});
router.post('/admin/whitelist/:id/deny', requireAdmin, async (req, res) => {
  const user = await getUser(req);
  await db.query(`UPDATE whitelist_forms SET status='denied',admin_note=?,reviewed_by=?,reviewed_at=NOW() WHERE id=?`, [req.body.note || '', req.session.userId, req.params.id]);
  await db.query(`UPDATE users u JOIN whitelist_forms wf ON wf.user_id=u.id SET u.whitelist_status='denied' WHERE wf.id=?`, [req.params.id]);
  await webhook('denied', { id: req.params.id }, user);
  res.json({ ok: true });
});

/* GALLERY */
router.get('/gallery', requireLogin, async (_req, res) => {
  const [rows] = await db.query(`SELECT g.*,u.username FROM gallery g JOIN users u ON u.id=g.uploaded_by ORDER BY g.created_at DESC`);
  res.json({ images: rows });
});
router.post('/gallery', requireAdmin, async (req, res) => {
  if (!req.body.image_url) return res.status(400).json({ error: 'URL chybi' });
  const [r] = await db.query(`INSERT INTO gallery (image_url,description,uploaded_by) VALUES (?,?,?)`, [req.body.image_url, req.body.description || '', req.session.userId]);
  res.json({ ok: true, id: r.insertId });
});
router.delete('/gallery/:id', requireAdmin, async (req, res) => {
  await db.query('DELETE FROM gallery WHERE id=?', [req.params.id]);
  res.json({ ok: true });
});

/* ADS */
router.get('/ads', requireLogin, async (_req, res) => {
  const [rows] = await db.query('SELECT * FROM ads WHERE active=1');
  res.json({ ads: rows });
});
router.get('/admin/ads', requireAdmin, async (_req, res) => {
  const [rows] = await db.query('SELECT * FROM ads ORDER BY id DESC');
  res.json({ ads: rows });
});
router.post('/admin/ads', requireAdmin, async (req, res) => {
  const [r] = await db.query('INSERT INTO ads (title,body_text) VALUES (?,?)', [req.body.title, req.body.body_text]);
  res.json({ ok: true, id: r.insertId });
});
router.put('/admin/ads/:id', requireAdmin, async (req, res) => {
  await db.query('UPDATE ads SET title=?,body_text=?,active=? WHERE id=?', [req.body.title, req.body.body_text, req.body.active ? 1 : 0, req.params.id]);
  res.json({ ok: true });
});
router.delete('/admin/ads/:id', requireAdmin, async (req, res) => {
  await db.query('DELETE FROM ads WHERE id=?', [req.params.id]);
  res.json({ ok: true });
});

/* STREAMS */
router.get('/streams', requireLogin, async (_req, res) => {
  const [rows] = await db.query('SELECT * FROM streams WHERE active=1');
  res.json({ streams: rows });
});
router.post('/admin/streams', requireAdmin, async (req, res) => {
  const [r] = await db.query('INSERT INTO streams (name,platform,channel) VALUES (?,?,?)', [req.body.name, req.body.platform || 'twitch', req.body.channel]);
  res.json({ ok: true, id: r.insertId });
});
router.delete('/admin/streams/:id', requireAdmin, async (req, res) => {
  await db.query('DELETE FROM streams WHERE id=?', [req.params.id]);
  res.json({ ok: true });
});

/* SETTINGS */
router.get('/settings', requireLogin, async (_req, res) => {
  const [[row]] = await db.query('SELECT * FROM server_settings WHERE id=1');
  res.json({ settings: row || {} });
});
router.put('/admin/settings', requireAdmin, async (req, res) => {
  const { server_status_url, discord_url, youtube_url, tiktok_url, server_rules } = req.body;
  await db.query(`UPDATE server_settings SET server_status_url=?,discord_url=?,youtube_url=?,tiktok_url=?,server_rules=? WHERE id=1`,
    [server_status_url || '', discord_url || '', youtube_url || '', tiktok_url || '', server_rules || '']);
  res.json({ ok: true });
});

/* ADMIN USERS */
router.get('/admin/users', requireAdmin, async (_req, res) => {
  const [rows] = await db.query('SELECT id,discord_id,username,global_name,avatar,role,whitelist_status,created_at,last_login FROM users ORDER BY created_at DESC');
  res.json({ users: rows });
});
router.put('/admin/users/:id/role', requireAdmin, async (req, res) => {
  if (!['user', 'admin'].includes(req.body.role)) return res.status(400).json({ error: 'Neplatna role' });
  await db.query('UPDATE users SET role=? WHERE id=?', [req.body.role, req.params.id]);
  res.json({ ok: true });
});

/* WEBHOOK */
async function webhook(type, form, user) {
  const url = process.env.DISCORD_WEBHOOK_URL;
  if (!url || url.includes('XXX')) return;
  let embed = {};
  if (type === 'new') embed = { title: '📋 Nova Whitelist Zadost', color: 0xffaa00, fields: [
    { name: 'Discord', value: `${user?.username || '?'} (\`${user?.discord_id || '?'}\`)`, inline: true },
    { name: 'Postava', value: `${form.character_name}, ${form.character_age} let`, inline: true },
    { name: 'Pribeh',  value: (form.story || '').substring(0, 300) },
  ], timestamp: new Date().toISOString() };
  else if (type === 'approved') embed = { title: '✅ Whitelist Schvalen', color: 0x00cc44, description: `Zadost #${form.id} schvalil **${user?.username}**`, timestamp: new Date().toISOString() };
  else if (type === 'denied')   embed = { title: '❌ Whitelist Zamitnut', color: 0xcc0000, description: `Zadost #${form.id} zamitl **${user?.username}**`, timestamp: new Date().toISOString() };
  try { await axios.post(url, { embeds: [embed] }); } catch (e) { console.error('[Webhook]', e.message); }
}

module.exports = router;
