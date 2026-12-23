'use client';

import type { MouseEvent, Ref } from 'react';
import { IconeCalendario } from '@/app/icons';
import { dailyLog as T } from '@/i18n/pt-BR/daily-log';
import { rotuloLongoDoDia } from '@/lib/dates';

/**
 * No computador, clicar no campo de data só marca o dia; o calendário abre por
 * código. No celular, o toque no campo já abre o calendário do aparelho.
 */
export function abrirCalendarioNoComputador(evento: MouseEvent<HTMLInputElement>) {
  if (!window.matchMedia('(pointer: fine)').matches) return;
  try {
    evento.currentTarget.showPicker();
  } catch {
    // Sem showPicker, a pessoa digita a data no próprio campo.
  }
}

/**
 * Data do dia no diário (#14, bug #53). O campo de data do navegador fica
 * invisível por cima do botão: quem toca em "trocar" toca no próprio campo, e
 * o celular abre o calendário dele. Abrir um campo escondido por código
 * (showPicker) não funciona em todo celular.
 */
export function CampoDaData({
  data,
  hoje,
  erro,
  aoTrocar,
  entradaRef,
}: {
  data: string;
  hoje: string;
  erro?: string;
  aoTrocar: (nova: string) => void;
  entradaRef?: Ref<HTMLInputElement>;
}) {
  const rotulo = rotuloLongoDoDia(data, hoje);

  return (
    <div className="campo">
      <div className="campo-da-data">
        <span className="botao botao--secundario" aria-hidden="true">
          <IconeCalendario />
          <span>{rotulo}</span>
          <span className="botao__trocar">{T.form.change}</span>
        </span>
        <input
          ref={entradaRef}
          className="campo-da-data__entrada"
          type="date"
          name="data"
          value={data}
          max={hoje}
          aria-label={T.form.dateLabel(rotulo)}
          aria-invalid={erro ? true : undefined}
          aria-describedby={erro ? 'dia-erro-data' : undefined}
          onClick={abrirCalendarioNoComputador}
          onChange={(e) => aoTrocar(e.currentTarget.value || hoje)}
        />
      </div>
      {erro && (
        <p id="dia-erro-data" className="campo__erro">
          {erro}
        </p>
      )}
    </div>
  );
}
