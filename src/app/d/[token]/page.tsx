import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { IconeEquipe } from '@/app/icones';
import { IconeDoClima } from '@/app/(app)/obras/[id]/diario/icone-do-clima';
import type { DiaDoLink } from '@/dominio/entidades';
import { textoDasFuncoes } from '@/dominio/regras/funcoes-do-dia';
import { rotuloDoClima, textoDaEquipe } from '@/dominio/regras/diario';
import { hojeEmSaoPaulo } from '@/lib/datas';
import { formatarReais } from '@/lib/dinheiro';
import { diaAntesValido, obraDoToken } from './ler';
import { fotosDoCard, linhaDaEmpresa, rotuloDoDiaPublico, textoDaAtualizacao, textoDaFoto } from './textos';

// Página que o dono abre pelo WhatsApp (#15). Renderizada no servidor e sem
// JavaScript próprio: funciona em celular velho e internet ruim. Os
// cabeçalhos (no-referrer, noindex, no-store) vêm do next.config, e o limite
// por IP do src/proxy.ts.

export const dynamic = 'force-dynamic';

interface Props {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ antes?: string | string[] }>;
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { token } = await params;
  const obra = await obraDoToken(token, diaAntesValido((await searchParams).antes));
  if (!obra) return { title: 'OBRAMED' };
  return {
    title: `${obra.obra} · OBRAMED`,
    openGraph: {
      title: `${obra.obra} · acompanhamento da obra`,
      description: 'Andamento, total gasto e diário com fotos.',
    },
  };
}

export default async function PaginaDoDono({ params, searchParams }: Props) {
  const { token } = await params;
  const antes = diaAntesValido((await searchParams).antes);
  const obra = await obraDoToken(token, antes);
  if (!obra) notFound();
  const hoje = hojeEmSaoPaulo();
  const base = `/d/${token}`;
  const ultimo = obra.dias.at(-1)?.data;

  return (
    <main className="pagina-publica__conteudo">
      <section className="pagina-publica__abertura">
        <p className="card__rotulo">Acompanhamento da obra</p>
        <h1 className="pagina-publica__nome">{obra.obra}</h1>
        <p>{linhaDaEmpresa(obra.empresa, obra.inicio)}</p>
        {obra.atualizadoEm && (
          <p className="pagina-publica__atualizado">{textoDaAtualizacao(obra.atualizadoEm)}</p>
        )}
      </section>

      <div className="pilha">
        {obra.percentual !== null && (
          <section className="card" aria-labelledby="pronta-rotulo">
            <p className="card__rotulo" id="pronta-rotulo">
              Obra pronta
            </p>
            <p className="pagina-publica__percentual">{obra.percentual}%</p>
            <span
              className="progresso progresso--grande"
              role="progressbar"
              aria-labelledby="pronta-rotulo"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={obra.percentual}
            >
              <span className="progresso__barra" style={{ width: `${obra.percentual}%` }} />
            </span>
          </section>
        )}

        <section className="card card--destaque" aria-labelledby="gasto-rotulo">
          <p className="card__rotulo" id="gasto-rotulo">
            Total gasto até hoje
          </p>
          <p className="card__numero">
            <span className="card__cifrao">R$</span>
            {formatarReais(obra.totalGastoCentavos)}
          </p>
        </section>

        <section className="pilha" aria-labelledby="diario-titulo">
          <h2 id="diario-titulo">Diário da obra</h2>
          {obra.dias.length === 0 && !antes ? (
            <div className="vazio">
              <p className="vazio__titulo">O diário começa em breve</p>
              <p>
                Cada dia de trabalho aparece aqui, com o clima, quem esteve na obra, o que foi feito e fotos.
              </p>
            </div>
          ) : (
            <ol className="pilha lista-limpa">
              {obra.dias.map((dia) => (
                <li key={dia.data}>
                  <DiaPublico dia={dia} hoje={hoje} base={base} />
                </li>
              ))}
            </ol>
          )}
          {obra.maisDias && ultimo && (
            <a className="botao botao--secundario" href={`${base}?antes=${ultimo}`}>
              Ver dias anteriores
            </a>
          )}
          {antes && (
            <a className="card__link" href={base}>
              Voltar aos dias mais novos
            </a>
          )}
        </section>
      </div>
    </main>
  );
}

function DiaPublico({ dia, hoje, base }: { dia: DiaDoLink; hoje: string; base: string }) {
  const { mostrar, resto } = fotosDoCard(dia.fotos.length);
  const titulo = `dia-${dia.data}`;
  return (
    <article className="card dia-publico" aria-labelledby={titulo}>
      <h3 className="card__rotulo" id={titulo}>
        {rotuloDoDiaPublico(dia.data, hoje)}
      </h3>
      <p className="dia-publico__linha">
        <span>
          <IconeDoClima clima={dia.clima} />
          {rotuloDoClima(dia.clima)}
        </span>
        <span>
          <IconeEquipe />
          {dia.equipe === 0 ? 'Ninguém na obra' : `${textoDaEquipe(dia.equipe)} na obra`}
        </span>
      </p>
      {dia.funcoes.length > 0 && (
        <p className="dia-publico__funcoes">{textoDasFuncoes(dia.funcoes, dia.equipe)}</p>
      )}
      <p className="dia-publico__servicos">{dia.servicos}</p>
      {dia.fotos.length > 0 && (
        <ul className="dia-publico__fotos lista-limpa">
          {dia.fotos.slice(0, mostrar).map((id, i) => (
            <li key={id}>
              <a href={`${base}/foto/${id}`}>
                {/* eslint-disable-next-line @next/next/no-img-element -- miniatura servida pela rota do link, sem otimizador */}
                <img
                  src={`${base}/foto/${id}/miniatura`}
                  alt={textoDaFoto(dia.data, i + 1, dia.fotos.length)}
                  loading="lazy"
                  decoding="async"
                />
              </a>
            </li>
          ))}
          {resto > 0 && dia.fotos[mostrar] && (
            <li>
              <a className="dia-publico__mais" href={`${base}/foto/${dia.fotos[mostrar]}`}>
                +{resto}
                <span className="so-leitor"> fotos deste dia</span>
              </a>
            </li>
          )}
        </ul>
      )}
    </article>
  );
}
