import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword, signSessionToken, verifySessionToken } from './auth';

test('scrypt password hashing verifies matching password and rejects wrong password', () => {
  const hash = hashPassword('secret123');
  assert.equal(verifyPassword('secret123', hash), true);
  assert.equal(verifyPassword('wrongpass', hash), false);
  assert.equal(verifyPassword('secret123', 'malformed'), false);
});

test('JWT session token signs, verifies, and rejects tampering or expiration', () => {
  const secret = 'test-signing-secret-1234567890';
  const token = signSessionToken('u_1', 'alice@example.com', 3600, secret);
  const payload = verifySessionToken(token, secret);
  assert.ok(payload);
  assert.equal(payload.sub, 'u_1');
  assert.equal(payload.email, 'alice@example.com');

  // Tampered payload rejected
  const parts = token.split('.');
  const tampered = `${parts[0]}.${parts[1]}x.${parts[2]}`;
  assert.equal(verifySessionToken(tampered, secret), null);

  // Expired token rejected
  assert.equal(verifySessionToken(token, secret, payload.exp + 10), null);
});
