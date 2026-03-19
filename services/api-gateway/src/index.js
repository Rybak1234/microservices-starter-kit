const express = require("express");
const { createProxyMiddleware } = require("http-proxy-middleware");
const { rateLimiter } = require("./middleware/rateLimiter");
const { logger } = require("./middleware/logger");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(logger);
app.use("/api", rateLimiter);

// Health check
app.get("/health", async (req, res) => {
  const checks = {};
  const services = [
    { name: "users", url: process.env.USERS_SERVICE_URL },
    { name: "orders", url: process.env.ORDERS_SERVICE_URL },
  ];
  for (const svc of services) {
    try {
      const r = await fetch(`${svc.url}/health`);
      checks[svc.name] = r.ok ? "healthy" : "unhealthy";
    } catch {
      checks[svc.name] = "unreachable";
    }
  }
  res.json({ gateway: "healthy", services: checks });
});

// Proxy to Users Service
app.use(
  "/api/users",
  createProxyMiddleware({
    target: process.env.USERS_SERVICE_URL || "http://localhost:3001",
    changeOrigin: true,
    pathRewrite: { "^/api/users": "/users" },
  })
);

// Proxy to Orders Service
app.use(
  "/api/orders",
  createProxyMiddleware({
    target: process.env.ORDERS_SERVICE_URL || "http://localhost:3002",
    changeOrigin: true,
    pathRewrite: { "^/api/orders": "/orders" },
  })
);

app.listen(PORT, () => console.log(`API Gateway on :${PORT}`));
