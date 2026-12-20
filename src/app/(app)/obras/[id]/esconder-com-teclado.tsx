'use client';

import { useEffect } from 'react';
import { abreTeclado, alturaDoTeclado, tecladoAberto } from './teclado-aberto';

// Marca <html data-teclado="aberto"> enquanto o teclado está aberto, para o CSS
// esconder a barra flutuante (ela cobriria o campo e o botão de salvar), e põe
// a altura do teclado em --teclado-altura, para a folha do Lançar subir junto
// e o Salvar ficar acima do teclado.

export function EsconderComTeclado() {
  useEffect(() => {
    const tela = window.visualViewport;
    if (!tela) return;
    const raiz = document.documentElement;
    let larguraVista = tela.width;
    let alturaSemTeclado = tela.height;

    const conferir = () => {
      // Girar o celular muda a altura de verdade: começa a contar de novo.
      if (Math.abs(tela.width - larguraVista) > 1) {
        larguraVista = tela.width;
        alturaSemTeclado = tela.height;
      }
      alturaSemTeclado = Math.max(alturaSemTeclado, tela.height);
      const aberto = tecladoAberto({
        alturaVisivel: tela.height,
        alturaSemTeclado,
        editando: abreTeclado(document.activeElement as HTMLInputElement | null),
      });
      if (aberto) {
        raiz.dataset.teclado = 'aberto';
        const altura = alturaDoTeclado({
          alturaDaJanela: window.innerHeight,
          alturaVisivel: tela.height,
          deslocamento: tela.offsetTop,
        });
        raiz.style.setProperty('--teclado-altura', `${altura}px`);
      } else {
        delete raiz.dataset.teclado;
        raiz.style.removeProperty('--teclado-altura');
      }
    };

    tela.addEventListener('resize', conferir);
    document.addEventListener('focusin', conferir);
    document.addEventListener('focusout', conferir);
    conferir();
    return () => {
      tela.removeEventListener('resize', conferir);
      document.removeEventListener('focusin', conferir);
      document.removeEventListener('focusout', conferir);
      delete raiz.dataset.teclado;
      raiz.style.removeProperty('--teclado-altura');
    };
  }, []);
  return null;
}
