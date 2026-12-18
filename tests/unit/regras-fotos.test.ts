import { randomBytes, randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  COTA_POR_EMPRESA,
  ENVIOS_POR_JANELA,
  JANELA_DE_ENVIOS_MS,
  contarEnvioDeFoto,
  enviarFoto,
  excluirFoto,
  fotoParaLer,
  ligarFotosAoDia,
  moverFotoParaODia,
  podeEnviarFoto,
  type ImagemConferida,
} from '@/dominio/regras/fotos';
import { FOTOS_POR_OBRA_NO_FREE } from '@/dominio/regras/planos';
import { criarArmazenamentoEmMemoria } from '@/infra/memoria/armazenamento-em-memoria';
import { criarDadosEmMemoria } from '@/infra/memoria/dados-em-memoria';

async function conta(d: ReturnType<typeof criarDadosEmMemoria>) {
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
  return { empresaId, usuarioId };
}

async function cenario() {
  const d = criarDadosEmMemoria();
  const loja = criarArmazenamentoEmMemoria();
  const ctx = await conta(d);
  const obra = await d.naEmpresa(ctx, (r) => r.obras.criar({ nome: 'Casa Teste' }));
  return { d, loja, ctx, obra };
}

const imagem = (tamanho: number, largura = 2048, altura = 1536): ImagemConferida => ({
  tipo: 'image/jpeg',
  bytes: new Uint8Array(tamanho).fill(7),
  largura,
  altura,
});
const HOJE = '2026-12-11';
const DIA = { dataDoDiario: HOJE, hoje: HOJE };
const novaChave = () => `f/${randomBytes(32).toString('base64url')}`;

async function ler(stream: ReadableStream<Uint8Array>) {
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

describe('enviar foto', () => {
  it('no Grátis, para em 30 fotos por obra, sem gravar no armazenamento; no Pro, segue', async () => {
    const { d, loja, ctx, obra } = await cenario();
    const enviar = () =>
      d.naEmpresa(ctx, (repos) =>
        enviarFoto(
          repos,
          loja,
          { obraId: obra.id, ...DIA, foto: imagem(300), miniatura: imagem(20, 400, 300) },
          novaChave,
        ),
      );
    for (let i = 0; i < FOTOS_POR_OBRA_NO_FREE; i++) expect((await enviar()).situacao).toBe('enviada');
    const chavesAntes = loja.chaves().length;
    expect(await enviar()).toEqual({ situacao: 'limite_do_plano', limite: FOTOS_POR_OBRA_NO_FREE });
    expect(loja.chaves()).toHaveLength(chavesAntes);

    d.mudarAssinatura(ctx.empresaId, {
      plano: 'pro',
      situacao: 'teste',
      testeAte: new Date(Date.now() + 24 * 60 * 60 * 1000),
      pagoAte: null,
    });
    expect((await enviar()).situacao).toBe('enviada');
  });

  it('grava foto e miniatura no armazenamento e a linha no banco', async () => {
    const { d, loja, ctx, obra } = await cenario();
    const r = await d.naEmpresa(ctx, (repos) =>
      enviarFoto(
        repos,
        loja,
        { obraId: obra.id, ...DIA, foto: imagem(3000), miniatura: imagem(200, 400, 300) },
        novaChave,
      ),
    );
    expect(r.situacao).toBe('enviada');
    if (r.situacao !== 'enviada') return;
    expect(r.arquivo).toMatchObject({ obraId: obra.id, tamanho: 3000, tamanhoMiniatura: 200, largura: 2048 });
    expect(r.arquivo.chave).toMatch(/^f\/[A-Za-z0-9_-]{43}$/);
    expect(r.arquivo.chaveMiniatura).toBe(`${r.arquivo.chave}-m`);
    expect(loja.chaves().sort()).toEqual([r.arquivo.chave, r.arquivo.chaveMiniatura].sort());
    const objeto = await loja.ler(r.arquivo.chave);
    expect(objeto?.tamanho).toBe(3000);
    expect(await ler(objeto!.bytes)).toEqual(new Uint8Array(3000).fill(7));
  });

  it('obra arquivada, de outra empresa ou que não existe não recebe foto e nada vai para o armazenamento', async () => {
    const { d, loja, ctx, obra } = await cenario();
    const outra = await conta(d);
    const daOutra = await d.naEmpresa(outra, (r) => r.obras.criar({ nome: 'Obra da outra' }));
    await d.naEmpresa(ctx, (r) => r.obras.arquivar(obra.id));
    for (const obraId of [obra.id, daOutra.id, randomUUID()]) {
      const r = await d.naEmpresa(ctx, (repos) =>
        enviarFoto(
          repos,
          loja,
          { obraId, ...DIA, foto: imagem(100), miniatura: imagem(10, 100, 75) },
          novaChave,
        ),
      );
      expect(r).toEqual({ situacao: 'sem_obra' });
    }
    expect(loja.chaves()).toEqual([]);
  });

  it('recusa miniatura maior que 512 px ou maior que a foto', async () => {
    const { d, loja, ctx, obra } = await cenario();
    for (const miniatura of [imagem(10, 600, 400), imagem(10, 400, 513), imagem(10, 400, 300)]) {
      const r = await d.naEmpresa(ctx, (repos) =>
        enviarFoto(
          repos,
          loja,
          { obraId: obra.id, ...DIA, foto: imagem(100, 320, 240), miniatura },
          novaChave,
        ),
      );
      expect(r).toEqual({ situacao: 'miniatura_invalida' });
    }
    expect(loja.chaves()).toEqual([]);
  });

  it('recusa quando a foto passaria da cota da empresa, contando a miniatura', async () => {
    const { d, loja, ctx, obra } = await cenario();
    // Enche quase toda a cota sem gravar bytes de verdade.
    await d.naEmpresa(ctx, (r) =>
      r.arquivos.criar({
        obraId: obra.id,
        chave: novaChave(),
        chaveMiniatura: 'x',
        tipo: 'image/jpeg',
        tipoMiniatura: 'image/jpeg',
        tamanho: COTA_POR_EMPRESA - 1000,
        tamanhoMiniatura: 0,
        largura: 10,
        altura: 10,
        dataDoDiario: HOJE,
      }),
    );
    const enviar = (foto: number, mini: number) =>
      d.naEmpresa(ctx, (repos) =>
        enviarFoto(
          repos,
          loja,
          { obraId: obra.id, ...DIA, foto: imagem(foto), miniatura: imagem(mini, 400, 300) },
          novaChave,
        ),
      );
    expect(await enviar(900, 101)).toEqual({ situacao: 'cota_cheia' });
    expect(loja.chaves()).toEqual([]);
    expect((await enviar(900, 100)).situacao).toBe('enviada');
  });

  it('se algo falha depois da primeira gravação, apaga o que gravou e repassa o erro', async () => {
    const { d, loja, ctx, obra } = await cenario();
    const lojaQueFalhaNaMiniatura = {
      ...loja,
      gravar: async (chave: string, bytes: Uint8Array, tipo: ImagemConferida['tipo']) => {
        if (chave.endsWith('-m')) throw new Error('fora do ar');
        await loja.gravar(chave, bytes, tipo);
      },
    };
    await expect(
      d.naEmpresa(ctx, (repos) =>
        enviarFoto(
          repos,
          lojaQueFalhaNaMiniatura,
          { obraId: obra.id, ...DIA, foto: imagem(10), miniatura: imagem(5, 400, 300) },
          novaChave,
        ),
      ),
    ).rejects.toThrow('fora do ar');
    expect(loja.chaves()).toEqual([]);
    expect(await d.naEmpresa(ctx, (repos) => repos.arquivos.listar(obra.id))).toEqual([]);
  });

  it('se nem apagar der, só a chave vai para o aviso', async () => {
    const { d, loja, ctx, obra } = await cenario();
    const chave = novaChave();
    const avisos: string[] = [];
    const lojaQuebrada = {
      ...loja,
      gravar: async (c: string, bytes: Uint8Array, tipo: ImagemConferida['tipo']) => {
        if (c.endsWith('-m')) throw new Error('fora do ar');
        await loja.gravar(c, bytes, tipo);
      },
      apagar: async () => Promise.reject(new Error('fora do ar')),
    };
    await expect(
      d.naEmpresa(ctx, (repos) =>
        enviarFoto(
          repos,
          lojaQuebrada,
          { obraId: obra.id, ...DIA, foto: imagem(10), miniatura: imagem(5, 400, 300) },
          () => chave,
          (m) => avisos.push(m),
        ),
      ),
    ).rejects.toThrow();
    expect(avisos).toEqual([
      `foto órfã no armazenamento: ${chave}`,
      `foto órfã no armazenamento: ${chave}-m`,
    ]);
  });
});

describe('ler e excluir foto', () => {
  it('lê a foto da obra ativa e esconde a de obra arquivada', async () => {
    const { d, loja, ctx, obra } = await cenario();
    const r = await d.naEmpresa(ctx, (repos) =>
      enviarFoto(
        repos,
        loja,
        { obraId: obra.id, ...DIA, foto: imagem(10), miniatura: imagem(5, 400, 300) },
        novaChave,
      ),
    );
    if (r.situacao !== 'enviada') throw new Error(r.situacao);
    expect(await d.naEmpresa(ctx, (repos) => fotoParaLer(repos, r.arquivo.id))).toMatchObject({
      chave: r.arquivo.chave,
      tipo: 'image/jpeg',
    });
    const outra = await conta(d);
    expect(await d.naEmpresa(outra, (repos) => fotoParaLer(repos, r.arquivo.id))).toBeUndefined();
    await d.naEmpresa(ctx, (repos) => repos.obras.arquivar(obra.id));
    expect(await d.naEmpresa(ctx, (repos) => fotoParaLer(repos, r.arquivo.id))).toBeUndefined();
  });

  it('excluir marca no banco e apaga os dois objetos; outra empresa não exclui', async () => {
    const { d, loja, ctx, obra } = await cenario();
    const r = await d.naEmpresa(ctx, (repos) =>
      enviarFoto(
        repos,
        loja,
        { obraId: obra.id, ...DIA, foto: imagem(10), miniatura: imagem(5, 400, 300) },
        novaChave,
      ),
    );
    if (r.situacao !== 'enviada') throw new Error(r.situacao);
    const outra = await conta(d);
    expect(await d.naEmpresa(outra, (repos) => excluirFoto(repos, loja, r.arquivo.id))).toBe(false);
    expect(loja.chaves()).toHaveLength(2);
    expect(await d.naEmpresa(ctx, (repos) => excluirFoto(repos, loja, r.arquivo.id))).toBe(true);
    expect(loja.chaves()).toEqual([]);
    expect(await d.naEmpresa(ctx, (repos) => fotoParaLer(repos, r.arquivo.id))).toBeUndefined();
    expect(await d.naEmpresa(ctx, (repos) => excluirFoto(repos, loja, r.arquivo.id))).toBe(false);
  });
});

describe('limite de envios', () => {
  it(`deixa ${ENVIOS_POR_JANELA} envios por pessoa na janela e libera depois`, async () => {
    const d = criarDadosEmMemoria();
    const pessoa = randomUUID();
    const outra = randomUUID();
    for (let i = 0; i < ENVIOS_POR_JANELA; i++) {
      expect(await podeEnviarFoto(d.tentativasLogin, pessoa)).toBe(true);
      await contarEnvioDeFoto(d.tentativasLogin, pessoa);
    }
    expect(await podeEnviarFoto(d.tentativasLogin, pessoa)).toBe(false);
    expect(await podeEnviarFoto(d.tentativasLogin, outra)).toBe(true);
    const depois = new Date(Date.now() + JANELA_DE_ENVIOS_MS + 60_000);
    expect(await podeEnviarFoto(d.tentativasLogin, pessoa, depois)).toBe(true);
  });
});

describe('foto ligada ao dia do diário (#72)', () => {
  const envio = (obraId: string, dataDoDiario: string) => ({
    obraId,
    dataDoDiario,
    hoje: HOJE,
    foto: imagem(10),
    miniatura: imagem(5, 400, 300),
  });

  it('grava o dia do diário aberto, não o de hoje', async () => {
    const { d, loja, ctx, obra } = await cenario();
    const r = await d.naEmpresa(ctx, (repos) =>
      enviarFoto(repos, loja, envio(obra.id, '2026-12-10'), novaChave),
    );
    expect(r.situacao === 'enviada' && r.arquivo.dataDoDiario).toBe('2026-12-10');
  });

  it('recusa dia futuro ou antes de 2000, sem gravar no armazenamento', async () => {
    const { d, loja, ctx, obra } = await cenario();
    for (const dia of ['2026-12-12', '1999-12-31']) {
      const r = await d.naEmpresa(ctx, (repos) => enviarFoto(repos, loja, envio(obra.id, dia), novaChave));
      expect(r).toEqual({ situacao: 'dia_invalido' });
    }
    expect(loja.chaves()).toEqual([]);
  });

  it('move a foto para outro dia da mesma obra', async () => {
    const { d, loja, ctx, obra } = await cenario();
    const r = await d.naEmpresa(ctx, (repos) => enviarFoto(repos, loja, envio(obra.id, HOJE), novaChave));
    if (r.situacao !== 'enviada') throw new Error('não enviou');
    const mover = (obraId: string, dia: string) =>
      d.naEmpresa(ctx, (repos) => moverFotoParaODia(repos, obraId, r.arquivo.id, dia, HOJE));
    expect(await mover(obra.id, '2026-12-12')).toBe('dia_invalido');
    expect(await mover(randomUUID(), '2026-12-09')).toBe('sem_foto');
    expect(await mover(obra.id, '2026-12-09')).toBe('movida');
    const lida = await d.naEmpresa(ctx, (repos) => repos.arquivos.buscar(r.arquivo.id));
    expect(lida?.dataDoDiario).toBe('2026-12-09');
  });

  it('não move foto de obra arquivada nem de outra empresa', async () => {
    const { d, loja, ctx, obra } = await cenario();
    const r = await d.naEmpresa(ctx, (repos) => enviarFoto(repos, loja, envio(obra.id, HOJE), novaChave));
    if (r.situacao !== 'enviada') throw new Error('não enviou');
    const outra = await conta(d);
    expect(
      await d.naEmpresa(outra, (repos) =>
        moverFotoParaODia(repos, obra.id, r.arquivo.id, '2026-12-09', HOJE),
      ),
    ).toBe('sem_foto');
    await d.naEmpresa(ctx, (repos) => repos.obras.arquivar(obra.id));
    expect(
      await d.naEmpresa(ctx, (repos) => moverFotoParaODia(repos, obra.id, r.arquivo.id, '2026-12-09', HOJE)),
    ).toBe('sem_foto');
  });
});

describe('ligar as fotos do formulário ao dia salvo (#72)', () => {
  const envio = (obraId: string, dataDoDiario: string) => ({
    obraId,
    dataDoDiario,
    hoje: HOJE,
    foto: imagem(3000),
    miniatura: imagem(200, 400, 300),
  });

  it('leva as fotos para o dia salvo, sem contar repetidas nem as que não existem', async () => {
    const { d, loja, ctx, obra } = await cenario();
    const ids = await d.naEmpresa(ctx, async (repos) => {
      const ids: string[] = [];
      for (const dia of [HOJE, '2026-12-10']) {
        const r = await enviarFoto(repos, loja, envio(obra.id, dia), novaChave);
        if (r.situacao !== 'enviada') throw new Error('não enviou');
        ids.push(r.arquivo.id);
      }
      return ids;
    });
    const ligadas = await d.naEmpresa(ctx, (repos) =>
      ligarFotosAoDia(repos, obra.id, [...ids, ids[0]!, randomUUID()], '2026-12-09', HOJE),
    );
    expect(ligadas).toBe(2);
    const dias = await d.naEmpresa(ctx, async (repos) =>
      Promise.all(ids.map(async (id) => (await repos.arquivos.buscar(id))?.dataDoDiario)),
    );
    expect(dias).toEqual(['2026-12-09', '2026-12-09']);
  });

  it('não mexe em foto de outra obra nem leva para dia futuro', async () => {
    const { d, loja, ctx, obra } = await cenario();
    const outra = await d.naEmpresa(ctx, (r) => r.obras.criar({ nome: 'Outra obra' }));
    const r = await d.naEmpresa(ctx, (repos) => enviarFoto(repos, loja, envio(outra.id, HOJE), novaChave));
    if (r.situacao !== 'enviada') throw new Error('não enviou');
    expect(
      await d.naEmpresa(ctx, (repos) => ligarFotosAoDia(repos, obra.id, [r.arquivo.id], HOJE, HOJE)),
    ).toBe(0);
    expect(
      await d.naEmpresa(ctx, (repos) => ligarFotosAoDia(repos, outra.id, [r.arquivo.id], '2026-12-12', HOJE)),
    ).toBe(0);
    expect((await d.naEmpresa(ctx, (repos) => repos.arquivos.buscar(r.arquivo.id)))?.dataDoDiario).toBe(HOJE);
  });
});
