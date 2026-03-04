const fs = require('fs');
const path = require('path');
const express = require('express');

const serviceName = process.env.SERVICE_NAME || 'unknown-service';
const environment = process.env.ENVIRONMENT || 'development';
const aggregatorUrl = process.env.LOG_AGGREGATOR_URL || 'http://log-aggregator:8080/logs';
const logFilePath = process.env.LOG_FILE_PATH || '/var/log/app/app.log';
const healthPort = Number(process.env.SIDECAR_HEALTH_PORT || 9100);

const app = express();
let forwardedCount = 0;
let errorCount = 0;
let isWatching = false;

app.get('/health', (_, res) => {
  res.status(200).json({
    status: 'ok',
    service: `${serviceName}-logging-sidecar`,
    watching: isWatching,
    forwarded_count: forwardedCount,
    error_count: errorCount,
  });
});

app.listen(healthPort, () => {
  startTail();
});

function startTail() {
  const logDir = path.dirname(logFilePath);
  fs.mkdirSync(logDir, { recursive: true });

  if (!fs.existsSync(logFilePath)) {
    fs.writeFileSync(logFilePath, '');
  }

  let offset = 0;

  const processNewLines = async () => {
    try {
      const data = fs.readFileSync(logFilePath, 'utf8');
      if (data.length < offset) {
        offset = 0;
      }
      const chunk = data.slice(offset);
      if (!chunk) {
        return;
      }

      const lines = chunk.split('\n');
      const endsWithNewline = chunk.endsWith('\n');
      const completeLines = endsWithNewline ? lines : lines.slice(0, -1);

      for (const line of completeLines) {
        const trimmed = line.trim();
        if (!trimmed) {
          continue;
        }
        try {
          const parsed = JSON.parse(trimmed);
          const enriched = {
            ...parsed,
            service_name: serviceName,
            environment,
          };

          const response = await fetch(aggregatorUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(enriched),
          });

          if (!response.ok) {
            errorCount += 1;
          } else {
            forwardedCount += 1;
          }
        } catch (_) {
          errorCount += 1;
        }
      }

      offset += completeLines.join('\n').length;
      if (completeLines.length > 0 && endsWithNewline) {
        offset += 1;
      }
    } catch (_) {
      errorCount += 1;
    }
  };

  setInterval(processNewLines, 2000);
  isWatching = true;
}
