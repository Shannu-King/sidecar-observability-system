const express = require('express');

const serviceName = process.env.SERVICE_NAME || 'unknown-service';
const environment = process.env.ENVIRONMENT || 'development';
const appMetricsUrl = process.env.APP_METRICS_URL || 'http://localhost:3001/metrics';
const scrapeIntervalMs = Number(process.env.SCRAPE_INTERVAL_MS || 15000);
const port = Number(process.env.METRICS_PORT || 9101);

const app = express();
let cachedMetrics = '# Sidecar has not scraped metrics yet\n';
let lastScrapeStatus = 'never';

function enrichMetricLine(line) {
  if (!line || line.startsWith('#')) {
    return line;
  }

  const withoutComment = line.trim();
  const firstSpace = withoutComment.indexOf(' ');
  if (firstSpace === -1) {
    return line;
  }

  const metricPart = withoutComment.slice(0, firstSpace);
  const valuePart = withoutComment.slice(firstSpace + 1);

  const labelSuffix = `service_name=\"${serviceName}\",environment=\"${environment}\"`;

  if (metricPart.includes('{')) {
    const closeIndex = metricPart.lastIndexOf('}');
    if (closeIndex === -1) {
      return line;
    }
    const base = metricPart.slice(0, closeIndex);
    const enrichedMetric = `${base},${labelSuffix}}`;
    return `${enrichedMetric} ${valuePart}`;
  }

  return `${metricPart}{${labelSuffix}} ${valuePart}`;
}

async function scrapeMetrics() {
  try {
    const response = await fetch(appMetricsUrl);
    if (!response.ok) {
      lastScrapeStatus = `failed:${response.status}`;
      return;
    }

    const text = await response.text();
    const enriched = text
      .split('\n')
      .map(enrichMetricLine)
      .join('\n');

    cachedMetrics = enriched.endsWith('\n') ? enriched : `${enriched}\n`;
    lastScrapeStatus = 'ok';
  } catch (_) {
    lastScrapeStatus = 'failed:network';
  }
}

app.get('/health', (_, res) => {
  res.status(200).json({
    status: 'ok',
    service: `${serviceName}-metrics-sidecar`,
    last_scrape_status: lastScrapeStatus,
  });
});

app.get('/metrics', (_, res) => {
  res.setHeader('Content-Type', 'text/plain');
  res.status(200).send(cachedMetrics);
});

app.listen(port, async () => {
  await scrapeMetrics();
  setInterval(scrapeMetrics, scrapeIntervalMs);
});
