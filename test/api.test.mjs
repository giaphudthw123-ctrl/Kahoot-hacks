import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMessages, createApiProvider } from '../src/providers/api.mjs';
import { question } from './helpers.mjs';

const config = { endpoint: 'https://example.test/v1', model: 'test-model', apiKey: 'test-placeholder' };
const completion = answer => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answer) } }] }));

test('FR-03: request contains only quiz data; redirects disabled; structured answer validated', async () => {
  let request;
  const provider = createApiProvider({ ...config, fetchImpl: async (url, options) => {
    request = { url, options }; return completion({ ids: ['B'] });
  } });
  const q = question(); q.pin = 'not-for-provider'; q.nickname = 'private-name';
  assert.deepEqual(await provider(q), { ids: ['B'] });
  assert.equal(request.url, 'https://example.test/v1/chat/completions');
  assert.equal(request.options.redirect, 'error');
  assert.equal(request.options.body.includes('not-for-provider'), false);
  assert.equal(request.options.body.includes('private-name'), false);
  assert.equal(request.options.body.includes('session-1'), false);
  assert.equal(request.options.body.includes(config.apiKey), false);
});

test('FR-03: prompts distinguish answer formats and preserve multiple selection limits', () => {
  const text = buildMessages(question({ kind: 'text' }));
  assert.match(text[0].content, /\{"text":"answer"\}/);
  const multi = buildMessages(question({ kind: 'multiple', minSelections: 2 }));
  assert.equal(JSON.parse(multi[1].content).minSelections, 2);
});

test('AC-04: do not interpret prose, markdown or unknown IDs as an answer', async () => {
  for (const content of ['B', '```json\n{"ids":["B"]}\n```', '{"ids":["Z"]}']) {
    const provider = createApiProvider({ ...config, fetchImpl: async () => new Response(JSON.stringify({
      choices: [{ message: { content } }],
    })) });
    await assert.rejects(provider(question()), error =>
      ['invalid-answer', 'request-or-format-error'].includes(error.code));
  }
});

test('AC-12: reject insecure or credential-bearing endpoint config', () => {
  for (const endpoint of ['http://example.test/v1', 'https://user:secret@example.test/v1',
    'https://example.test/v1?key=secret', 'not-a-url']) {
    assert.throws(() => createApiProvider({ ...config, endpoint }), /invalid-endpoint/);
  }
});

test('AC-12: raw network errors never escape', async () => {
  const provider = createApiProvider({ ...config, fetchImpl: async () => {
    throw new Error('raw-secret-and-request-body');
  } });
  await assert.rejects(provider(question()), error => {
    assert.equal(error.message.includes('raw-secret'), false);
    return error.code === 'request-or-format-error';
  });
});

test('FR-03: HTTP errors and oversized responses return safe error codes', async () => {
  const blocked = createApiProvider({ ...config, fetchImpl: async () => new Response('blocked', { status: 403 }) });
  await assert.rejects(blocked(question()), { code: 'http-403' });
  const oversized = createApiProvider({ ...config, fetchImpl: async () => new Response('x'.repeat(65537)) });
  await assert.rejects(oversized(question()), { code: 'response-too-large' });
});

test('AC-07: already aborted request never calls fetch', async () => {
  let calls = 0;
  const provider = createApiProvider({ ...config, fetchImpl: async () => { calls++; return completion({ ids: ['B'] }); } });
  await assert.rejects(provider(question(), { signal: AbortSignal.abort() }), { code: 'cancelled' });
  assert.equal(calls, 0);
});
test('0.1.1: a provider quota error inside HTTP 200 is recognized without exposing the body', async () => {
  const provider = createApiProvider({ ...config, fetchImpl: async () => new Response(JSON.stringify({ error: { code: 'insufficient_quota', message: 'private body' } })) });
  await assert.rejects(provider(question()), error => error.code === 'quota-exceeded' && !error.message.includes('private body'));
});

const sse = pieces => new Response(new ReadableStream({ start(controller) {
  for (const piece of pieces) controller.enqueue(typeof piece === 'string' ? new TextEncoder().encode(piece) : piece);
  controller.close();
} }), { headers:{'content-type':'text/event-stream'} });

test('0.1.3: hmg-style Bearer keys and stream:true follow the documented OpenAI-compatible request', async () => {
  let sent;
  const provider=createApiProvider({...config,apiKey:' hmg-test-only-placeholder ',fetchImpl:async (_url,options)=>{sent=options;return sse([
    ': keepalive\n\ndata: {"choices":[{"index":0,"delta":{"reasoning_content":"ignore this reasoning"}}]}\n\n',
    'data: {"choices":[{"index":0,"delta":{"content":"{\\"ids\\":["}}]}\n\n',
    'data: {"choices":[{"index":0,"delta":{"content":"\\"B\\"]}"},"finish_reason":"stop"}]}\n\n',
  ]);}});
  assert.deepEqual(await provider(question()),{ids:['B']});
  assert.equal(JSON.parse(sent.body).stream,true);
  assert.equal(sent.headers.Authorization,'Bearer hmg-test-only-placeholder');
});
test('0.1.3: SSE preserves UTF-8 characters split between transport chunks and CRLF events', async () => {
  const payload=new TextEncoder().encode('data: '+JSON.stringify({choices:[{delta:{content:JSON.stringify({text:'Hà Nội'})}}]})+'\r\n\r\ndata: [DONE]\r\n\r\n');
  const provider=createApiProvider({...config,fetchImpl:async()=>sse([...payload].map(byte=>new Uint8Array([byte])))});
  assert.deepEqual(await provider(question({kind:'text'})),{text:'Hà Nội'});
});
test('0.1.3: truncated, malformed or oversized SSE is not accepted as an answer', async () => {
  for(const [parts,code] of [
    [['data: {"choices":[{"delta":{"content":"{\\"ids\\":[\\"B\\"]}"}}]}\n\n'],'invalid-response'],
    [['data: not-json\n\n'],'request-or-format-error'],
    [['x'.repeat(65537)],'response-too-large'],
  ]){
    const provider=createApiProvider({...config,fetchImpl:async()=>sse(parts)});
    await assert.rejects(provider(question()),{code});
  }
});
test('0.1.3: error classification never exposes provider bodies or credentials', async () => {
  for(const [status,body,headers,code] of [
    [403,'<html>private error body</html>',{'content-type':'text/html'},'http-403-html'],
    [403,JSON.stringify({error:{code:'model_not_allowed',message:'private error body'}}),{'content-type':'application/json'},'model-access-denied'],
    [403,JSON.stringify({error:{code:'invalid_api_key',message:'private error body'}}),{'content-type':'application/json'},'invalid-api-key'],
    [429,JSON.stringify({error:{code:'insufficient_quota',message:'private error body'}}),{'content-type':'application/json'},'quota-exceeded'],
    [403,'private error body',{},'http-403'],
  ]){
    const provider=createApiProvider({...config,fetchImpl:async()=>new Response(body,{status,headers})});
    await assert.rejects(provider(question()),error=>error.code===code&&!error.message.includes('private error body'));
  }
});
test('0.1.3: a quota error inside SSE is classified and a blocked request is never retried', async () => {
  let requests=0;
  const provider=createApiProvider({...config,fetchImpl:async()=>{requests++;return sse(['data: {"error":{"code":"insufficient_quota"}}\n\n']);}});
  await assert.rejects(provider(question()),{code:'quota-exceeded'});assert.equal(requests,1);
});

test('0.1.7: HMS defaults are OpenAI-compatible and no request may exceed the 15 second cap',async()=>{
 const {DEFAULT_API_ENDPOINT,DEFAULT_API_MODEL,API_TIMEOUT_MS}=await import('../src/providers/api.mjs');
 assert.equal(DEFAULT_API_ENDPOINT,'https://100milionseek.top/v1');assert.equal(DEFAULT_API_MODEL,'deepseek-v4.1-flash-free');assert.equal(API_TIMEOUT_MS,15000);
 assert.throws(()=>createApiProvider({...config,timeoutMs:15001}),/invalid-config/);
 const phases=[];
 const provider=createApiProvider({...config,timeoutMs:20,onProgress:event=>phases.push(event.phase),fetchImpl:async(_url,{signal})=>new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}))});
 const alive=setTimeout(()=>{},1000);
 try {await assert.rejects(provider(question()),{code:'request-timeout'});} finally {clearTimeout(alive);}
 assert.deepEqual(phases,['connecting']);
});
test('0.1.7: hms Bearer key, free model, progress and usage-only streaming chunks work without leaking data',async()=>{
 const phases=[];let sent;
 const provider=createApiProvider({endpoint:'https://100milionseek.top/v1',model:'deepseek-v4.1-flash-free',apiKey:'hms-test-only-placeholder',onProgress:event=>phases.push(event),fetchImpl:async(url,options)=>{
  sent={url,options};return sse(['data: {"choices":[]}\n\n','data: {"choices":[{"delta":{"content":"{\\"ids\\":[\\"B\\"]}"},"finish_reason":"stop"}]}\n\n']);
 }});
 assert.deepEqual(await provider(question()),{ids:['B']});
 assert.equal(sent.url,'https://100milionseek.top/v1/chat/completions');assert.equal(JSON.parse(sent.options.body).model,'deepseek-v4.1-flash-free');assert.equal(sent.options.headers.Authorization,'Bearer hms-test-only-placeholder');
 assert.deepEqual(phases.map(event=>event.phase),['connecting','waiting-content','receiving','complete']);
 assert.equal(JSON.stringify(phases).includes('hms-test-only-placeholder'),false);
});
test('0.1.7: upstream_busy is a transient service error, not an invalid key',async()=>{
 const provider=createApiProvider({...config,fetchImpl:async()=>new Response(JSON.stringify({error:{code:'upstream_busy',message:'private diagnostic'}}),{status:503})});
 await assert.rejects(provider(question()),error=>error.code==='service-busy'&&!error.message.includes('private'));
 const broken=createApiProvider({...config,fetchImpl:async()=>{throw new TypeError('private network detail');}});
 await assert.rejects(broken(question()),{code:'connection-error'});
});

test('image question sends only trusted Kahoot image bytes as multimodal content', async () => {
  const requests = [];
  const provider = createApiProvider({ ...config, fetchImpl: async (url, options) => {
    requests.push({ url, options });
    if (requests.length === 1) return new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/png' } });
    return completion({ ids: ['B'] });
  } });
  const imageUrl = 'https://media.kahoot.it/image.png';
  assert.deepEqual(await provider(question({ imageUrl })), { ids: ['B'] });
  assert.equal(requests[0].url, imageUrl);
  assert.equal(requests[0].options.headers, undefined);
  assert.equal(requests[0].options.redirect, 'error');
  const { messages } = JSON.parse(requests[1].options.body);
  assert.equal(messages[1].content[0].type, 'text');
  assert.deepEqual(messages[1].content[1], { type: 'image_url', image_url: { url: 'data:image/png;base64,AQID' } });
  await assert.rejects(provider(question({ imageUrl: 'https://media.kahoot.it.example.test/image.png' })), /image-unavailable/);
  assert.equal(requests.length, 2);
});
