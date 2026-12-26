import { describe, expect, it } from 'vitest';
import {
  whatsAppLink,
  messageToOwner,
  requestOrigin,
  validityText,
  expiredText,
} from '@/app/(app)/obras/[id]/link-do-dono/link-helpers';

const now = new Date('2026-12-16T20:40:00Z'); // 17h40 in São Paulo

describe('owner link texts', () => {
  it('validity with São Paulo date, when and who generated it', () => {
    const link = {
      validUntil: '2027-03-16T20:40:00Z',
      createdAt: '2026-12-16T20:40:00Z',
      createdByName: 'Paulo Lima',
    };
    expect(validityText(link, now)).toBe('Vale até 16/03/2027 · gerado hoje por Paulo Lima.');
    expect(validityText({ ...link, createdAt: '2026-12-02T12:00:00Z', createdByName: null }, now)).toBe(
      'Vale até 16/03/2027 · gerado em 02/12.',
    );
    // 01h30 in UTC is still day 16 in São Paulo.
    expect(validityText({ ...link, validUntil: '2027-03-17T01:30:00Z' }, now)).toContain('16/03/2027');
  });

  it('expired link', () => {
    expect(expiredText({ validUntil: '2026-12-15T23:00:00Z' })).toBe('O link venceu em 15/12');
  });

  it('WhatsApp message with the project name and the link, encoded', () => {
    const msg = messageToOwner('Casa Jardim & Cia', 'https://obramed.exemplo/d/abc');
    expect(msg).toBe(
      'Oi! Este é o link para acompanhar a obra Casa Jardim & Cia: https://obramed.exemplo/d/abc\n' +
        'Você vê o andamento, quanto já foi gasto e o diário com fotos. Não precisa baixar nada.',
    );
    const url = new URL(whatsAppLink(msg));
    expect(url.origin).toBe('https://wa.me');
    expect(url.searchParams.get('text')).toBe(msg);
  });

  it('request origin: https by default, http only locally, a strange host does not pass', () => {
    expect(requestOrigin('obramed.vercel.app', null)).toBe('https://obramed.vercel.app');
    expect(requestOrigin('obramed.vercel.app', 'https')).toBe('https://obramed.vercel.app');
    expect(requestOrigin('localhost:3100', null)).toBe('http://localhost:3100');
    expect(requestOrigin('Exemplo.COM', 'ftp')).toBe('https://exemplo.com');
    expect(requestOrigin(null, 'https')).toBeUndefined();
    expect(requestOrigin('mal.com/caminho', null)).toBeUndefined();
    expect(requestOrigin('mal.com@outro', null)).toBeUndefined();
  });
});
