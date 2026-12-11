import { QueryClient } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { afterEach, expect, it, onTestFinished, vi } from 'vitest';
import { useLoginData } from '@/features/auth/store/login-data';
import { fetchParameterOptions, generateReport } from '@/features/reports/api/api';
import { ReportParametersForm } from '@/features/reports/components/report-parameters-form';
import type { ReportTemplate } from '@/features/reports/lib/types';
import { httpError } from '@/test-utils/http-error';
import { renderPage } from '@/test-utils/render-page';
import { reportParameter } from '@/test-utils/report-templates';

import en from '../../../../public/locales/en.json';
import fr from '../../../../public/locales/fr.json';

vi.mock('@/features/reports/api/api', async (original) => ({
  ...(await original<typeof import('@/features/reports/api/api')>()),
  fetchParameterOptions: vi.fn(),
  generateReport: vi.fn(),
}));

const template = { id: 'issues', name: 'Issues Report' };

afterEach(() => vi.resetAllMocks());

function renderReport(
  templateParameters: ReportTemplate['templateParameters'],
  i18n?: ReturnType<typeof createInstance>,
) {
  const form = (
    <ReportParametersForm
      module="common"
      template={{ ...template, templateParameters }}
      userId="user-1"
    />
  );
  renderPage(i18n ? <I18nextProvider i18n={i18n}>{form}</I18nextProvider> : form, {
    queryClient: new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  });
}

it('loads unfiltered facilities, then uses the selected type code and accepts an empty result', async () => {
  const user = userEvent.setup();
  vi.mocked(fetchParameterOptions).mockImplementation(async ({ path }, params) => {
    if (path === '/facilityTypes') return [{ code: 'CLINIC', name: 'Clinic' }];
    return params.type ? [] : [{ name: 'Central Depot' }];
  });
  renderReport([
    reportParameter({
      name: 'facilityType',
      displayName: 'Facility Type',
      selectExpression: '/api/facilityTypes',
      selectProperty: 'name',
    }),
    reportParameter({
      name: 'facility',
      displayName: 'Facility',
      selectExpression: '/api/facilities?recurse=true',
      selectProperty: 'name',
      dependencies: [{ dependency: 'facilityType', property: 'code', placeholder: 'type' }],
    }),
  ]);

  const facility = await screen.findByRole('combobox', { name: /^Facility$/ });
  await waitFor(() => expect(facility).toBeEnabled());
  expect(fetchParameterOptions).toHaveBeenCalledWith(
    expect.objectContaining({ path: '/facilities?recurse=true' }),
    {},
    expect.any(AbortSignal),
  );
  await user.click(facility);
  await user.click(await screen.findByRole('option', { name: 'Central Depot' }));
  await user.click(screen.getByRole('combobox', { name: 'Facility Type' }));
  await user.click(await screen.findByRole('option', { name: 'Clinic' }));
  await waitFor(() =>
    expect(facility).toHaveAttribute('placeholder', 'reports.generate.no-choices'),
  );
  expect(facility).toHaveValue('');
  expect(fetchParameterOptions).toHaveBeenCalledWith(
    expect.objectContaining({ path: '/facilities?recurse=true' }),
    { type: 'CLINIC' },
    expect.any(AbortSignal),
  );
});

it('blocks report generation for a future date typed into an optional date field', async () => {
  const user = userEvent.setup();
  renderReport([
    reportParameter({ name: 'date', displayName: 'Date', description: 'datepickers' }),
  ]);
  const date = await screen.findByRole('textbox', { name: 'Date' });
  await user.type(date, '31/12/2099');
  await user.click(screen.getByRole('button', { name: 'reports.generate.submit' }));
  expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
  expect(date).toHaveAccessibleDescription('reports.generate.date-in-future');
  expect(generateReport).not.toHaveBeenCalled();
});

it.each([
  ['java.lang.String', 'F-01'],
  ['java.lang.Integer', '١٢'],
])('allows a required %s when there are no usable lookup options', async (dataType, value) => {
  const user = userEvent.setup();
  useLoginData.setState({ referenceDataUserId: 'user-1' });
  const open = vi.spyOn(window, 'open').mockReturnValue(null);
  onTestFinished(() => {
    useLoginData.setState({ referenceDataUserId: null });
    open.mockRestore();
  });
  vi.mocked(fetchParameterOptions).mockResolvedValue(
    dataType === 'java.lang.Integer' ? [{ id: 'missing-value' }, { name: null }] : [],
  );
  vi.mocked(generateReport).mockRejectedValue(httpError(400));
  renderReport([
    reportParameter({
      name: 'example',
      displayName: 'Example',
      dataType,
      required: true,
      selectExpression: '/api/facilities',
      selectProperty: 'name',
    }),
    reportParameter({
      name: 'optionalNumber',
      displayName: 'Optional Number',
      dataType: 'java.lang.Integer',
      selectExpression: '/api/facilities',
      selectProperty: 'name',
    }),
  ]);

  const input = await screen.findByRole('textbox', { name: /Example/ });
  const submit = screen.getByRole('button', { name: 'reports.generate.submit' });
  if (dataType === 'java.lang.Integer') {
    await user.type(input, 'invalid');
    await user.click(submit);
    expect(await screen.findByRole('alertdialog')).toBeVisible();
    expect(generateReport).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    await user.clear(input);
  }
  expect(await screen.findByRole('textbox', { name: 'Optional Number' })).toHaveValue('');
  await user.type(input, value);
  await user.click(submit);
  await waitFor(() =>
    expect(generateReport).toHaveBeenCalledWith(
      'common',
      'issues',
      'pdf',
      expect.objectContaining({ example: dataType === 'java.lang.Integer' ? '12' : value }),
      expect.any(AbortSignal),
    ),
  );
  expect(vi.mocked(generateReport).mock.calls[0][3]).not.toHaveProperty('optionalNumber');
});

it.each([
  ['en', 'Shipping Location'],
  ['fr', 'Structure'],
])('resolves parameter labels in %s without replacing the server fallback', async (lng, label) => {
  const i18n = createInstance();
  await i18n.init({
    lng,
    fallbackLng: 'en',
    keySeparator: false,
    resources: { en: { translation: en }, fr: { translation: fr } },
  });
  renderReport([reportParameter({ name: 'facility', displayName: 'Shipping Location' })], i18n);
  expect(await screen.findByRole('textbox', { name: label })).toBeVisible();
});
