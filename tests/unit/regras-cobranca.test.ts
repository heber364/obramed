import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { AssinaturaNoGateway, CobrancaNoGateway } from '@/dominio/cobranca';
import { GatewayIndisponivel } from '@/dominio/cobranca';
import type { ContextoEmpresa } from '@/dominio/entidades';
import type { Dados } from '@/dominio/repositorios';
import {
  abrirCheckout,
  cancelarPro,
  fimDoDia,
  pedidoDeCheckout,
  PRECOS_DO_PRO,
  processarAviso,
  somarCiclo,
  somarDias,
  type AvisoDoGateway,
} from '@/dominio/regras/cobranca';
import {
  AssinaturaEmOutraSituacao,
  planoVigente,
  SoODonoMudaOPlano,
  TesteJaUsado,
} from '@/dominio/regras/planos';
import { hojeEmSaoPaulo } from '@/lib/datas';
import { criarDadosEmMemoria } from '@/infra/memoria/dados-em-memoria';
import { criarGatewayEmMemoria, type GatewayEmMemoria } from '@/infra/memoria/gateway-em-memoria';

const ORIGEM = 'https://obramed.teste';
const DIA = 24 * 60 * 60 * 1000;
const hoje = hojeEmSaoPaulo();

async function cenario() {
  const d = criarDadosEmMemoria();
  const g = criarGatewayEmMemoria();
  const usuarioId = randomUUID();
  const empresaId = randomUUID();
  await d.criarConta({
    usuarioId,
    empresaId,
    email: `${usuarioId}@teste.invalid`,
    nome: 'Pessoa de teste',
    senhaHash: 'hash-de-teste',
    nomeEmpresa: 'Empresa de teste',
  });
  return { d, g, ctx: { empresaId, usuarioId } as ContextoEmpresa };
}

const aviso = (a: Partial<AvisoDoGateway>): AvisoDoGateway => ({
  id: `evt_${randomUUID()}`,
  tipo: 'PAYMENT_CONFIRMED',
  cobrancaId: null,
  assinaturaId: null,
  ...a,
});

function assinaturaNoGateway(checkoutId: string, a: Partial<AssinaturaNoGateway> = {}): AssinaturaNoGateway {
  return {
    id: `sub_${randomUUID().slice(0, 8)}`,
    clienteId: 'cus_teste',
    checkoutId,
    ciclo: 'mensal',
    valorEmCentavos: PRECOS_DO_PRO.mensal,
    forma: 'cartao',
    criadaEm: hoje,
    proximaCobranca: hoje,
    ativa: true,
    ...a,
  };
}

function cobrancaNoGateway(assinaturaId: string, c: Partial<CobrancaNoGateway> = {}): CobrancaNoGateway {
  return {
    id: `pay_${randomUUID().slice(0, 8)}`,
    assinaturaId,
    checkoutId: null,
    clienteId: 'cus_teste',
    valorEmCentavos: PRECOS_DO_PRO.mensal,
    forma: 'cartao',
    situacao: 'paga',
    vencimento: hoje,
    finalDoCartao: '4242',
    linkDaFatura: null,
    removida: false,
    ...c,
  };
}

/** Abre o checkout e põe no gateway a assinatura que a pessoa fez lá. */
async function assinou(
  d: Dados,
  g: GatewayEmMemoria,
  ctx: ContextoEmpresa,
  comTeste: boolean,
  a: Partial<AssinaturaNoGateway> = {},
) {
  await abrirCheckout(d, ctx, g, { ciclo: a.ciclo ?? 'mensal', comTeste, origem: ORIGEM });
  const checkoutId = [...g.checkouts.keys()].at(-1) as string;
  const sub = assinaturaNoGateway(checkoutId, {
    proximaCobranca: comTeste ? somarDias(hoje, 14) : hoje,
    ...a,
  });
  g.assinaturas.set(sub.id, sub);
  expect(
    await processarAviso(aviso({ tipo: 'SUBSCRIPTION_CREATED', assinaturaId: sub.id }), g, d.cobranca),
  ).toBe('aplicado');
  return sub;
}

describe('datas da cobrança (#79)', () => {
  it('soma dias e ciclos, com fim de mês', () => {
    expect(somarDias('2026-12-25', 14)).toBe('2027-01-08');
    expect(somarCiclo('2027-01-31', 'mensal')).toBe('2027-02-28');
    expect(somarCiclo('2028-01-31', 'mensal')).toBe('2028-02-29');
    expect(somarCiclo('2028-02-29', 'anual')).toBe('2029-02-28');
    expect(somarCiclo('2026-12-18', 'mensal')).toBe('2027-01-18');
  });

  it('vale até o fim do dia em São Paulo', () => {
    expect(fimDoDia('2027-01-08').toISOString()).toBe('2027-01-09T02:59:59.999Z');
  });
});

describe('pedido da página de pagamento (#79)', () => {
  const agora = new Date('2026-12-18T15:00:00Z');

  it('com teste: só cartão, primeira cobrança no fim dos 14 dias', () => {
    const p = pedidoDeCheckout('mensal', true, ORIGEM, agora);
    expect(p).toMatchObject({
      formas: ['cartao'],
      primeiraCobranca: '2027-01-01',
      valorEmCentavos: 7990,
      ciclo: 'mensal',
    });
    expect(p.voltas.sucesso).toBe('https://obramed.teste/plano/retorno?pagamento=feito');
  });

  it('sem teste: cartão ou Pix, cobrança hoje; anual R$ 799', () => {
    expect(pedidoDeCheckout('anual', false, ORIGEM, agora)).toMatchObject({
      formas: ['cartao', 'pix'],
      primeiraCobranca: '2026-12-18',
      valorEmCentavos: 79900,
    });
  });

  it('só devolve a pessoa para https (ou localhost em desenvolvimento)', () => {
    expect(() => pedidoDeCheckout('mensal', false, 'http://obramed.teste', agora)).toThrow();
    expect(pedidoDeCheckout('mensal', false, 'http://localhost:3000/x', agora).voltas.cancelado).toBe(
      'http://localhost:3000/plano/retorno?pagamento=cancelado',
    );
  });
});

describe('abrir o checkout (#79)', () => {
  it('guarda o checkout e devolve o link do gateway, sem mudar o plano', async () => {
    const { d, g, ctx } = await cenario();
    const link = await abrirCheckout(d, ctx, g, { ciclo: 'mensal', comTeste: true, origem: ORIGEM });
    expect(link).toMatch(/^https:\/\/sandbox\.asaas\.com\//);
    expect(g.checkouts.size).toBe(1);
    expect(await d.naEmpresa(ctx, (r) => r.assinatura.daEmpresa())).toMatchObject({ plano: 'free' });
    expect(await d.naEmpresa(ctx, (r) => r.assinatura.cobranca())).toMatchObject({ gateway: 'asaas' });
  });

  it('quem não é dono nem chega ao gateway', async () => {
    const a = await cenario();
    const b = await cenario();
    const deFora = { empresaId: a.ctx.empresaId, usuarioId: b.ctx.usuarioId };
    await expect(
      abrirCheckout(a.d, deFora, a.g, { ciclo: 'mensal', comTeste: false, origem: ORIGEM }),
    ).rejects.toBeInstanceOf(SoODonoMudaOPlano);
    expect(a.g.checkouts.size).toBe(0);
  });

  it('o teste é uma vez só, e quem já está no Pro não abre outra assinatura', async () => {
    const { d, g, ctx } = await cenario();
    await assinou(d, g, ctx, true);
    await expect(
      abrirCheckout(d, ctx, g, { ciclo: 'mensal', comTeste: true, origem: ORIGEM }),
    ).rejects.toBeInstanceOf(TesteJaUsado);
    await expect(
      abrirCheckout(d, ctx, g, { ciclo: 'anual', comTeste: false, origem: ORIGEM }),
    ).rejects.toBeInstanceOf(AssinaturaEmOutraSituacao);
    expect(g.checkouts.size).toBe(1);
  });

  it('no teste com Pix, o pagamento do fim do teste abre o checkout', async () => {
    const { d, g, ctx } = await cenario();
    await d.naEmpresa(ctx, (r) => r.assinatura.iniciarTesteComPix('mensal'));
    await abrirCheckout(d, ctx, g, { ciclo: 'mensal', comTeste: false, origem: ORIGEM });
    expect([...g.checkouts.values()][0]?.formas).toEqual(['cartao', 'pix']);
  });
});

describe('avisos do webhook (#79)', () => {
  it('assinatura com cartão no teste: Pro por 14 dias; o mesmo aviso de novo não muda nada', async () => {
    const { d, g, ctx } = await cenario();
    const sub = await assinou(d, g, ctx, true);
    const fim = fimDoDia(somarDias(hoje, 14));
    expect(await d.naEmpresa(ctx, (r) => r.assinatura.daEmpresa())).toEqual({
      plano: 'pro',
      situacao: 'teste',
      testeAte: fim,
      pagoAte: fim,
    });
    const repetido = aviso({ tipo: 'SUBSCRIPTION_CREATED', assinaturaId: sub.id });
    expect(await processarAviso(repetido, g, d.cobranca)).toBe('aplicado');
    expect(await processarAviso(repetido, g, d.cobranca)).toBe('repetido');
  });

  it('aviso falso com o token certo e cobrança que não existe não libera nada', async () => {
    const { d, g, ctx } = await cenario();
    await abrirCheckout(d, ctx, g, { ciclo: 'mensal', comTeste: false, origem: ORIGEM });
    expect(
      await processarAviso(aviso({ tipo: 'PAYMENT_CONFIRMED', cobrancaId: 'pay_nao_existe' }), g, d.cobranca),
    ).toBe('ignorado');
    expect(
      await processarAviso(
        aviso({ tipo: 'SUBSCRIPTION_CREATED', assinaturaId: 'sub_nao_existe' }),
        g,
        d.cobranca,
      ),
    ).toBe('ignorado');
    expect(await d.naEmpresa(ctx, (r) => r.assinatura.daEmpresa())).toMatchObject({ plano: 'free' });
  });

  it('pagamento confirmado: Pro ativo por um ciclo, com o final do cartão', async () => {
    const { d, g, ctx } = await cenario();
    const sub = await assinou(d, g, ctx, false);
    expect(await d.naEmpresa(ctx, (r) => r.assinatura.daEmpresa())).toMatchObject({ plano: 'free' });
    const pay = cobrancaNoGateway(sub.id);
    g.cobrancas.set(pay.id, pay);
    expect(
      await processarAviso(aviso({ tipo: 'PAYMENT_CONFIRMED', cobrancaId: pay.id }), g, d.cobranca),
    ).toBe('aplicado');
    const ate = fimDoDia(somarCiclo(hoje, 'mensal'));
    expect(await d.naEmpresa(ctx, (r) => r.assinatura.daEmpresa())).toMatchObject({
      plano: 'pro',
      situacao: 'ativa',
      pagoAte: ate,
    });
    expect(await d.naEmpresa(ctx, (r) => r.assinatura.cobranca())).toMatchObject({
      ciclo: 'mensal',
      formaDePagamento: 'cartao',
      finalDoCartao: '4242',
      proximaCobranca: ate,
      gatewayAssinaturaId: sub.id,
    });
  });

  it('não libera o Pro se a API não diz pago, ou se o valor é menor que o preço', async () => {
    const { d, g, ctx } = await cenario();
    const sub = await assinou(d, g, ctx, false);
    const pendente = cobrancaNoGateway(sub.id, { situacao: 'pendente' });
    const barata = cobrancaNoGateway(sub.id, { valorEmCentavos: 100 });
    g.cobrancas.set(pendente.id, pendente);
    g.cobrancas.set(barata.id, barata);
    for (const c of [pendente, barata]) {
      expect(await processarAviso(aviso({ tipo: 'PAYMENT_RECEIVED', cobrancaId: c.id }), g, d.cobranca)).toBe(
        'ignorado',
      );
    }
    expect(await d.naEmpresa(ctx, (r) => r.assinatura.daEmpresa())).toMatchObject({ plano: 'free' });
  });

  it('pagamento de uma assinatura que não é de nenhuma empresa daqui não muda nada', async () => {
    const { d, g } = await cenario();
    const sub = assinaturaNoGateway('chk_de_outra_conta');
    g.assinaturas.set(sub.id, sub);
    const pay = cobrancaNoGateway(sub.id);
    g.cobrancas.set(pay.id, pay);
    expect(
      await processarAviso(aviso({ tipo: 'PAYMENT_CONFIRMED', cobrancaId: pay.id }), g, d.cobranca),
    ).toBe('sem_empresa');
  });

  it('cartão recusado: atrasado, o Pro vale na carência e depois volta ao Grátis', async () => {
    const { d, g, ctx } = await cenario();
    const sub = await assinou(d, g, ctx, true);
    const recusada = cobrancaNoGateway(sub.id, { situacao: 'pendente', vencimento: somarDias(hoje, 14) });
    g.cobrancas.set(recusada.id, recusada);
    expect(
      await processarAviso(
        aviso({ tipo: 'PAYMENT_CREDIT_CARD_CAPTURE_REFUSED', cobrancaId: recusada.id }),
        g,
        d.cobranca,
      ),
    ).toBe('aplicado');
    const a = await d.naEmpresa(ctx, (r) => r.assinatura.daEmpresa());
    expect(a.situacao).toBe('atrasada');
    expect((await d.naEmpresa(ctx, (r) => r.assinatura.cobranca())).cobrancaPendenteId).toBe(recusada.id);
    const fimDoTeste = (a.pagoAte as Date).getTime();
    expect(planoVigente(a, new Date(fimDoTeste + 2 * DIA))).toBe('pro');
    expect(planoVigente(a, new Date(fimDoTeste + 3 * DIA + 1000))).toBe('free');
  });

  it('assinatura removida no gateway cancela; aviso de remoção com a assinatura ativa na API não cancela', async () => {
    const { d, g, ctx } = await cenario();
    const sub = await assinou(d, g, ctx, true);
    expect(
      await processarAviso(aviso({ tipo: 'SUBSCRIPTION_DELETED', assinaturaId: sub.id }), g, d.cobranca),
    ).toBe('aplicado');
    expect((await d.naEmpresa(ctx, (r) => r.assinatura.daEmpresa())).situacao).toBe('teste');
    g.assinaturas.set(sub.id, { ...sub, ativa: false });
    await processarAviso(aviso({ tipo: 'SUBSCRIPTION_DELETED', assinaturaId: sub.id }), g, d.cobranca);
    expect((await d.naEmpresa(ctx, (r) => r.assinatura.daEmpresa())).situacao).toBe('cancelada');
  });

  it('Pix em aberto fica guardado para a tela mostrar o código', async () => {
    const { d, g, ctx } = await cenario();
    const sub = await assinou(d, g, ctx, false, { forma: 'pix' });
    const pay = cobrancaNoGateway(sub.id, { forma: 'pix', situacao: 'pendente', finalDoCartao: null });
    g.cobrancas.set(pay.id, pay);
    await processarAviso(aviso({ tipo: 'PAYMENT_CREATED', cobrancaId: pay.id }), g, d.cobranca);
    expect((await d.naEmpresa(ctx, (r) => r.assinatura.cobranca())).cobrancaPendenteId).toBe(pay.id);
    g.cobrancas.set(pay.id, { ...pay, situacao: 'paga' });
    await processarAviso(aviso({ tipo: 'PAYMENT_RECEIVED', cobrancaId: pay.id }), g, d.cobranca);
    expect(await d.naEmpresa(ctx, (r) => r.assinatura.cobranca())).toMatchObject({
      cobrancaPendenteId: null,
      formaDePagamento: 'pix',
      finalDoCartao: null,
    });
  });

  it('tipo de aviso que não interessa é aceito e ignorado', async () => {
    const { d, g } = await cenario();
    expect(await processarAviso(aviso({ tipo: 'CHECKOUT_PAID' }), g, d.cobranca)).toBe('ignorado');
  });

  it('gateway fora do ar sobe o erro, para o webhook pedir reenvio', async () => {
    const { d, g } = await cenario();
    g.foraDoAr = true;
    await expect(
      processarAviso(aviso({ tipo: 'PAYMENT_CONFIRMED', cobrancaId: 'pay_x' }), g, d.cobranca),
    ).rejects.toBeInstanceOf(GatewayIndisponivel);
  });
});

describe('cancelar o Pro (#79)', () => {
  it('encerra no gateway e o Pro vale até o fim do teste', async () => {
    const { d, g, ctx } = await cenario();
    const sub = await assinou(d, g, ctx, true);
    const ate = await cancelarPro(d, ctx, g);
    expect(g.canceladas).toEqual([sub.id]);
    expect(ate).toEqual(fimDoDia(somarDias(hoje, 14)));
    expect(await d.naEmpresa(ctx, (r) => r.assinatura.daEmpresa())).toMatchObject({
      situacao: 'cancelada',
      pagoAte: ate,
    });
  });

  it('gateway fora do ar: nada muda', async () => {
    const { d, g, ctx } = await cenario();
    await assinou(d, g, ctx, true);
    g.foraDoAr = true;
    await expect(cancelarPro(d, ctx, g)).rejects.toBeInstanceOf(GatewayIndisponivel);
    expect((await d.naEmpresa(ctx, (r) => r.assinatura.daEmpresa())).situacao).toBe('teste');
  });

  it('teste com Pix cancela sem passar pelo gateway; Grátis não tem o que cancelar', async () => {
    const { d, g, ctx } = await cenario();
    await expect(cancelarPro(d, ctx, g)).rejects.toBeInstanceOf(AssinaturaEmOutraSituacao);
    await d.naEmpresa(ctx, (r) => r.assinatura.iniciarTesteComPix('anual'));
    await cancelarPro(d, ctx, g);
    expect(g.canceladas).toEqual([]);
    expect((await d.naEmpresa(ctx, (r) => r.assinatura.daEmpresa())).situacao).toBe('cancelada');
  });

  it('quem não é dono não cancela', async () => {
    const a = await cenario();
    const b = await cenario();
    await assinou(a.d, a.g, a.ctx, true);
    const deFora = { empresaId: a.ctx.empresaId, usuarioId: b.ctx.usuarioId };
    await expect(cancelarPro(a.d, deFora, a.g)).rejects.toBeInstanceOf(SoODonoMudaOPlano);
    expect(a.g.canceladas).toEqual([]);
  });
});
