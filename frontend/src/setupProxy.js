// Development only: forwards /api/support to the local support API (npm run support:dev).
const { createProxyMiddleware } = require('http-proxy-middleware');

module.exports = function setupProxy(app) {
  app.use('/api/support', createProxyMiddleware({
    target: `http://localhost:${process.env.SUPPORT_API_PORT || 8888}`,
    changeOrigin: false,
    pathRewrite: (p, req) => req.originalUrl,
  }));
};
