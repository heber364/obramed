/**
 * IP do cliente para o limite de tentativas (login e, depois, link do dono).
 *
 * Só lê cabeçalhos que o provedor preenche e o cliente não consegue forjar:
 * na Vercel, `x-vercel-forwarded-for` e `x-real-ip`. Numa VPS, o nginx precisa
 * gravar `x-real-ip` com `$remote_addr`. `x-forwarded-for` fica de fora porque,
 * fora da Vercel, o primeiro item vem de quem fez a requisição.
 */
export function ipDoCliente(h: Pick<Headers, 'get'>): string {
  const daVercel = h.get('x-vercel-forwarded-for')?.split(',')[0]?.trim();
  return daVercel || h.get('x-real-ip')?.trim() || 'desconhecido';
}
