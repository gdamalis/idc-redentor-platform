const {
  buildAdminSecurityHeaders,
  buildServiceWorkerHeaders,
} = require("./securityHeaders");

module.exports = async () => [
  {
    source: "/:path*",
    headers: buildAdminSecurityHeaders(),
  },
  {
    source: "/sw.js",
    headers: buildServiceWorkerHeaders(),
  },
];
