import test from 'node:test';
import assert from 'node:assert/strict';
import { createContact } from '../api/contact.mjs';

const env = { CONTACT_FROM: 'portfolio@example.org', RESEND_API_KEY: 'test-only' };
const fields = { name:'Élodie', email:'a+b@example.org', message:'Bonjour\nMerci !', website:'', requestId:crypto.randomUUID() };
function request(data = fields, headers = {}) {
  return new Request('https://example.org/api/contact', {
    method:'POST', headers:{ 'Content-Type':'application/json', 'x-vercel-forwarded-for':'192.0.2.1', ...headers },
    body:typeof data === 'string' ? data : JSON.stringify(data)
  });
}
const success = async () => Response.json({ id:'mock-id' });

test('destination fixe, réponse au visiteur, texte brut et identifiant stable', async () => {
  const calls = [];
  const handle = createContact({ env, send:async (...args)=>{ calls.push(args); return success(); } });
  for (let i=0;i<2;i++) {
    const res = await handle(request());
    assert.equal(res.status,200);
    assert.deepEqual(await res.json(),{code:'accepted'});
  }
  assert.equal(calls.length,2);
  for (const [url, options] of calls) {
    assert.equal(url,'https://api.resend.com/emails');
    const mail=JSON.parse(options.body);
    assert.deepEqual(mail.to,['enzo.aurouet@enzoaurouet.fr']);
    assert.equal(mail.reply_to,fields.email);
    assert.equal(mail.from,env.CONTACT_FROM);
    assert(mail.text.includes(fields.message));
    assert(!mail.html);
    assert.equal(options.headers['Idempotency-Key'],'portfolio/'+fields.requestId);
  }
});

test('refus avant envoi des données invalides, piège, taille et requêtes externes',async()=>{
  let calls=0;
  const cases=[
    [new Request('https://example.org/api/contact'),405],
    [request(fields,{'content-type':'text/plain'}),415],
    [request(fields,{origin:'https://other.example.org'}),403],
    [request('{'),400],[request(null),400],[request('x'.repeat(24577)),413],
    [request(fields,{'content-length':'32768'}),413],
    ...[{name:' '},{name:'x'.repeat(101)},{message:' '},{message:'x'.repeat(4001)},
      {email:'one@example.org\r\nBcc: other@example.org'},{email:'a@b'},{email:'a@b..com'},
      {name:'a\nb'},{message:42},{website:'spam'},{requestId:'bad'},{to:'other@example.org'}]
      .map(change=>[request({...fields,...change}),400])
  ];
  for (const [req,status] of cases) {
    const handle=createContact({env,send:async()=>{calls++;return success()}});
    assert.equal((await handle(req)).status,status);
  }
  assert.equal(calls,0);
});

test('absence de configuration et échecs du fournisseur sans fuite',async()=>{
  let calls=0;
  const unavailable=createContact({env:{},send:async()=>{calls++;return success()}});
  assert.equal((await unavailable(request())).status,503);
  assert.equal(calls,0);
  for(const send of [
    async()=>Response.json({error:'private'},{status:403}),
    async()=>Response.json({error:'private',id:'mock-id'}),
    async()=>Response.json({}),async()=>new Response('invalid'),
    async()=>{throw new Error('private')}
  ]) {
    const res=await createContact({env,send})(request());
    assert.equal(res.status,502);
    assert.deepEqual(await res.json(),{code:'provider'});
  }
});

test('interruption en cas de délai dépassé',async()=>{
  const send=async(_,options)=>{
    await new Promise(resolve=>setTimeout(resolve,25));
    options.signal.throwIfAborted();
    return success();
  };
  const res=await createContact({env,send,timeoutMs:5})(request());
  assert.equal(res.status,504);
});

test('cinq tentatives par adresse, puis expiration',async()=>{
  let time=0;
  const handle=createContact({env,send:success,now:()=>time});
  for(let i=0;i<5;i++) assert.equal((await handle(request())).status,200);
  const blocked=await handle(request());
  assert.equal(blocked.status,429);
  assert.equal(blocked.headers.get('retry-after'),'600');
  assert.equal((await handle(request(fields,{'x-vercel-forwarded-for':'192.0.2.2'}))).status,200);
  time=600000;
  assert.equal((await handle(request())).status,200);
});
