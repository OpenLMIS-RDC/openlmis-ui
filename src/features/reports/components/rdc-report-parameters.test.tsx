import { QueryClient } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { fetchParameterOptions, generateReport } from '@/features/reports/api/api';
import { ReportParametersForm } from '@/features/reports/components/report-parameters-form';
import type { ReportTemplate } from '@/features/reports/lib/types';
import { renderPage } from '@/test-utils/render-page';
import { reportParameter } from '@/test-utils/report-templates';

vi.mock('@/features/reports/api/api', async (original) => ({
  ...(await original<typeof import('@/features/reports/api/api')>()),
  fetchParameterOptions: vi.fn(),
  generateReport: vi.fn(),
}));

const template = { id: 'issues', name: 'Issues Report' };

afterEach(() => vi.resetAllMocks());

function renderReport(templateParameters: ReportTemplate['templateParameters']) {
  renderPage(
    <ReportParametersForm
      module="common"
      template={{ ...template, templateParameters }}
      userId="user-1"
    />,
    { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
  );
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
