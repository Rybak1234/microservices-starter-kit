const amqplib = require('amqplib');

const RABBITMQ_URL = process.env.RABBITMQ_URL || 'amqp://rabbitmq:5672';
const EXCHANGE_NAME = 'orders_exchange';
const QUEUE_NAME = 'notifications_queue';

async function start() {
  const maxRetries = 15;
  let conn;
  for (let i = 0; i < maxRetries; i++) {
    try {
      conn = await amqplib.connect(RABBITMQ_URL);
      break;
    } catch {
      console.log(`RabbitMQ not ready, retrying (${i + 1}/${maxRetries})...`);
      await new Promise(r => setTimeout(r, 3000));
    }
  }
  if (!conn) { console.error('Could not connect to RabbitMQ'); process.exit(1); }

  const channel = await conn.createChannel();
  await channel.assertExchange(EXCHANGE_NAME, 'fanout', { durable: true });
  const q = await channel.assertQueue(QUEUE_NAME, { durable: true });
  await channel.bindQueue(q.queue, EXCHANGE_NAME, '');

  console.log('Notifications service listening for events...');

  channel.consume(q.queue, (msg) => {
    if (!msg) return;
    try {
      const payload = JSON.parse(msg.content.toString());
      handleEvent(payload);
      channel.ack(msg);
    } catch (err) {
      console.error('Failed to process message:', err.message);
      channel.nack(msg, false, false);
    }
  });
}

function handleEvent(payload) {
  const { event, data, timestamp } = payload;
  switch (event) {
    case 'order.created':
      console.log(`[NOTIFY] New order ${data.id} for user ${data.userId} — $${data.total} at ${timestamp}`);
      break;
    case 'order.status_changed':
      console.log(`[NOTIFY] Order ${data.orderId} status → ${data.status} at ${timestamp}`);
      break;
    case 'order.deleted':
      console.log(`[NOTIFY] Order ${data.orderId} was cancelled at ${timestamp}`);
      break;
    default:
      console.log(`[NOTIFY] Unknown event: ${event}`, data);
  }
}

start();
