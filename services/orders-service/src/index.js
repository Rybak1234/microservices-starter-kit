const express = require('express');
const amqplib = require('amqplib');
const Redis = require('ioredis');
const { v4: uuidv4 } = require('uuid');

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3002;
const REDIS_URL = process.env.REDIS_URL || 'redis://redis:6379';
const RABBITMQ_URL = process.env.RABBITMQ_URL || 'amqp://rabbitmq:5672';
const EXCHANGE_NAME = 'orders_exchange';

const redis = new Redis(REDIS_URL);
const orders = new Map();
let channel = null;

async function connectRabbitMQ() {
  const maxRetries = 10;
  for (let i = 0; i < maxRetries; i++) {
    try {
      const conn = await amqplib.connect(RABBITMQ_URL);
      channel = await conn.createChannel();
      await channel.assertExchange(EXCHANGE_NAME, 'fanout', { durable: true });
      console.log('Connected to RabbitMQ');
      return;
    } catch {
      console.log(`RabbitMQ not ready, retrying (${i + 1}/${maxRetries})...`);
      await new Promise(r => setTimeout(r, 3000));
    }
  }
  console.error('Could not connect to RabbitMQ');
}

function publishEvent(event, data) {
  if (!channel) return;
  const message = JSON.stringify({ event, data, timestamp: new Date().toISOString() });
  channel.publish(EXCHANGE_NAME, '', Buffer.from(message));
  console.log(`Published event: ${event}`);
}

// Create order
app.post('/orders', async (req, res) => {
  const { userId, items, total } = req.body;
  if (!userId || !items || !total) {
    return res.status(400).json({ error: 'userId, items, and total are required' });
  }
  const order = {
    id: uuidv4(),
    userId,
    items,
    total,
    status: 'pending',
    createdAt: new Date().toISOString()
  };
  orders.set(order.id, order);
  await redis.del(`user_orders:${userId}`);
  publishEvent('order.created', order);
  res.status(201).json(order);
});

// List orders (optionally filtered by userId)
app.get('/orders', async (req, res) => {
  const { userId } = req.query;
  if (userId) {
    const cached = await redis.get(`user_orders:${userId}`);
    if (cached) return res.json(JSON.parse(cached));
    const userOrders = [...orders.values()].filter(o => o.userId === userId);
    await redis.set(`user_orders:${userId}`, JSON.stringify(userOrders), 'EX', 60);
    return res.json(userOrders);
  }
  res.json([...orders.values()]);
});

// Get order by ID
app.get('/orders/:id', (req, res) => {
  const order = orders.get(req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  res.json(order);
});

// Update order status
app.patch('/orders/:id/status', async (req, res) => {
  const order = orders.get(req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  const { status } = req.body;
  const validStatuses = ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ error: `Status must be one of: ${validStatuses.join(', ')}` });
  }
  order.status = status;
  order.updatedAt = new Date().toISOString();
  orders.set(order.id, order);
  await redis.del(`user_orders:${order.userId}`);
  publishEvent('order.status_changed', { orderId: order.id, status });
  res.json(order);
});

// Delete order
app.delete('/orders/:id', async (req, res) => {
  const order = orders.get(req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  orders.delete(order.id);
  await redis.del(`user_orders:${order.userId}`);
  publishEvent('order.deleted', { orderId: order.id });
  res.status(204).send();
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'orders-service', rabbitmq: !!channel });
});

connectRabbitMQ().then(() => {
  app.listen(PORT, () => console.log(`Orders service running on port ${PORT}`));
});
