const express    = require('express');
const session    = require('express-session');
const MySQLStore = require('express-mysql-session')(session);
const path       = require('path');
require('./db'); // ping DB

const app  = express();
const PORT = process.env.PORT || 3000;

const store = new MySQLStore({
  host:     process.env.DB_HOST     || 'localhost',
  port:     +process.env.DB_PORT    || 3306,
  user:     process.env.DB_USER     || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME     || 'gs95',
  createDatabaseTable: false,
  schema: {
    tableName:   'sessions',
    columnNames: { session_id: 'session_id', expires: 'expires', data: 'data' },
  },
});

app.set('trust proxy', 1);

app.use(session({
  key:    'gs95.sid',
  secret: process.env.SESSION_SECRET || 'dev-secret-change-me',
  store,
  resave:            false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure:   process.env.NODE_ENV === 'production',
    maxAge:   7 * 24 * 60 * 60 * 1000,
    sameSite: 'lax',
  },
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.use('/auth', require('./routes/auth'));
app.use('/api',  require('./routes/api'));

app.get('*', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.listen(PORT, () => {
  console.log(`\n╔══════════════════════════════════╗`);
  console.log(`║  GameServer95 → http://localhost:${PORT} ║`);
  console.log(`╚══════════════════════════════════╝\n`);
});
