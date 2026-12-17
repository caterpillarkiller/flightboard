// Cloudflare Worker "aviationstack-proxy": adds the API key and shares results between visitors.
// This file is the reference copy. Publishing the site does not deploy it: after a change, paste
// it into the Worker's code editor in the Cloudflare dashboard and press Deploy.
//
// Worker settings it needs:
//   AVIATIONSTACK_KEY  secret           the AviationStack API key
//   FLIGHT_CACHE       KV namespace     stored results, shared by all visitors worldwide

const FRESH_MS      = 25 * 60 * 1000;  // reuse a result for this long; just under the board's 30-minute refresh
const KEEP_SECONDS  = 24 * 60 * 60;    // keep it this long as a fallback when the API refuses

export default {
  async fetch(request, env, ctx) {
    const params = new URL(request.url).searchParams;
    const dep = params.get('dep_iata');
    const arr = params.get('arr_iata');
    const airport = dep || arr;

    // Exactly one airport, so stray visits to this address never cost a request.
    if ((dep && arr) || !/^[A-Z]{3}$/.test(airport || '')) {
      return reply(JSON.stringify({ error: { code: 'invalid_param' } }), { status: 400 });
    }

    const field = dep ? 'dep_iata' : 'arr_iata';
    const cacheKey = `${field}:${airport}`;
    const stored = await readCache(env, cacheKey);
    if (stored && Date.now() - stored.fetchedAt < FRESH_MS) {
      return reply(stored.body, { fetchedAt: stored.fetchedAt, source: 'cache' });
    }

    let body, good = false;
    try {
      const query = new URLSearchParams({ access_key: env.AVIATIONSTACK_KEY, limit: '100', [field]: airport });
      const response = await fetch(`http://api.aviationstack.com/v1/flights?${query}`);
      body = await response.text();
      good = response.ok && Array.isArray(JSON.parse(body).data);
    } catch {
      // Unreachable, or not JSON. Never pass the details on: they could include the key.
      body = null;
    }

    if (good) {
      const fetchedAt = Date.now();
      ctx.waitUntil(writeCache(env, cacheKey, body, fetchedAt));
      return reply(body, { fetchedAt, source: 'api' });
    }
    // Allowance used up or API down: older flights are better than none.
    if (stored) return reply(stored.body, { fetchedAt: stored.fetchedAt, source: 'stale' });

    return body
      ? reply(body)
      : reply(JSON.stringify({ error: { code: 'upstream_unavailable' } }), { status: 502 });
  }
};

// Storage problems must never stop flights from loading, so both of these carry on regardless.
async function readCache(env, key) {
  try {
    const { value, metadata } = await env.FLIGHT_CACHE.getWithMetadata(key);
    return value && metadata ? { body: value, fetchedAt: metadata.fetchedAt } : null;
  } catch {
    return null;
  }
}

async function writeCache(env, key, body, fetchedAt) {
  try {
    await env.FLIGHT_CACHE.put(key, body, { expirationTtl: KEEP_SECONDS, metadata: { fetchedAt } });
  } catch (error) {
    console.error('Could not store the result:', error.message);
  }
}

function reply(body, { status = 200, fetchedAt = null, source = 'none' } = {}) {
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Expose-Headers': 'X-Fetched-At, X-Source',
    'Cache-Control': fetchedAt ? 'public, max-age=60' : 'no-store',
    'X-Source': source
  };
  if (fetchedAt) headers['X-Fetched-At'] = String(fetchedAt);
  return new Response(body, { status, headers });
}
