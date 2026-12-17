'use client';

import { IconeCalendario } from '@/app/icones';
import { formatarData } from '@/lib/datas';
import { abrirCalendarioNoComputador } from '../../diario/campo-da-data';

/** "Hoje, 16/12" ou "10/12/2026". */
export function rotuloDaData(data: string, hoje: string): string {
  return data === hoje ? `Hoje, ${data.slice(8, 10)}/${data.slice(5, 7)}` : formatarData(data);
}

/**
 * Data do lançamento (bug #65). Mesmo conserto do diário (#53): o campo de
 * data do navegador fica invisível por cima do botão, e o toque cai nele.
 * Abrir um campo escondido por código (showPicker) não funciona em todo celular.
 */
export function DataDoLancamento({
  data,
  hoje,
  aoTrocar,
}: {
  data: string;
  hoje: string;
  aoTrocar: (nova: string) => void;
}) {
  const rotulo = rotuloDaData(data, hoje);
  return (
    <div className="campo-da-data">
      <span className="botao botao--secundario" aria-hidden="true">
        <IconeCalendario />
        <span>{rotulo}</span>
      </span>
      <input
        className="campo-da-data__entrada"
        type="date"
        name="data"
        value={data}
        max="9999-12-31"
        aria-label={`Data: ${rotulo}. Toque para trocar.`}
        onClick={abrirCalendarioNoComputador}
        onChange={(e) => aoTrocar(e.currentTarget.value || hoje)}
      />
    </div>
  );
}
