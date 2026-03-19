const express = require("express");
const { v4: uuid } = require("uuid");
const Redis = require("ioredis");

const app = express();
const PORT = process.env.PORT || 3001;
const redis = new Redis(process.env.REDIS_URL || "redis://localhost:6379");

app.use(express.json());

// In-memory store (replace with DB in production)
const users = new Map();

app.get("/health", (req, res) => res.json({ service: "users", status: "healthy" }));

app.get("/users", (req, res) => {
  res.json(Array.from(users.values()));
});

app.get("/users/:id", async (req, res) => {
  const cached = await redis.get(`user:${req.params.id}`);
  if (cached) return res.json(JSON.parse(cached));

  const user = users.get(req.params.id);
  if (!user) return res.status(404).json({ error: "User not found" });

  await redis.set(`user:${req.params.id}`, JSON.stringify(user), "EX", 300);
  res.json(user);
});

app.post("/users", (req, res) => {
  const user = { id: uuid(), ...req.body, createdAt: new Date().toISOString() };
  users.set(user.id, user);
  res.status(201).json(user);
});

app.put("/users/:id", async (req, res) => {
  const user = users.get(req.params.id);
  if (!user) return res.status(404).json({ error: "User not found" });
  Object.assign(user, req.body);
  users.set(user.id, user);
  await redis.del(`user:${user.id}`);
  res.json(user);
});

app.delete("/users/:id", async (req, res) => {
  users.delete(req.params.id);
  await redis.del(`user:${req.params.id}`);
  res.json({ ok: true });
});

app.listen(PORT, () => console.log(`Users Service on :${PORT}`));
