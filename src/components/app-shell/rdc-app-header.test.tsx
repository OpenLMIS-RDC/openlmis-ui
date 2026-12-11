import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { afterEach, expect, it, vi } from 'vitest';
import { AppHeader } from '@/components/app-shell/app-header';
import { useLoginData } from '@/features/auth/store/login-data';
import { client } from '@/integrations/axios';
import en from '../../../public/locales/en.json';

vi.mock('@/components/app-shell/command-palette', () => ({ CommandPalette: () => null }));
vi.mock('@/components/app-shell/custom-trigger', () => ({ CustomTrigger: () => null }));
vi.mock('@/components/app-shell/nav-user', () => ({ NavUser: () => null }));
vi.mock('@/components/app-shell/sidebar-notices', () => ({
  OfflineDot: () => null,
  StatusAnnouncer: () => null,
}));

afterEach(() => {
  useLoginData.getState().clearLoginData();
  vi.restoreAllMocks();
});

it('omits the system notifications control from the signed-in header', async () => {
  onlineManager.setOnline(true);
  useLoginData.getState().setLoginData({
    referenceDataUserId: 'u1',
    username: 'ada',
    accessToken: 'token',
  });
  const get = vi.spyOn(client, 'get');
  const i18n = createInstance();
  await i18n.init({
    lng: 'en',
    resources: { en: { translation: en } },
    keySeparator: false,
    nsSeparator: false,
  });
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={cache}>
        <AppHeader />
      </QueryClientProvider>
    </I18nextProvider>,
  );

  expect(screen.getByRole('banner')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /System Notifications/ })).not.toBeInTheDocument();
  expect(get).not.toHaveBeenCalled();
});
