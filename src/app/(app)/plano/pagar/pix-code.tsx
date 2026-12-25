'use client';

import { useEffect, useRef, useState } from 'react';
import { PIX } from '@/domain/rules/plan-notices';
import { CheckIcon } from '@/app/icons';

/** The copy-and-paste Pix code with the copy button. */
export function PixCode({ code: code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const outputRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 3000);
    return () => clearTimeout(t);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      // No clipboard permission: select it so it can be copied by hand.
      const output = outputRef.current;
      if (output) window.getSelection()?.selectAllChildren(output);
    }
  }

  return (
    <div className="pilha">
      <p ref={outputRef} className="pix__codigo">
        {code}
      </p>
      <button className="botao" type="button" onClick={copy}>
        {copied ? <CheckIcon /> : null}
        {copied ? PIX.copied : PIX.copy}
      </button>
      <p className="visualmente-escondido" role="status">
        {copied ? PIX.copied : ''}
      </p>
    </div>
  );
}
