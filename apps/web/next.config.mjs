/** @type {import('next').NextConfig} */
const nextConfig = {
  webpack: (config) => {
    config.resolve.alias.canvas = false;
    config.resolve.alias.encoding = false;
    // The unminified PDF.js bundle declares its own `__webpack_require__`, which
    // collides with the Next.js 14 development wrapper. Alias only the package
    // root; deep imports such as the PDF worker must keep resolving normally.
    config.resolve.alias["pdfjs-dist$"] = "pdfjs-dist/build/pdf.min.mjs";
    
    return config;
  },
};

export default nextConfig;
