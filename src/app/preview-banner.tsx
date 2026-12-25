import { environment } from '@/i18n/pt-BR/environment';
import { isPreviewEnvironment } from '@/lib/preview';

/** Thin strip at the top of every screen, only on the Vercel preview (issue 136). */
export function PreviewBanner({ vercelEnv = process.env.VERCEL_ENV }: { vercelEnv?: string }) {
  if (!isPreviewEnvironment(vercelEnv)) return null;
  return <div className="faixa-ambiente-de-teste">{environment.testBanner}</div>;
}
