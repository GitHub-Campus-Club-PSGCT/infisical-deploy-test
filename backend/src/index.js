// Small Express API used to test the Infisical-based deployment.
// It proves three things:
//   1. secrets arrive as env vars       -> GET  /api/health (booleans only)
//   2. MONGO_URI really works           -> GET/POST /api/notes
//   3. ADMIN_PASSWORD + JWT_SECRET work -> POST /api/admin/login, GET /api/admin/secret-check

const crypto = require('node:crypto');
const express = require('express');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const config = require('./config'); // exits early if a required variable is missing

// ---------- MongoDB ----------

const Note = mongoose.model(
  'Note',
  new mongoose.Schema({
    text: { type: String, required: true, trim: true, maxlength: 500 },
    createdAt: { type: Date, default: Date.now },
  })
);

async function connectToMongo() {
  // Keep retrying so the API still starts (and /api/health still answers)
  // if MongoDB is briefly unavailable.
  for (;;) {
    try {
      await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 5000 });
      console.log('MongoDB connected');
      return;
    } catch (err) {
      // err.message from the driver does not include the password, but we
      // still avoid printing the URI itself.
      console.error(`MongoDB connection failed (${err.name}). Retrying in 5s...`);
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  }
}

// ---------- Helpers ----------

// Constant-time password comparison. Hashing both sides first gives two
// buffers of equal length, which crypto.timingSafeEqual requires, and hides
// the length of the real password.
function passwordMatches(candidate) {
  const a = crypto.createHash('sha256').update(String(candidate)).digest();
  const b = crypto.createHash('sha256').update(config.adminPassword).digest();
  return crypto.timingSafeEqual(a, b);
}

function requireAdmin(req, res, next) {
  const header = req.get('authorization') || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Missing Bearer token' });
  }
  try {
    jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

// ---------- Routes ----------

const api = express.Router();

api.get('/api/health', (req, res) => {
  const env = {};
  for (const name of config.REQUIRED) env[name] = config.isSet(name); // true/false, NEVER values
  res.json({
    status: 'ok',
    mongo: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    env,
  });
});

api.get('/api/notes', async (req, res) => {
  const notes = await Note.find().sort({ createdAt: -1 }).limit(50).lean();
  res.json(notes.map((n) => ({ id: n._id, text: n.text, createdAt: n.createdAt })));
});

api.post('/api/notes', async (req, res) => {
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (!text || text.length > 500) {
    return res.status(400).json({ error: 'text is required (1-500 characters)' });
  }
  const note = await Note.create({ text });
  res.status(201).json({ id: note._id, text: note.text, createdAt: note.createdAt });
});

api.post('/api/admin/login', (req, res) => {
  const password = req.body?.password;
  if (typeof password !== 'string' || !passwordMatches(password)) {
    return res.status(401).json({ error: 'Wrong password' });
  }
  const token = jwt.sign({ role: 'admin' }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: '1h',
  });
  res.json({ token });
});

api.get('/api/admin/secret-check', requireAdmin, (req, res) => {
  res.json({ ok: true });
});

// ---------- App ----------

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true); // we sit behind nginx
app.use(express.json({ limit: '10kb' }));

// Master nginx passes the FULL path through (no trailing slash on proxy_pass),
// so a request arrives as e.g. /infisical-test-api/api/health. Mounting the
// router under BASE_PATH handles that.
app.use(config.basePath || '/', api);

app.use((req, res) => res.status(404).json({ error: 'Not found' }));

// Express 5 forwards errors from async handlers here.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON body' });
  }
  console.error('Request failed:', err.message);
  res.status(500).json({ error: 'Internal server error' });
});

const server = app.listen(config.port, () => {
  console.log(`API listening on port ${config.port}, base path "${config.basePath || '/'}"`);
});

connectToMongo();

// Stop cleanly on `docker stop`.
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    server.close(() => mongoose.disconnect().finally(() => process.exit(0)));
  });
}
