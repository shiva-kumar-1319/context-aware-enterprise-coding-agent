/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // keep unpdf and its bundled pdf.js worker outside the webpack bundle so vercel can load it from node_modules
    serverComponentsExternalPackages: ['unpdf'],
    // trace the package files for the upload function; the bundled worker is loaded dynamically and would be missed
    outputFileTracingIncludes: {
      '/api/upload': ['./node_modules/unpdf/dist/**/*'],
    },
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
