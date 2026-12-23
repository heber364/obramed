import { photos as T } from '@/i18n/pt-BR/photos';
import { FotoRecusada, type Preparada } from './upload-queue';

// Envio de uma foto já reduzida para a rota da app (#13), com o progresso.
// Sem React: a galeria e o "Fotos do dia" do diário (#72) usam o mesmo.

export interface OpcoesDoEnvio {
  /** Dia do diário a ligar a foto (AAAA-MM-DD), lido na hora do envio. Sem ele, o servidor usa hoje. */
  dia?: () => string;
  /** O servidor gravou: id da foto nova e o dia mandado. */
  aoSubir?: (id: string, dia: string | undefined) => void;
}

function lerJson(texto: string): unknown {
  try {
    return JSON.parse(texto);
  } catch {
    // Sem JSON: provavelmente a sessão venceu e veio a tela de entrar.
    return undefined;
  }
}

export function subirPara(obraId: string, opcoes: OpcoesDoEnvio = {}) {
  return (p: Preparada, aoProgredir: (percentual: number) => void) =>
    new Promise<void>((ok, falha) => {
      const dia = opcoes.dia?.();
      const corpo = new FormData();
      corpo.append('foto', p.foto, 'foto.jpg');
      corpo.append('miniatura', p.miniatura, 'miniatura.jpg');
      if (dia) corpo.append('dia', dia);
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `/obras/${obraId}/fotos/enviar`);
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) aoProgredir(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onerror = () => falha(new Error(T.uploadErrors.offline));
      xhr.onload = () => {
        const lido = lerJson(xhr.responseText);
        const campo = (nome: string) =>
          lido && typeof lido === 'object' && nome in lido
            ? (lido as Record<string, unknown>)[nome]
            : undefined;
        if (xhr.status === 201) {
          const id = campo('id');
          if (typeof id === 'string') opcoes.aoSubir?.(id, dia);
          return ok();
        }
        const erro = campo('erro');
        const mensagem = typeof erro === 'string' ? erro : undefined;
        if (xhr.status === 400) return falha(new FotoRecusada(mensagem ?? T.uploadErrors.unreadable));
        falha(new Error(mensagem ?? T.uploadErrors.signIn));
      };
      xhr.send(corpo);
    });
}
