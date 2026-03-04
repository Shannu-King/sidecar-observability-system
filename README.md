# Sidecar Pattern: Centralized Logging and Metrics (Docker Compose)

This project implements a multi-service system using the **sidecar pattern** for observability:

- `user-service`, `product-service`, `order-service` (application services)
- One **logging sidecar** per app service
- One **metrics sidecar** per app service
- One **mock log-aggregator** service

## Features

- App services write structured JSON logs to `/var/log/app/app.log`
- Logging sidecars tail shared log files, enrich logs (`service_name`, `environment`), and POST to aggregator
- App services expose Prometheus-format `/metrics`
- Metrics sidecars scrape app `/metrics`, add labels (`service_name`, `environment`), and re-expose `/metrics`
- All services have Docker health checks

## Project Structure

```
.
├── docker-compose.yml
├── .env.example
├── README.md
├── user-service/
├── product-service/
├── order-service/
├── logging-sidecar/
├── metrics-sidecar/
└── log-aggregator/
```

## Prerequisites

- Docker
- Docker Compose (v2)

## Run

1. Optional: create `.env` from `.env.example`

```bash
cp .env.example .env
```

2. Build and start:

```bash
docker compose up -d --build
```

3. Check health:

```bash
docker compose ps
```

All services should become healthy.

## Endpoints

### App services

- User: `http://localhost:3001`
- Product: `http://localhost:3002`
- Order: `http://localhost:3003`

Health endpoints:

- `GET /health`

Metrics endpoints:

- `GET /metrics` (Prometheus text/plain)

### Metrics sidecars

- User sidecar metrics: `http://localhost:9101/metrics`
- Product sidecar metrics: `http://localhost:9102/metrics`
- Order sidecar metrics: `http://localhost:9103/metrics`

### Log aggregator

- Health: `GET http://localhost:8080/health`
- Receive logs: `POST http://localhost:8080/logs`
- Last 10 logs: `GET http://localhost:8080/logs`

## Verification Commands

Generate traffic (which creates logs and metric increments):

```bash
curl http://localhost:3001/health
curl http://localhost:3001/users
curl http://localhost:3002/products
curl http://localhost:3003/orders
```

Check raw app metrics:

```bash
curl http://localhost:3001/metrics
curl http://localhost:3002/metrics
curl http://localhost:3003/metrics
```

Check enriched sidecar metrics:

```bash
curl http://localhost:9101/metrics
curl http://localhost:9102/metrics
curl http://localhost:9103/metrics
```

Check aggregated logs:

```bash
curl http://localhost:8080/logs
```

You should see log objects containing:

- `level`
- `message`
- `timestamp`
- `service_name`
- `environment`

## Notes on Requirements

- Shared named volumes are configured per service pair:
  - `user_service_logs`
  - `product_service_logs`
  - `order_service_logs`
- App containers mount `/var/log/app` read-write
- Logging sidecars mount `/var/log/app` as read-only
- Sidecars wait on healthy app services via `depends_on` with `condition: service_healthy`
- Application code does **not** forward logs/metrics to external systems; sidecars handle that

## Stop

```bash
docker compose down
```
