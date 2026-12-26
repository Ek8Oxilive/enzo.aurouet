import { isIP } from 'node:net';

const recipient = 'enzo.aurouet@enzoaurouet.fr';
const maxBytes = 24 * 1024;
const windowMs = 10 * 60 * 1000;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

function validEmail(value) {
  if (typeof value !== 'string' || value.length > 254) return false;
  const [user, domain, extra] = value.split('@');
  return extra === undefined && user.length <= 64 && !user.includes('..') &&
    /^[a-z0-9!#$%&'*+/=?^_`{|}~.-]+$/i.test(user) && !user.startsWith('.') && !user.endsWith('.') &&
    !!domain && domain.includes('.') && domain.split('.').every(label =>
      /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label));
}

function reply(status, code, headers = {}) {
  return Response.json({ code }, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

// Stream the body so the bound also applies when Content-Length is missing.
async function readBody(request) {
  if (Number(request.headers.get('content-length')) > maxBytes) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0, text = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  return { data: JSON.parse(text + decoder.decode()) };
}

// Per warm instance only. Inject a fake transport and clock in offline tests.
export function createContact({ env, send, now = Date.now, timeoutMs = 8000 }) {
  const attempts = new Map();
  return async function contact(request) {
    if (request.method !== 'POST') return reply(405, 'method', { Allow: 'POST' });
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return reply(415, 'format');
    }
    const origin = request.headers.get('origin');
    if (origin && origin !== new URL(request.url).origin) return reply(403, 'forbidden');

    const ip = request.headers.get('x-vercel-forwarded-for') || request.headers.get('x-forwarded-for');
    const key = isIP(ip) ? ip : 'unknown';
    const time = now();
    for (const [address, entry] of attempts) {
      if (entry.until <= time) attempts.delete(address);
    }
    const bucket = attempts.get(key) || { count: 0, until: time + windowMs };
    if (bucket.count >= 5 || (!attempts.has(key) && attempts.size >= 2048)) {
      return reply(429, 'limited', { 'Retry-After': String(Math.ceil((bucket.until - time) / 1000)) });
    }
    bucket.count++;
    attempts.set(key, bucket);

    let body;
    try { body = await readBody(request); }
    catch { return reply(400, 'invalid'); }
    if (!body) return reply(413, 'large');
    const data = body.data;
    if (!data || typeof data !== 'object' || Array.isArray(data) ||
        Object.keys(data).some(k => !['name','email','message','website','requestId'].includes(k)) ||
        typeof data.name !== 'string' || typeof data.message !== 'string' ||
        typeof data.requestId !== 'string' || !uuid.test(data.requestId) || data.website !== '' ||
        !validEmail(data.email) || !data.name.trim() || !data.message.trim() ||
        data.name.length > 100 || data.message.length > 4000 ||
        /[\p{Cc}\p{Zl}\p{Zp}]/u.test(data.name) || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(data.message)) {
      return reply(400, 'invalid');
    }

    const { RESEND_API_KEY: token, CONTACT_FROM: from } = env;
    if (!token?.trim() || !validEmail(from)) return reply(503, 'unavailable');
    const signal = AbortSignal.timeout(timeoutMs);
    try {
      const result = await send('https://api.resend.com/emails', {
        method: 'POST', signal, redirect: 'error',
        headers: {
          Authorization: 'Bearer ' + token, 'Content-Type': 'application/json',
          'Idempotency-Key': 'portfolio/' + data.requestId
        },
        body: JSON.stringify({
          from, to: [recipient], reply_to: data.email,
          subject: 'Nouveau message depuis le portfolio',
          text: 'Nom : ' + data.name.trim() + '\nAdresse : ' + data.email + '\n\n' + data.message.trim()
        })
      });
      if (!result.ok) return reply(502, 'provider');
      const confirmation = await result.json();
      if (typeof confirmation?.id !== 'string' || !confirmation.id.trim() || confirmation.error) {
        return reply(502, 'provider');
      }
      return reply(200, 'accepted');
    } catch {
      return signal.aborted ? reply(504, 'timeout') : reply(502, 'provider');
    }
  };
}

export default { fetch: createContact({ env: process.env, send: fetch }) };
