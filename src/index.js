require('dotenv').config();
const express    = require('express');
const cors       = require('cors');
const helmet     = require('helmet');
const rateLimit  = require('express-rate-limit');

const searchRouter = require('./routes/search');
const aiRouter     = require('./routes/ai');
const priceRouter  = require('./routes/price');

const app  = express();
const PORT = process.env.PORT || 3001;

// ── Security ─────────────────────────────────────────────────────────────────
app.use(helmet());
app.use(cors({ origin: '*' })); // Lock down to your app domain in production
app.use(express.json({ limit: '2mb' }));

// ── Rate limiting ─────────────────────────────────────────────────────────────
const limiter = rateLimit({
  windowMs : Number(process.env.RATE_LIMIT_WINDOW_MS) || 60_000,
  max      : Number(process.env.RATE_LIMIT_MAX)        || 60,
  standardHeaders: true,
  legacyHeaders  : false,
  message: { error: 'Too many requests, slow down.' },
});
app.use('/api/', limiter);

// ── Routes ────────────────────────────────────────────────────────────────────
app.use('/api/search', searchRouter);
app.use('/api/ai',     aiRouter);
app.use('/api/price',  priceRouter);

// ── Health check ──────────────────────────────────────────────────────────────
app.get('/health', (_req, res) => res.json({ status: 'ok', ts: Date.now() }));

// ── 404 ───────────────────────────────────────────────────────────────────────
app.use((_req, res) => res.status(404).json({ error: 'Not found' }));

// ── Error handler ─────────────────────────────────────────────────────────────
app.use((err, _req, res, _next) => {
  console.error('[ERROR]', err.message);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`✅ SmartBuy server running on port ${PORT}`);
});
