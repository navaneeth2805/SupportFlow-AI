const origin = process.env.API_ORIGIN || 'http://127.0.0.1:4310';
export default {
  poweredByHeader: false,
  devIndicators: false,
  experimental: { cpus: 1, webpackBuildWorker: false },
  async rewrites() {
    return [{source:'/api/:path*',destination:origin+'/api/:path*'}];
  }
};
