import Link from 'next/link';
import { notFound } from 'next/navigation';
import { exigirSessao } from '@/auth/exigir-sessao';
import { IconeRelatorio, IconeVoltar } from '@/app/icones';
import { BotaoDoPro } from '@/app/planos/botao-do-pro';
import { planoDaTela } from '@/app/planos/carregar';
import { FOTOS_POR_DIA_NO_PDF } from '@/dominio/regras/diario-em-pdf';
import { contarOpcoesDoPdf } from '@/dominio/regras/opcoes-do-pdf';
import { dados } from '@/infra/dados';
import { ehDataValida, hojeEmSaoPaulo } from '@/lib/datas';
import { FormularioDoPdf, type OpcaoPronta } from './formulario-do-pdf';
import { detalheDaOpcao, TEXTOS_DA_TELA_DO_PDF as T } from './textos';

export const metadata = { title: 'PDF do diário · OBRAMED' };

// Tela "PDF do diário" (#74, D2-pdf-periodo e D2-pdf-pronto). Só do Pro; a
// rota do arquivo também recusa o Grátis, mesmo chamada direto.

export default async function TelaDoPdfDoDiario({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ dia?: string }>;
}) {
  const { id } = await params;
  const { dia: diaPedido } = await searchParams;
  const dia = diaPedido && ehDataValida(diaPedido) ? diaPedido : hojeEmSaoPaulo();
  const sessao = await exigirSessao();
  const achado = await dados().naEmpresa(sessao, async (repos) => {
    const obra = await repos.obras.buscar(id);
    if (!obra || obra.arquivadaEm) return undefined;
    const plano = await planoDaTela(repos, obra.id);
    const contagem = plano.plano === 'pro' ? await contarOpcoesDoPdf(repos, obra.id, dia) : undefined;
    return { obra, plano, contagem };
  });
  if (!achado) notFound();
  const { obra, plano, contagem } = achado;

  // Volta para o dia de onde veio, se ele está registrado; senão, para o diário.
  const voltar =
    contagem && contagem.dia.dias > 0 ? `/obras/${obra.id}/diario/${dia}` : `/obras/${obra.id}/diario`;

  const opcoes: OpcaoPronta[] | undefined =
    contagem &&
    (['dia', 'semana', 'mes'] as const).map((escolha) => ({
      escolha,
      detalhe: detalheDaOpcao(escolha, contagem[escolha].periodo, contagem[escolha].dias),
      fotos: contagem[escolha].fotos,
    }));

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link className="botao-icone" href={voltar} aria-label="Voltar">
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{T.titulo}</h1>
          <p className="cabecalho-tela__sub">{obra.nome}</p>
        </div>
      </header>

      {opcoes ? (
        <FormularioDoPdf obraId={obra.id} dia={dia} opcoes={opcoes} fotosPorDia={FOTOS_POR_DIA_NO_PDF} />
      ) : (
        <div className="pilha">
          <div className="vazio">
            <span className="vazio__icone">
              <IconeRelatorio />
            </span>
            <p>{T.soPro}</p>
          </div>
          <BotaoDoPro
            motivo="pdf"
            rotulo={T.titulo}
            icone={<IconeRelatorio />}
            testeUsado={plano.testeUsado}
            podeAssinar={plano.podeAssinar}
          />
          <Link className="botao botao--secundario" href={`/obras/${obra.id}/link-do-dono`}>
            Link do dono da obra
          </Link>
        </div>
      )}
    </main>
  );
}
