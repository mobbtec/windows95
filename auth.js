const express = require('express');
const db      = require('../db');
const router  = express.Router();

const DISCORD_CLIENT_ID      = process.env.DISCORD_CLIENT_ID      || '';
const DISCORD_CLIENT_SECRET  = process.env.DISCORD_CLIENT_SECRET  || '';
const DISCORD_REDIRECT_URI   = process.env.DISCORD_REDIRECT_URI   || '';
const FIRST_ADMIN_DISCORD_ID = process.env.FIRST_ADMIN_DISCORD_ID || '';

// GET /auth/discord → přesměrovat na Discord
router.get('/discord', (_req, res) => {
  if (!DISCORD_CLIENT_ID) {
    return res.status(500).json({ error: 'Discord OAuth not configured. Set DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET.' });
  }
  const params = new URLSearchParams({
    client_id:     DISCORD_CLIENT_ID,
    redirect_uri:  DISCORD_REDIRECT_URI,
    response_type: 'code',
    scope:         'identify',
  });
  res.redirect(`https://discord.com/api/oauth2/authorize?${params}`);
});

// GET /auth/discord/callback → zpracovat code od Discordu
router.get('/discord/callback', async (req, res) => {
  const code = req.query.code;
  if (!code) {
    return res.redirect('/?error=no_code');
  }

  try {
    const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
      method:  'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id:     DISCORD_CLIENT_ID,
        client_secret: DISCORD_CLIENT_SECRET,
        grant_type:    'authorization_code',
        code,
        redirect_uri:  DISCORD_REDIRECT_URI,
      }),
    });

    if (!tokenRes.ok) {
      console.error('[Auth] Token failed:', await tokenRes.text());
      return res.redirect('/?error=token_failed');
    }

    const tokenData  = await tokenRes.json();
    const userRes = await fetch('https://discord.com/api/users/@me', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    if (!userRes.ok) {
      return res.redirect('/?error=user_failed');
    }

    const discordUser = await userRes.json();
    const discordId   = discordUser.id;
    const username    = discordUser.username;
    const globalName  = discordUser.global_name || null;
    const avatar      = discordUser.avatar
      ? `https://cdn.discordapp.com/avatars/${discordId}/${discordUser.avatar}.png`
      : null;

    const isFirstAdmin = FIRST_ADMIN_DISCORD_ID && discordId === FIRST_ADMIN_DISCORD_ID;

    // Upsert uživatele
    const [[existing]] = await db.query('SELECT * FROM users WHERE discord_id=?', [discordId]);
    let userId;

    if (existing) {
      await db.query(
        `UPDATE users SET username=?, global_name=?, avatar=?, last_login=NOW()
         ${isFirstAdmin && existing.role !== 'admin' ? ', role="admin"' : ''}
         WHERE id=?`,
        [username, globalName, avatar, existing.id]
      );
      userId = existing.id;
    } else {
      const [result] = await db.query(
        `INSERT INTO users (discord_id, username, global_name, avatar, role, whitelist_status, created_at, last_login)
         VALUES (?, ?, ?, ?, ?, 'none', NOW(), NOW())`,
        [discordId, username, globalName, avatar, isFirstAdmin ? 'admin' : 'user']
      );
      userId = result.insertId;
    }

    req.session.userId = userId;
    res.redirect('/?login=success');
  } catch (err) {
    console.error('[Auth] Error:', err);
    res.redirect('/?error=auth_failed');
  }
});

// POST /auth/logout
router.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('gs95.sid');
    res.json({ ok: true });
  });
});

// GET /auth/me
router.get('/me', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const [[user]] = await db.query('SELECT * FROM users WHERE id=?', [req.session.userId]);
  if (!user) return res.status(401).json({ error: 'Not authenticated' });
  res.json({
    user: {
      id:               user.id,
      discord_id:       user.discord_id,
      username:         user.username,
      global_name:      user.global_name,
      avatar:           user.avatar,
      role:             user.role,
      whitelist_status: user.whitelist_status,
      created_at:       user.created_at,
      last_login:       user.last_login,
    }
  });
});

module.exports = router;
