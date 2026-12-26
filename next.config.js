/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // keep pdf-parse and its pdf.js/canvas runtime outside the webpack bundle so node can load them at runtime
    serverComponentsExternalPackages: ['pdf-parse', 'pdfjs-dist', '@napi-rs/canvas'],
    // trace the package files for the upload function; its worker and native canvas binding are loaded dynamically
    outputFileTracingIncludes: {
      '/api/upload': [
        './node_modules/pdf-parse/**/*',
        './node_modules/pdfjs-dist/**/*',
        './node_modules/@napi-rs/**/*',
      ],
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
