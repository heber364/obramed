import { describe, expect, it } from 'vitest';
import {
  linkDoWhatsApp,
  mensagemParaODono,
  origemDoPedido,
  textoDaValidade,
  textoDoVencido,
} from '@/app/(app)/obras/[id]/link-do-dono/link-helpers';

const agora = new Date('2026-12-16T20:40:00Z'); // 17h40 em São Paulo

describe('textos do link do dono', () => {
  it('validade com data de São Paulo, quando e quem gerou', () => {
    const link = {
      valeAte: '2027-03-16T20:40:00Z',
      criadoEm: '2026-12-16T20:40:00Z',
      criadoPorNome: 'Paulo Lima',
    };
    expect(textoDaValidade(link, agora)).toBe('Vale até 16/03/2027 · gerado hoje por Paulo Lima.');
    expect(textoDaValidade({ ...link, criadoEm: '2026-12-02T12:00:00Z', criadoPorNome: null }, agora)).toBe(
      'Vale até 16/03/2027 · gerado em 02/12.',
    );
    // 01h30 em UTC ainda é dia 16 em São Paulo.
    expect(textoDaValidade({ ...link, valeAte: '2027-03-17T01:30:00Z' }, agora)).toContain('16/03/2027');
  });

  it('link vencido', () => {
    expect(textoDoVencido({ valeAte: '2026-12-15T23:00:00Z' })).toBe('O link venceu em 15/12');
  });

  it('mensagem do WhatsApp com o nome da obra e o link, codificada', () => {
    const msg = mensagemParaODono('Casa Jardim & Cia', 'https://obramed.exemplo/d/abc');
    expect(msg).toBe(
      'Oi! Este é o link para acompanhar a obra Casa Jardim & Cia: https://obramed.exemplo/d/abc\n' +
        'Você vê o andamento, quanto já foi gasto e o diário com fotos. Não precisa baixar nada.',
    );
    const url = new URL(linkDoWhatsApp(msg));
    expect(url.origin).toBe('https://wa.me');
    expect(url.searchParams.get('text')).toBe(msg);
  });

  it('origem do pedido: https por padrão, http só no local, host estranho não passa', () => {
    expect(origemDoPedido('obramed.vercel.app', null)).toBe('https://obramed.vercel.app');
    expect(origemDoPedido('obramed.vercel.app', 'https')).toBe('https://obramed.vercel.app');
    expect(origemDoPedido('localhost:3100', null)).toBe('http://localhost:3100');
    expect(origemDoPedido('Exemplo.COM', 'ftp')).toBe('https://exemplo.com');
    expect(origemDoPedido(null, 'https')).toBeUndefined();
    expect(origemDoPedido('mal.com/caminho', null)).toBeUndefined();
    expect(origemDoPedido('mal.com@outro', null)).toBeUndefined();
  });
});
