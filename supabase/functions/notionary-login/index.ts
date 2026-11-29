const siteOrigin = 'https://chan4rest.github.io';
const loginId = Deno.env.get('NOTIONARY_LOGIN_ID')?.trim().toLowerCase();
const loginEmail = Deno.env.get('NOTIONARY_LOGIN_EMAIL')?.trim();
const projectUrl = Deno.env.get('SUPABASE_URL');
const keys = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') || '{}');
const publishableKey = keys.default || Deno.env.get('SUPABASE_ANON_KEY');

Deno.serve(async (request: Request) => {
  const origin = request.headers.get('Origin');
  const headers = {
    'Access-Control-Allow-Origin': siteOrigin,
    'Access-Control-Allow-Headers': 'apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Cache-Control': 'no-store',
    'Vary': 'Origin',
  };
  const error = (status: number) => Response.json({ ok: false }, { status, headers });

  if (origin && origin !== siteOrigin) return error(403);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return error(405);
  if (!loginId || !loginEmail || !projectUrl || !publishableKey) return error(503);

  const input = await request.json().catch(() => null);
  const username = typeof input?.username === 'string' ? input.username.trim().toLowerCase() : '';
  const password = input?.password;
  if (!username || username !== loginId || typeof password !== 'string' || !password || password.length > 256) {
    return error(401);
  }

  try {
    const auth = await fetch(`${projectUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: publishableKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: loginEmail, password }),
    });
    if (!auth.ok) {
      if (auth.status === 429) return error(429);
      return error(auth.status < 500 ? 401 : 502);
    }
    const { access_token, refresh_token } = await auth.json();
    if (typeof access_token !== 'string' || typeof refresh_token !== 'string') return error(502);
    return Response.json({ access_token, refresh_token }, { headers });
  } catch {
    return error(502);
  }
});
