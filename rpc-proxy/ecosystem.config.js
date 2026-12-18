/**
 * PM2 Ecosystem Config for Solgizz RPC Proxy
 *
 * Run with: pm2 start ecosystem.config.js
 * Logs: pm2 logs solgizz-rpc-proxy
 */

module.exports = {
  apps: [
    {
      name: 'solgizz-rpc-proxy',
      script: 'dist/index.js',
      cwd: '/home/ubuntu/solgizz-rpc-proxy', // Adjust path for your VPS
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      max_memory_restart: '200M',
      env: {
        NODE_ENV: 'production',
        PORT: 3001,
        // These should be set in your shell/profile or pm2 env:
        // HELIUS_RPC_URL=https://mainnet.helius-rpc.com/?api-key=YOUR_KEY
        // BACKUP_RPC_URL=https://your-backup-rpc.com
        // ALLOWED_ORIGINS=https://solgizz.com
        // RATE_LIMIT_WINDOW_MS=60000
        // RATE_LIMIT_MAX_REQUESTS=100
      },
      error_file: '/var/log/solgizz-rpc-proxy/error.log',
      out_file: '/var/log/solgizz-rpc-proxy/out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,
      restart_delay: 5000,
      max_restarts: 10,
      min_uptime: '10s',
    },
  ],
};