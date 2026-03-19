# Microservices Starter Kit

Base reutilizable para iniciar sistemas distribuidos con buenas prácticas de arquitectura.

## Tech Stack

- **API Gateway:** Node.js + Express
- **Servicios:** Node.js + Express (estructura por capas)
- **Mensajería:** RabbitMQ (AMQP)
- **Cache:** Redis
- **Contenedores:** Docker + Docker Compose
- **CI:** GitHub Actions

## Arquitectura

```
┌──────────────┐     ┌──────────────┐     ┌──────────────────┐
│   API        │────▶│   Users      │────▶│  Redis (cache)   │
│   Gateway    │     │   Service    │     └──────────────────┘
│   :3000      │     │   :3001      │
│              │────▶├──────────────┤     ┌──────────────────┐
│  (auth,      │     │   Orders     │────▶│  RabbitMQ        │
│   routing,   │     │   Service    │     │  (mensajería)    │
│   rate-limit)│     │   :3002      │     └──────────────────┘
│              │     ├──────────────┤            │
│              │     │ Notifications│◀───────────┘
│              │     │   Service    │
│              │     │   :3003      │
└──────────────┘     └──────────────┘
```

## Comenzar

```bash
docker-compose up -d
```

## Sin Docker

```bash
cd services/api-gateway && npm install && npm run dev
cd services/users-service && npm install && npm run dev
cd services/orders-service && npm install && npm run dev
cd services/notifications-service && npm install && npm run dev
```

## Endpoints (vía Gateway :3000)

| Ruta | Servicio |
|------|----------|
| `/api/users/*` | Users Service |
| `/api/orders/*` | Orders Service |
| `/health` | Health check agregado |
