import test from 'node:test';
import assert from 'node:assert/strict';
import { GET, POST } from '../src/app/api/chat/route.js';
const makeRequest = (body) => new Request('https://example.test/api/chat', {method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(body)});
const base = {agent:{providerId:'groq',id:'one',name:'Agent',model:'synthetic-model'}, history:[{speakerId:'USER',speakerName:'You',text:'hi'}]};

test('anonymous and malformed requests cannot use configured server key; supplied key wins', async () => {
  const oldFetch=globalThis.fetch;
  const oldKey=process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY='synthetic-server-key';
  const calls=[];
  globalThis.fetch=async (url, options) => {
    calls.push({url, options});
    return Response.json({choices:[{message:{content:'hello'}}]});
  };
  try {
    const status=await GET();
    assert.deepEqual(await status.json(), {providers:{},keyMode:'bring-your-own-key'});
    assert.equal((await POST(makeRequest(base))).status,400);
    assert.equal((await POST(makeRequest({...base,agent:{...base.agent,providerId:'constructor'},apiKey:'synthetic-user-key'}))).status,400);
    assert.equal((await POST(makeRequest({...base,history:[{text:'x'.repeat(530000)}]}))).status,413);
    assert.equal(calls.length,0);
    const ok=await POST(makeRequest({...base,apiKey:'synthetic-user-key'}));
    assert.equal(ok.status,200);
    assert.deepEqual(await ok.json(),{text:'hello'});
    assert.equal(calls.length,1);
    assert.equal(calls[0].options.headers.Authorization,'Bearer synthetic-user-key');
    assert.equal(calls[0].options.redirect,'manual');
  } finally {
    globalThis.fetch=oldFetch;
    if(oldKey===undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY=oldKey;
  }
});

test('provider failures are generic and never echo upstream private detail', async () => {
  const oldFetch=globalThis.fetch;
  globalThis.fetch=async()=>Response.json({error:{message:'synthetic-secret-from-upstream'}},{status:401});
  try {
    const r=await POST(makeRequest({...base,apiKey:'synthetic-user-key'}));
    assert.equal(r.status,502);
    const body=await r.json();
    assert.match(body.error,/API key rejected/);
    assert.doesNotMatch(body.error,/synthetic-secret/);
  }finally{globalThis.fetch=oldFetch;}
});
