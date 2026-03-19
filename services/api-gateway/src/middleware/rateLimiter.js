const Redis = require("ioredis");
const redis = new Redis(process.env.REDIS_URL || "redis://localhost:6379");

const WINDOW_MS = 60000;
const MAX_REQUESTS = 100;

async function rateLimiter(req, res, next) {
  const key = `rl:${req.ip}`;
  try {
    const current = await redis.incr(key);
    if (current === 1) await redis.pexpire(key, WINDOW_MS);
    if (current > MAX_REQUESTS) {
      return res.status(429).json({ error: "Rate limit exceeded" });
    }
  } catch {
    // If Redis is down, allow request
  }
  next();
}

module.exports = { rateLimiter };
