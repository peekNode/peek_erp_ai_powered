import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    const apiGatewayUrl = process.env.API_GATEWAY_URL || 'http://localhost:8000';

    return [
      {
        source: '/api/v1/:path*',
        destination: `${apiGatewayUrl}/api/v1/:path*`,
      },
      {
        // Customer-display images are stored with `/cs/static/...` URLs
        source: '/cs/static/:path*',
        destination: `${apiGatewayUrl}/cs/static/:path*`,
      },
    ];
  },
};

export default nextConfig;
