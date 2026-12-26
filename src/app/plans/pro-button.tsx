'use client';

import { useState, type ReactNode } from 'react';
import { ProInvitation } from './pro-invite';
import { ProBadge } from './pro-badge';
import type { InvitationReason } from './helpers';

/**
 * Pro feature shown on Free: dashed button with the PRO badge. Tapping it
 * opens the Pro invite, instead of hiding the feature (design of issue 75).
 */
export function ProButton({
  reason: motivo,
  label: label,
  icon: icon,
  trialUsed: testeUsado,
  canSubscribe: podeAssinar,
}: {
  reason: InvitationReason;
  label: string;
  icon?: ReactNode;
  trialUsed: boolean;
  canSubscribe: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="botao botao--secundario botao--do-pro"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        {icon}
        {label}
        <ProBadge />
      </button>
      {open && (
        <ProInvitation
          reason={motivo}
          trialUsed={testeUsado}
          canSubscribe={podeAssinar}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
