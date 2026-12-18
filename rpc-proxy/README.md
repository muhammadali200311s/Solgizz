# Solgizz RPC Proxy

A small Node.js proxy server that:
- **Hides your Helius API key** from the client
- **Restricts access** to only your domain (`solgizz.com`) + `localhost` in development
- **Rate-limits** by IP address
- **Fails over** to a backup RPC URL if Helius fails

## Quick Start (Local Development)

```bash
cd rpc-proxy
npm install
cp .env.example .env
# Edit .env with your Helius API key
npm run dev
```

Proxy runs on `http://localhost:3001`

## Production Deployment (Oracle VPS + CyberPanel + pm2)

### 1. Prepare the VPS

```bash
# On your Oracle VPS (Ubuntu 22.04+)
sudo apt update && sudo apt install -y nodejs npm pm2 nginx

# Create app directory
mkdir -p /home/ubuntu/solgizz-rpc-proxy
cd /home/ubuntu/solgizz-rpc-proxy
```

### 2. Deploy Code

```bash
# Copy your built files or clone repo
# If building on VPS:
git clone <your-repo> .
cd rpc-proxy
npm ci --production
npm run build
```

### 3. Configure Environment

```bash
cp .env.example .env
nano .env
```

Required variables:
```env
HELIUS_RPC_URL=https://mainnet.helius-rpc.com/?api-key=YOUR_ACTUAL_KEY
BACKUP_RPC_URL=https://your-backup-rpc-provider.com
JUPITER_API_KEY=YOUR_JUPITER_API_KEY
ALLOWED_ORIGINS=https://solgizz.com
PORT=3001
RATE_LIMIT_MAX_REQUESTS=100
RATE_LIMIT_WINDOW_MS=60000
```

### 4. Configure pm2

```bash
# Update ecosystem.config.js with correct paths
nano ecosystem.config.js

# Create log directory
sudo mkdir -p /var/log/solgizz-rpc-proxy
sudo chown ubuntu:ubuntu /var/log/solgizz-rpc-proxy

# Start with pm2
pm2 start ecosystem.config.js
pm2 save
pm2 startup  # Run the command it outputs to enable auto-start on boot
```

### 5. Configure Nginx Reverse Proxy (via CyberPanel)

In CyberPanel:
1. Create website for `rpc.solgizz.com` (or subdomain)
2. Add reverse proxy to `http://127.0.0.1:3001`
3. Enable SSL (Let's Encrypt)

Or manually in Nginx:
```nginx
server {
    listen 443 ssl http2;
    server_name rpc.solgizz.com;

    ssl_certificate /etc/letsencrypt/live/rpc.solgizz.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/rpc.solgizz.com/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        proxy_read_timeout 30s;
    }
}
```

### 6. Update Frontend Config

In your Next.js app `.env.production`:
```env
NEXT_PUBLIC_RPC_PROXY_URL=https://rpc.solgizz.com
```

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `HELIUS_RPC_URL` | Yes | Full Helius RPC URL with API key |
| `BACKUP_RPC_URL` | No | Fallback RPC if Helius fails |
| `JUPITER_API_KEY` | Swap feature only | Server-side key for the fixed Jupiter `/swap/v2/build` proxy; never expose it in the frontend |
| `ALLOWED_ORIGINS` | No | Comma-separated allowed origins (development defaults to localhost; production defaults to `https://solgizz.com` and `https://www.solgizz.com`) |
| `PORT` | No | Server port (default: 3001) |
| `RATE_LIMIT_MAX_REQUESTS` | No | Max requests per window (default: 100) |
| `RATE_LIMIT_WINDOW_MS` | No | Rate limit window in ms (default: 60000 = 1 min) |

## API

The proxy accepts standard Solana JSON-RPC requests:

```bash
curl -X POST https://rpc.solgizz.com \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"getSlot"}'
```

**Health check:**
```bash
curl https://rpc.solgizz.com/health
```

## Security Notes

- **Never expose Helius API key** to client — only the proxy knows it
- **Rate limiting** prevents abuse (adjust for your traffic)
- **CORS restricted** to your domain only
- **Failover** ensures uptime if Helius has issues
- **Logs** in `/var/log/solgizz-rpc-proxy/` for monitoring

## Monitoring

```bash
# View logs
pm2 logs solgizz-rpc-proxy

# Monitor status
pm2 monit

# Check health
curl https://rpc.solgizz.com/health
```

## Troubleshooting

**Proxy not starting:**
```bash
pm2 logs solgizz-rpc-proxy --lines 100
# Check .env has correct HELIUS_RPC_URL
```

**CORS errors:**
- Verify `ALLOWED_ORIGINS` includes your exact domain (including `https://`)
- Check browser devtools for origin being sent

**Rate limited:**
- Increase `RATE_LIMIT_MAX_REQUESTS` or `RATE_LIMIT_WINDOW_MS`
- Check if Cloudflare is sending real IPs (configure `real_ip_header` in nginx)

**Failover not working:**
- Verify `BACKUP_RPC_URL` is set and accessible from VPS
- Check logs for "Failing over to backup RPC" message
