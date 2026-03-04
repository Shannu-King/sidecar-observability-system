const express = require('express');

const app = express();
app.use(express.json());

const port = Number(process.env.PORT || 8080);
const lastLogs = [];

function isValidIsoDate(value) {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

app.get('/health', (_, res) => {
  res.status(200).json({ status: 'ok', service: 'log-aggregator' });
});

app.post('/logs', (req, res) => {
  const log = req.body;

  const isValid =
    log &&
    typeof log.level === 'string' &&
    typeof log.message === 'string' &&
    isValidIsoDate(log.timestamp) &&
    typeof log.service_name === 'string' &&
    typeof log.environment === 'string';

  if (!isValid) {
    return res.status(400).json({ error: 'invalid log format' });
  }

  lastLogs.push(log);
  if (lastLogs.length > 10) {
    lastLogs.shift();
  }

  console.log(JSON.stringify(log));
  return res.status(202).json({ status: 'accepted' });
});

app.get('/logs', (_, res) => {
  res.status(200).json(lastLogs);
});

app.listen(port, () => {
  console.log(`log-aggregator listening on ${port}`);
});
