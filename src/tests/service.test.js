const request = require('supertest');
const app = require('../service');
const config = require('../config');
const metrics = require('../metrics');
const version = require('../version.json');

afterEach(() => {
  jest.restoreAllMocks();
});

function getRequestCount() {
  const requests = metrics.buildMetrics().find((m) => m.name === 'http_requests');
  const point = requests?.sum.dataPoints.find((p) => p.attributes.some((a) => a.key === 'method' && a.value.stringValue === 'GET'));
  return point?.asInt ?? 0;
}

test('root returns the welcome message', async () => {
  const res = await request(app).get('/');

  expect(res.status).toBe(200);
  expect(res.body).toEqual({ message: 'welcome to JWT Pizza', version: version.version });
});

test('CORS headers echo the request origin', async () => {
  const res = await request(app).get('/').set('Origin', 'https://pizza.test');

  expect(res.headers['access-control-allow-origin']).toBe('https://pizza.test');
  expect(res.headers['access-control-allow-methods']).toBe('GET, POST, PUT, DELETE');
  expect(res.headers['access-control-allow-headers']).toBe('Content-Type, Authorization');
  expect(res.headers['access-control-allow-credentials']).toBe('true');
});

test('CORS allows any origin when the request has none', async () => {
  const res = await request(app).get('/');

  expect(res.headers['access-control-allow-origin']).toBe('*');
});

test('unknown API paths return 404', async () => {
  const res = await request(app).get('/api/not-a-route');

  expect(res.status).toBe(404);
  expect(res.body).toEqual({ message: 'unknown endpoint' });
});

test('every request is counted in the metrics', async () => {
  const before = getRequestCount();

  await request(app).get('/');

  expect(getRequestCount()).toBe(before + 1);
});

test('every request is sent to the HTTP logger', async () => {
  const originalNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'development';
  const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true });

  try {
    await request(app).get('/');
  } finally {
    process.env.NODE_ENV = originalNodeEnv;
  }

  const httpLogs = fetchMock.mock.calls.filter(([url, options]) => url === config.logging.endpointUrl && JSON.parse(options.body).streams[0].stream.type === 'http');
  expect(httpLogs).toHaveLength(1);
});
