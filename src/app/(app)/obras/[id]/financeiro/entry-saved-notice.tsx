'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { CheckIcon } from '@/app/icons';
import { money } from '@/i18n/pt-BR/money';
import { undoEntry } from './actions';

// "Despesa de R$ 1.480,00 lançada." with Undo. Goes away after 10 s or on the next
// tap outside it, and removes ?lancado= from the URL so it does not come back on reload.

export function PostedNotice({ id, text, urlNoNotice }: { id: string; text: string; urlNoNotice: string }) {
  const router = useRouter();
  const [visible, setVisible] = useState(true);
  const noticeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!visible) return;
    const hide = () => {
      setVisible(false);
      router.replace(urlNoNotice, { scroll: false });
    };
    const time = window.setTimeout(hide, 10_000);
    const onTouch = (e: PointerEvent) => {
      if (!noticeRef.current?.contains(e.target as Node)) hide();
    };
    document.addEventListener('pointerdown', onTouch);
    return () => {
      window.clearTimeout(time);
      document.removeEventListener('pointerdown', onTouch);
    };
  }, [visible, router, urlNoNotice]);

  if (!visible) return null;
  return (
    <div ref={noticeRef} className="aviso aviso--sucesso" role="status">
      <CheckIcon />
      <p className="aviso__texto">{text}</p>
      <form action={undoEntry}>
        <input type="hidden" name="id" value={id} />
        <button type="submit" className="aviso__acao">
          {money.list.undo}
        </button>
      </form>
    </div>
  );
}
