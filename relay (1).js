const http = require('http');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const API_KEY = (process.env.BINANCE_API_KEY || '').trim();
const API_SECRET = (process.env.BINANCE_API_SECRET || '').trim();
const RELAY_TOKEN = (process.env.RELAY_TOKEN || '').trim();

function send(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(obj));
}

async function payTransactions() {
  if (!API_KEY || !API_SECRET) throw new Error('Faltan BINANCE_API_KEY y BINANCE_API_SECRET en el relay.');
  const now = Date.now();
  const params = new URLSearchParams({
    timestamp: String(now),
    recvWindow: '10000',
    startTime: String(now - 7 * 24 * 60 * 60 * 1000),
    endTime: String(now),
    limit: '100'
  });
  const qs = params.toString();
  const signature = crypto.createHmac('sha256', API_SECRET).update(qs).digest('hex');
  const res = await fetch('https://api.binance.com/sapi/v1/pay/transactions?' + qs + '&signature=' + signature, {
    headers: { 'X-MBX-APIKEY': API_KEY }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) {
    const err = new Error(data.message || data.msg || 'Binance no respondió.');
    err.status = res.status || 502;
    throw err;
  }
  return data;
}

const server = http.createServer(async (req, res) => {
  if (req.url === '/health') return send(res, 200, { ok: true });
  if (req.url !== '/pay-transactions' || req.method !== 'POST') return send(res, 404, { error: 'Ruta no encontrada.' });
  if (!RELAY_TOKEN || req.headers['x-relay-token'] !== RELAY_TOKEN) return send(res, 401, { error: 'Token del relay incorrecto.' });
  try {
    const data = await payTransactions();
    return send(res, 200, data);
  } catch (e) {
    return send(res, e.status || 502, { success: false, message: e.message });
  }
});

server.listen(PORT, () => console.log('Relay Binance listo en puerto ' + PORT));
