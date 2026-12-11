import { QueryClient } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { LotFormDialog } from '@/features/lots/components/lot-form-dialog';
import { client } from '@/integrations/axios';
import { queryKeys } from '@/lib/key-factory';
import { httpError } from '@/test-utils/http-error';
import { renderPage } from '@/test-utils/render-page';

afterEach(() => vi.restoreAllMocks());

it('finds a trade item on a later page and creates an active lot with optional dates', async () => {
  const user = userEvent.setup();
  const onClose = vi.fn();
  vi.spyOn(client, 'get').mockImplementation(async (path, config) => {
    if (path !== '/orderables') throw new Error(`Unexpected GET ${path}`);
    const page = (config?.params as { page?: number } | undefined)?.page;
    const content =
      page === 0
        ? [{ id: 'kit', productCode: 'A', fullProductName: 'Vaccine Kit' }]
        : [
            {
              id: 'vaccine',
              productCode: 'VX',
              fullProductName: 'Vaccine',
              identifiers: { tradeItem: 'trade' },
            },
          ];
    return { data: { content, totalPages: 2 } };
  });
  const post = vi.spyOn(client, 'post').mockResolvedValue({ data: { lotCode: 'RDC-001' } });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const listKey = queryKeys.lots.list({});
  queryClient.setQueryData(listKey, []);
  renderPage(<LotFormDialog onClose={onClose} target="new" />, { queryClient });

  await user.click(await screen.findByRole('combobox', { name: 'adminLotAdd.product' }));
  expect(screen.queryByRole('option', { name: /Vaccine Kit/ })).not.toBeInTheDocument();
  await user.click(await screen.findByRole('option', { name: 'Vaccine (VX)' }));
  await user.type(screen.getByRole('textbox', { name: 'adminLotAdd.lotCode' }), 'RDC-001');
  await user.type(
    screen.getByRole('textbox', { name: 'adminLotAdd.lotManufactureDate' }),
    '01/11/2025',
  );
  await user.click(screen.getByRole('button', { name: 'adminLotAdd.addLot' }));

  await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  expect(post).toHaveBeenCalledExactlyOnceWith('/lots', {
    lotCode: 'RDC-001',
    tradeItemId: 'trade',
    active: true,
    manufactureDate: '2025-11-01',
    expirationDate: null,
  });
  expect(queryClient.getQueryState(listKey)?.isInvalidated).toBe(true);
});

it('shows the empty state when every orderable has no trade item', async () => {
  vi.spyOn(client, 'get').mockResolvedValue({
    data: {
      content: [{ id: 'kit', productCode: 'KIT', fullProductName: 'Kit' }],
      totalPages: 1,
    },
  });
  renderPage(<LotFormDialog onClose={vi.fn()} target="new" />);

  expect(await screen.findByPlaceholderText('adminLotAdd.noProducts')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'adminLotAdd.addLot' })).toBeDisabled();
});

it('remembers a duplicate lot code only for the refused trade item', async () => {
  const user = userEvent.setup();
  const onClose = vi.fn();
  vi.spyOn(client, 'get').mockResolvedValue({
    data: {
      content: ['A', 'B'].map((productCode) => ({
        id: productCode,
        productCode,
        fullProductName: 'Vaccine',
        identifiers: { tradeItem: `trade-${productCode}` },
      })),
      totalPages: 1,
    },
  });
  const post = vi
    .spyOn(client, 'post')
    .mockRejectedValueOnce(
      httpError(400, { messageKey: 'referenceData.error.lot.lotCode.mustBeUnique' }),
    )
    .mockResolvedValueOnce({ data: { lotCode: 'SAME' } });

  renderPage(<LotFormDialog onClose={onClose} target="new" />);
  const product = await screen.findByRole('combobox', { name: 'adminLotAdd.product' });
  await user.click(product);
  await user.click(await screen.findByRole('option', { name: 'Vaccine (A)' }));
  await user.type(screen.getByRole('textbox', { name: 'adminLotAdd.lotCode' }), 'SAME');
  const add = screen.getByRole('button', { name: 'adminLotAdd.addLot' });
  await user.click(add);
  expect(await screen.findByText('lots.form.code-taken')).toBeVisible();

  await user.click(product);
  await user.click(await screen.findByRole('option', { name: 'Vaccine (B)' }));
  await user.click(add);

  await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  expect(post).toHaveBeenLastCalledWith(
    '/lots',
    expect.objectContaining({
      lotCode: 'SAME',
      tradeItemId: 'trade-B',
    }),
  );
});
