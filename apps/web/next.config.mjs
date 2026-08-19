/** @type {import('next').NextConfig} */
const nextConfig = {
  webpack: (config) => {
    config.resolve.alias.canvas = false;
    config.resolve.alias.encoding = false;
    
    // Fix for pdfjs-dist Object.defineProperty on undefined error in Next.js 14 Webpack
    config.resolve.alias['pdfjs-dist'] = 'pdfjs-dist/build/pdf.min.mjs';
    
    return config;
  },
};

export default nextConfig;
