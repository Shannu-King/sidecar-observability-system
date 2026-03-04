const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(express.json());

const serviceName = process.env.SERVICE_NAME || 'order-service';
const port = Number(process.env.PORT || 3003);
const logDir = process.env.LOG_DIR || '/var/log/app';
const logFilePath = path.join(logDir, 'app.log');

fs.mkdirSync(logDir, { recursive: true });

const requestCounters = new Map();

function incrementMetric(method, requestPath) {
  const key = `${method}|${requestPath}`;
  requestCounters.set(key, (requestCounters.get(key) || 0) + 1);
}

function writeLog(level, message) {
  const entry = {
    level,
    message,
    timestamp: new Date().toISOString(),
  };
  fs.appendFileSync(logFilePath, `${JSON.stringify(entry)}\n`);
}

app.use((req, res, next) => {
  incrementMetric(req.method, req.path);
  writeLog('info', `${req.method} ${req.path}`);
  next();
});

app.get('/health', (_, res) => {
  res.status(200).json({ status: 'ok', service: serviceName });
});

app.get('/orders', (_, res) => {
  res.status(200).json([
    { id: 5001, amount: 120.5 },
    { id: 5002, amount: 80.0 },
  ]);
});

app.get('/metrics', (_, res) => {
  const lines = [
    '# HELP http_requests_total The total number of HTTP requests.',
    '# TYPE http_requests_total counter',
  ];

  if (requestCounters.size === 0) {
    lines.push('http_requests_total{method="GET",path="/health"} 0');
  } else {
    for (const [key, count] of requestCounters.entries()) {
      const [method, requestPath] = key.split('|');
      lines.push(`http_requests_total{method="${method}",path="${requestPath}"} ${count}`);
    }
  }

  res.setHeader('Content-Type', 'text/plain');
  res.status(200).send(`${lines.join('\n')}\n`);
});

app.get('/', (_, res) => {
  res.status(200).json({ message: `${serviceName} is running` });
});

app.listen(port, () => {
  writeLog('info', `${serviceName} started on port ${port}`);
});
