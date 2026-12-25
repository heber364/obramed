/**
 * Client IP for the attempt limit (login and, later, the owner link).
 *
 * Only reads headers that the provider fills in and the client cannot forge:
 * on Vercel, `x-vercel-forwarded-for` and `x-real-ip`. On a VPS, nginx must
 * set `x-real-ip` to `$remote_addr`. `x-forwarded-for` is left out because,
 * outside Vercel, its first item comes from whoever made the request.
 */
export function clientIp(headers: Pick<Headers, 'get'>): string {
  const fromVercel = headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim();
  return fromVercel || headers.get('x-real-ip')?.trim() || 'desconhecido';
}
