import test from 'node:test';
import assert from 'node:assert/strict';
import { getProvider, requestApiKey, readBoundedJson } from '../src/lib/chat-policy.mjs';

test('provider must be an explicit own entry, not a prototype property', () => {
  const map = { groq: { id: 'groq' } };
  assert.equal(getProvider(map, 'groq').id, 'groq');
  for (const id of ['__proto__', 'constructor', 'toString', null, {}, []]) assert.equal(getProvider(map, id), null);
});

test('never fall back to environment-owned key, normalize only supplied key', () => {
  process.env.GROQ_API_KEY = 'synthetic-site-key';
  try {
    assert.throws(() => requestApiKey(''), { status: 400 });
    assert.equal(requestApiKey(' Bearer synthetic-user-key '), 'synthetic-user-key');
    assert.throws(() => requestApiKey('bad\nkey'), { status: 400 });
    assert.throws(() => requestApiKey('x'.repeat(10001)), { status: 400 });
  } finally { delete process.env.GROQ_API_KEY; }
});

test('bounded valid JSON, invalid JSON, declared and streamed excess', async () => {
  const req = (body, headers = {}) => new Request('https://example.test/api/chat', { method:'POST', body, headers });
  assert.deepEqual(await readBoundedJson(req('{"x":1}'), 16), {x:1});
  await assert.rejects(readBoundedJson(req('{invalid'), 16), {status:400});
  await assert.rejects(readBoundedJson(req('{}', {'content-length':'17'}), 16), {status:413});
  await assert.rejects(readBoundedJson(req('x'.repeat(17)), 16), {status:413});
});
