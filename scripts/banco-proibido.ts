/**
 * Trava contra a URL errada: no ambiente de teste (preview), a migração e a
 * conferência do login recebem em ENDPOINT_PROIBIDO o endpoint do Neon de
 * produção e param se a URL apontar para ele. Assim, uma URL de produção colada
 * por engano no lugar da de teste nunca roda migração de PR em produção.
 *
 * No Neon, o pooler e o host direto do mesmo banco só diferem pelo "-pooler":
 * ep-abc-123-pooler.sa-east-1.aws.neon.tech e ep-abc-123.sa-east-1.aws.neon.tech.
 * Por isso a comparação usa o endpoint (ep-abc-123), e não o host inteiro.
 * O endpoint não é segredo: aparece no painel do Neon e não dá acesso a nada.
 */

/** Endpoint de um host, URL ou endpoint do Neon, em minúsculas e sem "-pooler". */
export function endpointDoNeon(valor: string): string {
  let host = valor.trim().toLowerCase();
  if (host.includes('://')) {
    try {
      host = new URL(host).hostname;
    } catch {
      return '';
    }
  }
  const primeiro = host.split('.')[0] ?? '';
  return primeiro.replace(/-pooler$/, '');
}

/**
 * Para com erro se `url` aponta para o endpoint proibido. Sem endpoint proibido
 * (produção, CI e máquina local), não faz nada.
 */
export function conferirBancoPermitido(url: string, proibido: string | undefined): void {
  if (!proibido?.trim()) return;
  const alvo = endpointDoNeon(url);
  const bloqueado = endpointDoNeon(proibido);
  if (!bloqueado) throw new Error('ENDPOINT_PROIBIDO não parece um endpoint do Neon');
  if (!alvo || alvo === bloqueado) {
    throw new Error('Esta URL aponta para o banco proibido (produção). Nada foi feito.');
  }
}
