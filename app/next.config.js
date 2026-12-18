const path = require('path');

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  images: {
    unoptimized: true,
  },
  // Ensure trailing slashes for static export compatibility
  trailingSlash: true,
  webpack(config) {
    // Workspace peers such as Umi live in app/node_modules while their
    // packages may be hoisted to the monorepo root by npm workspaces.
    config.resolve.modules = [...config.resolve.modules, path.resolve(__dirname, 'node_modules')];
    return config;
  },
}

module.exports = nextConfig
