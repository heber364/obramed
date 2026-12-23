'use client';

import { IconeCalendario } from '@/app/icons';
import { money as T } from '@/i18n/pt-BR/money';
import { formatarData } from '@/lib/dates';
import { abrirCalendarioNoComputador } from '../../diario/date-field';

/** "Hoje, 16/12" ou "10/12/2026". */
export function rotuloDaData(data: string, hoje: string): string {
  return data === hoje ? T.flow.today(`${data.slice(8, 10)}/${data.slice(5, 7)}`) : formatarData(data);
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
        aria-label={T.flow.dateAria(rotulo)}
        onClick={abrirCalendarioNoComputador}
        onChange={(e) => aoTrocar(e.currentTarget.value || hoje)}
      />
    </div>
  );
}
