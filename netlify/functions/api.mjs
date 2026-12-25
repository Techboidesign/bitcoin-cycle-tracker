import { handle } from '../../lib/sources.mjs';
export default async req => {
  const url = new URL(req.url), v = await handle(url.pathname, url.searchParams);
  return Response.json(v ?? { error: 'unknown endpoint' }, { status: v ? 200 : 404, headers: { 'cache-control': 'no-store', ...(v && !Object.keys(v.errors || {}).length && { 'netlify-cdn-cache-control': 'public, max-age=45' }) } });
};
export const config = { path: '/api/*' };
