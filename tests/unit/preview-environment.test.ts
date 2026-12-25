import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PreviewBanner } from '@/app/preview-banner';
import { isPreviewEnvironment, previewRobotsHeaders } from '@/lib/preview';

describe('test environment (issue 136)', () => {
  it('only the Vercel preview counts as the test environment', () => {
    expect(isPreviewEnvironment('preview')).toBe(true);
    expect(isPreviewEnvironment('production')).toBe(false);
    expect(isPreviewEnvironment('development')).toBe(false);
    expect(isPreviewEnvironment(undefined)).toBe(false);
  });

  it('on the preview, every response asks search engines not to index', () => {
    expect(previewRobotsHeaders('preview')).toEqual([{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }]);
  });

  it('in production and locally, no robots header is added', () => {
    expect(previewRobotsHeaders('production')).toEqual([]);
    expect(previewRobotsHeaders(undefined)).toEqual([]);
  });

  it('shows the "Ambiente de teste" strip only on the preview', () => {
    const preview = renderToStaticMarkup(createElement(PreviewBanner, { vercelEnv: 'preview' }));
    expect(preview).toContain('Ambiente de teste');
    expect(preview).toContain('faixa-ambiente-de-teste');
    expect(renderToStaticMarkup(createElement(PreviewBanner, { vercelEnv: 'production' }))).toBe('');
    expect(renderToStaticMarkup(createElement(PreviewBanner, { vercelEnv: undefined }))).toBe('');
  });
});
