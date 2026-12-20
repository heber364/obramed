import { FaixaSoConsulta, LinkDeEditar, obraEstaSoConsulta } from '@/app/planos/so-consulta';
import { IconeDiario, IconeEditar, IconeMais, IconeOk } from '@/app/icones';
import { hojeEmSaoPaulo } from '@/lib/datas';
import { BarraDaObra } from '../barra-da-obra';
import { carregarDiario } from './carregar';
import { LinhaDoTempo } from './linha-do-tempo';
import { avisoDeSalvo, diaDaLinha } from './textos';

export default async function Diario({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ registrado?: string; atualizado?: string }>;
}) {
  const { id } = await params;
  const { obra, pagina } = await carregarDiario(id);
  const aviso = avisoDeSalvo(await searchParams);
  const hoje = hojeEmSaoPaulo();
  const vazio = pagina.registros.length === 0;
  const hojeRegistrado = pagina.registros[0]?.data === hoje;
  const hojeHref = `/obras/${obra.id}/diario/hoje`;
  const soConsulta = await obraEstaSoConsulta(obra.id);

  return (
    <main>
      <header className="cabecalho-tela">
        <h1>Diário</h1>
        <p className="cabecalho-tela__sub">{obra.nome}</p>
      </header>
      {soConsulta && <FaixaSoConsulta />}

      <div className="pilha">
        {aviso && (
          <div className="aviso aviso--sucesso" role="status">
            <IconeOk />
            <p>{aviso}</p>
          </div>
        )}

        {vazio ? (
          <div className="vazio">
            <span className="vazio__icone">
              <IconeDiario />
            </span>
            <p className="vazio__titulo">O diário está em branco</p>
            <p>
              Registre o clima, quem trabalhou e o que foi feito. Leva um minuto, e o dono da obra acompanha
              pelo link.
            </p>
            <LinkDeEditar soConsulta={soConsulta} className="botao" href={hojeHref}>
              <IconeMais />
              Registrar hoje
            </LinkDeEditar>
          </div>
        ) : (
          <>
            {!hojeRegistrado && (
              <div className="aviso aviso--hoje">
                <IconeDiario />
                <p>Hoje ainda não tem registro.</p>
              </div>
            )}
            <LinhaDoTempo
              obraId={obra.id}
              hoje={hoje}
              inicio={pagina.registros.map(diaDaLinha)}
              proximaInicial={pagina.proximaAntesDe}
            />
            <div className="barra-acoes barra-acoes--sobre-barra-inferior">
              {hojeRegistrado ? (
                <LinkDeEditar soConsulta={soConsulta} className="botao botao--secundario" href={hojeHref}>
                  <IconeEditar />
                  Editar o dia de hoje
                </LinkDeEditar>
              ) : (
                <LinkDeEditar soConsulta={soConsulta} className="botao botao--secundario" href={hojeHref}>
                  <IconeMais />
                  Registrar hoje
                </LinkDeEditar>
              )}
            </div>
          </>
        )}
      </div>

      <BarraDaObra obraId={obra.id} atual="diario" />
    </main>
  );
}
