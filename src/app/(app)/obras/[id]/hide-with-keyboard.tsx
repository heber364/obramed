'use client';

import { useEffect } from 'react';
import { opensKeyboard, keyboardHeight, keyboardOpen } from './keyboard-open';

// Sets <html data-teclado="aberto"> while the keyboard is open, so the CSS
// hides the floating bar (it would cover the field and the save button), and sets
// the keyboard height in --teclado-altura, so the Post sheet rises along
// and Save stays above the keyboard.

export function HideWithKeyboard() {
  useEffect(() => {
    const screen = window.visualViewport;
    if (!screen) return;
    const root = document.documentElement;
    let visibleWidth = screen.width;
    let heightNoKeyboard = screen.height;

    const check = () => {
      // Rotating the phone really changes the height: start counting again.
      if (Math.abs(screen.width - visibleWidth) > 1) {
        visibleWidth = screen.width;
        heightNoKeyboard = screen.height;
      }
      heightNoKeyboard = Math.max(heightNoKeyboard, screen.height);
      const open = keyboardOpen({
        visibleHeight: screen.height,
        heightNoKeyboard,
        editing: opensKeyboard(document.activeElement as HTMLInputElement | null),
      });
      if (open) {
        root.dataset.teclado = 'aberto';
        const height = keyboardHeight({
          windowHeight: window.innerHeight,
          visibleHeight: screen.height,
          offset: screen.offsetTop,
        });
        root.style.setProperty('--teclado-altura', `${height}px`);
      } else {
        delete root.dataset.teclado;
        root.style.removeProperty('--teclado-altura');
      }
    };

    screen.addEventListener('resize', check);
    document.addEventListener('focusin', check);
    document.addEventListener('focusout', check);
    check();
    return () => {
      screen.removeEventListener('resize', check);
      document.removeEventListener('focusin', check);
      document.removeEventListener('focusout', check);
      delete root.dataset.teclado;
      root.style.removeProperty('--teclado-altura');
    };
  }, []);
  return null;
}
