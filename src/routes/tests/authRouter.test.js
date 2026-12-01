const request = require('supertest');
const app = require('../../service');
const metrics = require('../../metrics');

const testUser = { name: 'pizza diner', email: 'reg@test.com', password: 'a' };
let testUserAuthToken;
let testUserId;

beforeAll(async () => {
  testUser.email = Math.random().toString(36).substring(2, 12) + '@test.com';
  const registerRes = await request(app).post('/api/auth').send(testUser);
  testUserAuthToken = registerRes.body.token;
  testUserId = registerRes.body.user.id;
  expectValidJwt(testUserAuthToken);
});

afterEach(() => {
  jest.restoreAllMocks();
});

test('login', async () => {
  const authAttempt = jest.spyOn(metrics, 'authAttempt');
  const userActive = jest.spyOn(metrics, 'userActive');

  const loginRes = await request(app).put('/api/auth').send(testUser);
  expect(loginRes.status).toBe(200);
  expect(authAttempt).toHaveBeenCalledWith(true);
  expect(userActive).toHaveBeenCalledWith(loginRes.body.user.id);
  expectValidJwt(loginRes.body.token);

  const expectedUser = { ...testUser, roles: [{ role: 'diner' }] };
  delete expectedUser.password;
  expect(loginRes.body.user).toMatchObject(expectedUser);
});

test('registration requires a name, email, and password', async () => {
  const registerRes = await request(app).post('/api/auth').send({
    name: 'pizza diner',
    email: 'missing-password@test.com',
  });

  expect(registerRes.status).toBe(400);
  expect(registerRes.body).toEqual({ message: 'name, email, and password are required' });
});

test('registration rejects a missing name or email', async () => {
  const missingName = await request(app).post('/api/auth').send({ email: 'missing-name@test.com', password: 'a' });
  const missingEmail = await request(app).post('/api/auth').send({ name: 'pizza diner', password: 'a' });

  expect(missingName.status).toBe(400);
  expect(missingEmail.status).toBe(400);
});

test('login rejects an incorrect password', async () => {
  const authAttempt = jest.spyOn(metrics, 'authAttempt');
  const loginRes = await request(app).put('/api/auth').send({
    email: testUser.email,
    password: 'incorrect-password',
  });

  expect(loginRes.status).toBe(404);
  expect(loginRes.body.message).toBe('unknown user');
  expect(authAttempt).toHaveBeenCalledWith(false);
});

test('logout rejects an invalid authorization token', async () => {
  const logoutRes = await request(app).delete('/api/auth').set('Authorization', 'Bearer invalid-token');

  expect(logoutRes.status).toBe(401);
  expect(logoutRes.body).toEqual({ message: 'unauthorized' });
});

test('logout succeeds with a valid authorization token', async () => {
  const userLoggedOut = jest.spyOn(metrics, 'userLoggedOut');
  const userActive = jest.spyOn(metrics, 'userActive');
  const logoutRes = await request(app).delete('/api/auth').set('Authorization', `Bearer ${testUserAuthToken}`);

  expect(logoutRes.status).toBe(200);
  expect(logoutRes.body).toEqual({ message: 'logout successful' });
  // The authenticated request itself marks the user active before logout removes them.
  expect(userActive).toHaveBeenCalledWith(testUserId);
  expect(userLoggedOut).toHaveBeenCalledWith(testUserId);
});

test('a token cannot be used after logout', async () => {
  const user = { name: 'logout check', email: Math.random().toString(36).substring(2, 12) + '@test.com', password: 'a' };
  const registerRes = await request(app).post('/api/auth').send(user);
  const token = registerRes.body.token;

  const firstLogout = await request(app).delete('/api/auth').set('Authorization', `Bearer ${token}`);
  const reusedToken = await request(app).delete('/api/auth').set('Authorization', `Bearer ${token}`);

  expect(firstLogout.status).toBe(200);
  expect(reusedToken.status).toBe(401);
  expect(reusedToken.body).toEqual({ message: 'unauthorized' });
});

function expectValidJwt(potentialJwt) {
  expect(potentialJwt).toMatch(/^[a-zA-Z0-9\-_]*\.[a-zA-Z0-9\-_]*\.[a-zA-Z0-9\-_]*$/);
}