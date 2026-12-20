// Regras da folha do Lançar com o histórico do navegador (issue 117), sem DOM,
// para dar para testar. A folha é uma entrada no histórico (abrir empurra,
// voltar fecha). Com mudança, ela guarda uma entrada a mais com o mesmo
// endereço: o voltar tira só essa entrada (a tela não muda) e a folha pergunta.

export interface EstadoDoHistorico {
  /** A folha empurrou a entrada a mais e ela ainda está lá. */
  guardada: boolean;
  /** A folha já está saindo (descartar, trocar de passo). */
  saindo: boolean;
  /** Salvando: a entrada a mais sai antes, e salvar troca a folha pela tela salva. */
  salvando: boolean;
}

/** Fechar pelo ✕, Esc, fundo ou arraste: com mudança, pergunta antes. */
export function aoPedirFechar(suja: boolean): 'perguntar' | 'sair' {
  return suja ? 'perguntar' : 'sair';
}

/** Quantas entradas voltar para sair da folha: a dela e, se houver, a guardada. */
export function entradasParaSair(estado: Pick<EstadoDoHistorico, 'guardada'>): number {
  return estado.guardada ? 2 : 1;
}

/** Guardar a entrada a mais agora? Só com mudança, uma vez, e fora de pergunta, salvamento ou saída. */
export function deveGuardar(estado: EstadoDoHistorico & { suja: boolean; perguntando: boolean }): boolean {
  return estado.suja && !estado.guardada && !estado.perguntando && !estado.salvando && !estado.saindo;
}

/** O voltar tirou uma entrada: se era a guardada, a folha fica e pergunta. */
export function aoVoltar(estado: EstadoDoHistorico): 'perguntar' | 'ignorar' {
  if (estado.saindo || estado.salvando || !estado.guardada) return 'ignorar';
  return 'perguntar';
}
