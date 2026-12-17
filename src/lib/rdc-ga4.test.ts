import { afterEach, expect, it, vi } from 'vitest';
import { loadGoogleAnalytics } from '@/lib/google-analytics';
import { getGoogleAnalyticsTag, loadRuntimeConfig } from '@/lib/runtime-config';

const selector = 'script[src^="https://www.googletagmanager.com/gtag/js"]';

afterEach(() => {
  document.querySelector(selector)?.remove();
  vi.unstubAllGlobals();
});

it('ignores a non-GA4 tag and initializes an opt-in runtime tag once', async () => {
  for (const tag of [undefined, '', 'UA-123', 'undefined']) loadGoogleAnalytics(tag);
  expect(document.querySelector(selector)).toBeNull();

  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      Response.json({
        googleAnalyticsGa4Tag: 'G-RDC123',
        featureFlags: { GOOGLE_ANALYTICS_GA4_TAG: 'G-WRONG' },
      }),
    ),
  );
  await loadRuntimeConfig();
  const tag = getGoogleAnalyticsTag();
  loadGoogleAnalytics(tag);
  loadGoogleAnalytics(tag);
  expect(document.querySelectorAll(selector)).toHaveLength(1);
  expect(document.querySelector<HTMLScriptElement>(selector)?.src).toBe(
    'https://www.googletagmanager.com/gtag/js?id=G-RDC123',
  );
  const queue = Reflect.get(window, 'dataLayer') as IArguments[];
  expect(queue.map((command) => Array.from(command))).toEqual([
    ['js', expect.any(Date)],
    ['config', 'G-RDC123'],
  ]);
});

it.each([
  '/v2/reset-password/0b7c3f1e-1111-4222-8333-444455556666',
  '/v2/#!/resetPassword/0b7c3f1e-1111-4222-8333-444455556666',
  '/v2/Reset-Password/0b7c3f1e-1111-4222-8333-444455556666',
  '/v2/reset%2Dpassword/0b7c3f1e-1111-4222-8333-444455556666',
  '/v2/login?redirect=%2Freset-password%2F0b7c3f1e-1111-4222-8333-444455556666',
  '/v2/login?redirect=%2Fv2%2Freset%252Dpassword%2F0b7c3f1e-1111-4222-8333-444455556666',
])('stays off when a password reset link opens the app: %s', (url) => {
  const start = window.location.href;
  window.history.replaceState(null, '', url);
  loadGoogleAnalytics('G-RDC123');
  window.history.replaceState(null, '', start);
  expect(document.querySelector(selector)).toBeNull();
});

it('loads on a sign-in page that redirects to an ordinary page', () => {
  const start = window.location.href;
  window.history.replaceState(null, '', '/v2/login?redirect=%252Fhome');
  loadGoogleAnalytics('G-RDC123');
  window.history.replaceState(null, '', start);
  expect(document.querySelector(selector)).not.toBeNull();
});
