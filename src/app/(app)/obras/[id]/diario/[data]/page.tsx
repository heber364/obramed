import Link from 'next/link';
import { FaixaSoConsulta, LinkDeEditar, obraEstaSoConsulta } from '@/app/planos/so-consulta';
import { IconeEditar, IconeEquipe, IconeVoltar } from '@/app/icones';
import { rotuloDoClima, textoDaEquipe } from '@/dominio/regras/diario';
import { diaEMes, rotuloCurtoDoDia } from '@/lib/datas';
import { carregarDiaAberto } from '../carregar';
import { CompartilharODiario } from '../compartilhar-o-diario';
import { FotosDoDiaAberto } from '../fotos-do-dia-aberto';
import { IconeDoClima } from '../icone-do-clima';
import { rodapeDoDia, semCadastro } from '../textos';

export default async function DiaDoDiario({ params }: { params: Promise<{ id: string; data: string }> }) {
  const { id, data } = await params;
  const { obra, registro, quem, fotos, compartilhar } = await carregarDiaAberto(id, data);
  const avulsos = Math.max(0, registro.equipe - quem.length);
  const soConsulta = await obraEstaSoConsulta(obra.id);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link className="botao-icone" href={`/obras/${obra.id}/diario`} aria-label="Voltar para o diário">
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{rotuloCurtoDoDia(registro.data)}</h1>
          <p className="cabecalho-tela__sub">{obra.nome}</p>
        </div>
        <CompartilharODiario
          obraId={obra.id}
          data={registro.data}
          diaCurto={diaEMes(registro.data)}
          {...compartilhar}
        />
      </header>
      {soConsulta && <FaixaSoConsulta />}

      <div className="pilha">
        <div className="dia-resumo">
          <section className="card" aria-label="Clima">
            <p className="card__rotulo">Clima</p>
            <p className="dia-resumo__valor">
              <IconeDoClima clima={registro.clima} />
              {rotuloDoClima(registro.clima)}
            </p>
          </section>
          <section className="card" aria-label="Equipe">
            <p className="card__rotulo">Equipe</p>
            <p className="dia-resumo__valor">
              <IconeEquipe />
              {textoDaEquipe(registro.equipe)}
            </p>
          </section>
        </div>

        {quem.length > 0 && (
          <section className="pilha pilha--estreita" aria-labelledby="dia-quem">
            <h2 id="dia-quem" className="grupo-dia__titulo">
              Quem esteve na obra
            </h2>
            <ul className="quem-esteve">
              {quem.map((p, i) => (
                <li key={i}>
                  <strong>{p.nome}</strong>
                  <span>{p.funcao}</span>
                </li>
              ))}
              {avulsos > 0 && (
                <li>
                  <strong>{semCadastro(avulsos)}</strong>
                  <span>{avulsos === 1 ? 'avulso' : 'avulsos'}</span>
                </li>
              )}
            </ul>
          </section>
        )}

        {fotos.length > 0 && <FotosDoDiaAberto obraId={obra.id} fotos={fotos} podeApagar={!soConsulta} />}

        <section className="pilha pilha--estreita" aria-labelledby="dia-feito">
          <h2 id="dia-feito" className="grupo-dia__titulo">
            O que foi feito
          </h2>
          <p className="texto-do-dia">{registro.servicos}</p>
        </section>

        <p className="campo__ajuda">{rodapeDoDia(registro)}</p>

        <div className="barra-acoes">
          <LinkDeEditar
            soConsulta={soConsulta}
            className="botao botao--secundario"
            href={`/obras/${obra.id}/diario/${registro.data}/editar`}
          >
            <IconeEditar />
            Editar este dia
          </LinkDeEditar>
        </div>
      </div>
    </main>
  );
}
