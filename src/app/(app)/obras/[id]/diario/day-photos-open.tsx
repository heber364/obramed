'use client';

import { useRef } from 'react';
import { dailyLog as T } from '@/i18n/pt-BR/daily-log';
import { rotuloDaFoto, type FotoDaTela } from '../fotos/photo-helpers';
import { VisorDeFotos, type ControleDoVisor } from '../fotos/photo-viewer';

/** As fotos do dia aberto (#72): grade de 3 colunas; tocar abre o visualizador. */
export function FotosDoDiaAberto({
  obraId,
  fotos,
  podeApagar = true,
}: {
  obraId: string;
  fotos: FotoDaTela[];
  /** Obra só para consulta (#75): sem o botão de apagar no visor. */
  podeApagar?: boolean;
}) {
  const visor = useRef<ControleDoVisor>(null);
  const miniaturas = useRef(new Map<string, HTMLButtonElement>());

  return (
    <section className="pilha pilha--estreita" aria-labelledby="dia-fotos">
      <h2 id="dia-fotos" className="grupo-dia__titulo">
        {T.day.photos(fotos.length)}
      </h2>
      <ul className="fotos-grade">
        {fotos.map((foto, i) => (
          <li key={foto.id}>
            <button
              ref={(el) => {
                if (el) miniaturas.current.set(foto.id, el);
                else miniaturas.current.delete(foto.id);
              }}
              type="button"
              className="foto-miniatura"
              aria-label={rotuloDaFoto(i + 1, foto)}
              onClick={() => visor.current?.abrir(i)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- rota da app com sessão, sem otimização */}
              <img src={`/fotos/${foto.id}/miniatura`} alt="" loading="lazy" decoding="async" />
            </button>
          </li>
        ))}
      </ul>
      <VisorDeFotos
        ref={visor}
        obraId={obraId}
        fotos={fotos}
        aoFechar={(foto) => foto && miniaturas.current.get(foto.id)?.focus()}
        podeApagar={podeApagar}
      />
    </section>
  );
}
