/**
 * Solgizz RPC Proxy
 *
 * - Hides Helius API key from client
 * - Only accepts requests from allowed origins (solgizz.com + localhost in dev)
 * - Rate limits by IP
 * - Falls back to backup RPC if primary fails
 * - Runs on Oracle VPS with pm2
 */

import express, { Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import cors from 'cors';
import dotenv from 'dotenv';

dotenv.config();

// Configuration
const PORT = parseInt(process.env.PORT || '3001', 10);
const HELIUS_RPC_URL = process.env.HELIUS_RPC_URL || '';
const BACKUP_RPC_URL = process.env.BACKUP_RPC_URL || '';
const JUPITER_API_KEY = process.env.JUPITER_API_KEY || '';
const DEFAULT_ORIGINS = process.env.NODE_ENV === 'production'
  ? ''
  : 'http://localhost:3000,http://127.0.0.1:3000';
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || DEFAULT_ORIGINS).split(',').map(o => o.trim()).filter(Boolean);
const RATE_LIMIT_WINDOW_MS = parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10); // 1 minute
const RATE_LIMIT_MAX_REQUESTS = parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100', 10); // 100 req/min per IP
const MAX_BATCH_SIZE = 20;

/**
 * Redact query-string tokens/API keys and path secrets before writing RPC URLs to logs.
 */
function redactRpcUrl(rawUrl: string): string {
  if (!rawUrl) return 'Not configured';
  try {
    const parsed = new URL(rawUrl);
    for (const key of ['api-key', 'api_key', 'apikey', 'key', 'token']) {
      if (parsed.searchParams.has(key)) {
        parsed.searchParams.set(key, '***');
      }
    }
    return parsed.toString();
  } catch {
    return rawUrl.replace(/(api[-_]?key|apikey|token|key)=[^&]+/gi, '$1=***');
  }
}

// Validate required env vars
if (!HELIUS_RPC_URL) {
  console.error('ERROR: HELIUS_RPC_URL environment variable is required');
  process.exit(1);
}

if (!BACKUP_RPC_URL) {
  console.warn('WARNING: BACKUP_RPC_URL not set - no fallback if Helius fails');
}

if (ALLOWED_ORIGINS.length === 0) {
  console.warn('WARNING: ALLOWED_ORIGINS is empty - all browser requests except /health will be rejected with 403');
}

const app = express();
app.disable('x-powered-by');
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});

// Trust proxy for rate limiting behind reverse proxy (Cloudflare/nginx)
app.set('trust proxy', 1);

// Reject requests without an approved browser origin as well as unknown origins.
// CORS alone is not access control because non-browser clients can omit Origin.
app.use((req: Request, res: Response, next: NextFunction) => {
  if (req.method === 'GET' && req.path === '/health') return next();
  const origin = req.get('origin');
  if (!origin || !ALLOWED_ORIGINS.includes(origin)) {
    return res.status(403).json({ error: 'Origin not allowed' });
  }
  next();
});

// CORS - only allow our domain(s)
app.use(cors({
  origin: (origin, callback) => {
    if (origin && ALLOWED_ORIGINS.includes(origin)) {
      return callback(null, true);
    }

    console.warn(`Blocked request from unauthorized origin: ${origin}`);
    callback(new Error('Not allowed by CORS'));
  },
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: false,
}));

// Body parser for JSON-RPC
app.use(express.json({ limit: '1mb' }));

// Rate limiter by IP
const limiter = rateLimit({
  windowMs: RATE_LIMIT_WINDOW_MS,
  max: RATE_LIMIT_MAX_REQUESTS,
  message: {
    jsonrpc: '2.0',
    error: { code: -32005, message: 'Rate limit exceeded. Try again later.' },
    id: null,
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.ip || 'unknown',
  skip: (req) => req.method === 'OPTIONS' || (req.method === 'GET' && req.path === '/health'), // Don't count preflight or health checks
});
app.use(limiter);

// Health check endpoint (no rate limit)
app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Fixed-destination Jupiter Router proxy. Only allow the four parameters
// required to build a wallet-signed swap; this is not a general URL proxy.
app.get('/jupiter/build', async (req: Request, res: Response) => {
  if (!JUPITER_API_KEY) return res.status(503).json({ error: 'Jupiter API is not configured' });
  const { inputMint, outputMint, amount, taker, slippageBps } = req.query;
  const validAddress = (value: unknown): value is string => typeof value === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value);
  if (!validAddress(inputMint) || !validAddress(outputMint) || !validAddress(taker)) {
    return res.status(400).json({ error: 'Valid inputMint, outputMint and taker addresses are required' });
  }
  if (typeof amount !== 'string' || !/^\d{1,30}$/.test(amount) || BigInt(amount) <= 0n) {
    return res.status(400).json({ error: 'Amount must be a positive integer in token base units' });
  }
  const slip = typeof slippageBps === 'string' ? Number(slippageBps) : 50;
  if (!Number.isInteger(slip) || slip < 1 || slip > 3000) {
    return res.status(400).json({ error: 'Slippage must be an integer between 1 and 3000 basis points' });
  }
  const params = new URLSearchParams({ inputMint, outputMint, amount, taker, slippageBps: String(slip) });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(`https://api.jup.ag/swap/v2/build?${params}`, {
      headers: { 'x-api-key': JUPITER_API_KEY },
      signal: controller.signal,
    });
    const body = await response.text();
    return res.status(response.status).type('application/json').send(body);
  } catch {
    return res.status(502).json({ error: 'Jupiter routing is temporarily unavailable' });
  } finally {
    clearTimeout(timeout);
  }
});

// RPC Proxy middleware with failover and automatic primary recovery
let currentRpcUrl = HELIUS_RPC_URL;
let consecutiveFailures = 0;
let lastFailoverAt = 0;
const MAX_FAILURES_BEFORE_FAILOVER = 3;
const PRIMARY_RETRY_COOLDOWN_MS = 5 * 60 * 1000;

async function handleRpcRequest(req: Request, res: Response, next: NextFunction) {
  const payload = req.body;

  if (currentRpcUrl !== HELIUS_RPC_URL && Date.now() - lastFailoverAt >= PRIMARY_RETRY_COOLDOWN_MS) {
    currentRpcUrl = HELIUS_RPC_URL;
    consecutiveFailures = 0;
  }

  // Basic JSON-RPC validation (supports single request or bounded batch array)
  const isValidSingle = (item: unknown): item is { jsonrpc: string; method: string; id?: unknown } =>
    Boolean(
      item &&
      typeof item === 'object' &&
      !Array.isArray(item) &&
      (item as Record<string, unknown>).jsonrpc === '2.0' &&
      typeof (item as Record<string, unknown>).method === 'string' &&
      (item as Record<string, unknown>).method !== ''
    );

  const items = Array.isArray(payload) ? payload : [payload];
  if (items.length === 0 || items.length > MAX_BATCH_SIZE || !items.every(isValidSingle)) {
    return res.status(400).json({
      jsonrpc: '2.0',
      error: {
        code: -32600,
        message: Array.isArray(payload) && items.length > MAX_BATCH_SIZE
          ? `Batch size exceeds maximum of ${MAX_BATCH_SIZE} requests`
          : 'Invalid JSON-RPC request',
      },
      id: !Array.isArray(payload) ? (payload?.id ?? null) : null,
    });
  }

  // Block dangerous or deprecated methods
  const BLOCKED_METHODS = ['getConfirmedSignaturesForAddress2'];
  const blockedItem = items.find((item) => BLOCKED_METHODS.includes(item.method));
  if (blockedItem) {
    return res.status(403).json({
      jsonrpc: '2.0',
      error: { code: -32601, message: 'Method not allowed' },
      id: blockedItem.id ?? null,
    });
  }

  // Try current RPC, fall back on failure
  const tryRpc = async (url: string): Promise<any> => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000); // 30s timeout

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      clearTimeout(timeout);
      throw error;
    }
  };

  try {
    const result = await tryRpc(currentRpcUrl);
    consecutiveFailures = 0; // Reset on success
    return res.json(result);
  } catch (error) {
    consecutiveFailures++;
    const message = error instanceof Error ? redactRpcUrl(error.message) : 'Unknown error';
    console.error(`RPC request failed (attempt ${consecutiveFailures}): ${message}`);

    // Failover to backup if primary fails repeatedly
    if (consecutiveFailures >= MAX_FAILURES_BEFORE_FAILOVER && BACKUP_RPC_URL && currentRpcUrl !== BACKUP_RPC_URL) {
      console.warn(`Failing over to backup RPC: ${redactRpcUrl(BACKUP_RPC_URL)}`);
      currentRpcUrl = BACKUP_RPC_URL;
      consecutiveFailures = 0;
      lastFailoverAt = Date.now();

      try {
        const result = await tryRpc(currentRpcUrl);
        return res.json(result);
      } catch (backupError) {
        const backupMessage = backupError instanceof Error ? redactRpcUrl(backupError.message) : 'Unknown error';
        console.error(`Backup RPC also failed: ${backupMessage}`);
      }
    }

    // Both failed or no backup
    return res.status(502).json({
      jsonrpc: '2.0',
      error: { code: -32000, message: 'RPC service temporarily unavailable' },
      id: !Array.isArray(payload) ? (payload?.id ?? null) : null,
    });
  }
}

// Main RPC endpoint
app.post('/', handleRpcRequest);

// 404 handler
app.use((_req: Request, res: Response) => {
  res.status(404).json({
    jsonrpc: '2.0',
    error: { code: -32601, message: 'Not found' },
    id: null,
  });
});

// Error handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error(`Proxy error: ${redactRpcUrl(err.message || 'Unknown error')}`);
  res.status(500).json({
    jsonrpc: '2.0',
    error: { code: -32000, message: 'Internal server error' },
    id: null,
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`Solgizz RPC Proxy running on port ${PORT}`);
  console.log(`Allowed origins: ${ALLOWED_ORIGINS.join(', ')}`);
  console.log(`Primary RPC: ${redactRpcUrl(HELIUS_RPC_URL)}`);
  console.log(`Backup RPC: ${redactRpcUrl(BACKUP_RPC_URL)}`);
  console.log(`Rate limit: ${RATE_LIMIT_MAX_REQUESTS} req/${RATE_LIMIT_WINDOW_MS / 1000}s per IP`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully');
  process.exit(0);
});

export default app;
