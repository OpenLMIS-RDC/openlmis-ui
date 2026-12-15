import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, renderHook, screen, waitFor } from '@testing-library/react';
import { expect, it, onTestFinished, vi } from 'vitest';
import { resolveColumnVisibility } from '@/components/data-table/responsive-columns';
import { formatDateValue } from '@/components/form/date-value';
import { DeviceEventLines } from '@/features/stock-events/components/device-event-lines';
import {
  eventFitColumns,
  eventHideableColumns,
} from '@/features/stock-events/components/event-line-table-columns';
import { useLotManufacturers } from '@/features/stock-events/hooks/use-lot-manufacturers';
import { newEventLine } from '@/features/stock-events/lib/event-form';
import type { DeviceEvent } from '@/features/stock-events/lib/stock-event-sync';
import { client } from '@/integrations/axios';
import { queryKeys } from '@/lib/key-factory';

it('displays the manufacture date from a device event and leaves the manufacturer empty offline', () => {
  const manufactureDate = '2025-01-15';
  const line = newEventLine(
    {
      orderable: { id: 'product', productCode: 'P', fullProductName: 'Product' },
      lot: {
        id: 'lot',
        lotCode: 'LOT',
        expirationDate: null,
        tradeItemId: 'trade',
        manufactureDate,
      },
      stockOnHand: 5,
    },
    undefined,
    '2026-10-07',
    { kind: 'receive', productHasLots: true },
  );
  const event: DeviceEvent = {
    kind: 'receive',
    userId: 'user',
    localEventId: 'event',
    draftId: 'draft',
    revision: 1,
    facilityId: 'facility',
    programId: 'program',
    sequence: 1,
    queuedAt: 1,
    status: 'queued',
    facility: { id: 'facility', code: 'F', name: 'Facility' },
    program: { id: 'program', code: 'P', name: 'Program' },
    lines: [structuredClone(line)],
    postBody: '',
    payload: {
      facilityId: 'facility',
      programId: 'program',
      lineItems: [
        { orderableId: 'product', lotId: 'lot', occurredDate: '2026-10-07', quantity: 1 },
      ],
    },
  };
  const wasOnline = onlineManager.isOnline();
  onlineManager.setOnline(false);
  const client = new QueryClient();
  client.setQueryData(queryKeys.tradeItems.list({ ids: ['trade'] }), [
    { id: 'trade', manufacturerOfTradeItem: 'Previously Loaded Manufacturer' },
  ]);
  const { unmount } = render(
    <QueryClientProvider client={client}>
      <DeviceEventLines event={event} />
    </QueryClientProvider>,
  );
  onTestFinished(() => {
    unmount();
    onlineManager.setOnline(wasOnline);
  });
  expect(screen.getByText(formatDateValue(manufactureDate, 'en'))).toBeVisible();
  expect(screen.queryByText('Previously Loaded Manufacturer')).not.toBeInTheDocument();
});

it('keeps Receive lot details in the desktop table unless the user hides them', () => {
  const columns = eventHideableColumns('receive');
  expect(eventFitColumns('receive').map(({ id }) => id)).toEqual([
    'productCode',
    'packSize',
    'total',
    'expiry',
  ]);
  expect(resolveColumnVisibility(columns, {}, 672)).toMatchObject({
    manufactureDate: true,
    manufacturer: true,
  });
  expect(
    resolveColumnVisibility(columns, { manufactureDate: false, manufacturer: false }, 672),
  ).toMatchObject({ manufactureDate: false, manufacturer: false });
});

it('keeps existing manufacturers while loading another trade item', async () => {
  const first = { id: 'first', manufacturerOfTradeItem: 'First Manufacturer' };
  const second = { id: 'second', manufacturerOfTradeItem: 'Second Manufacturer' };
  const response = Promise.withResolvers<{
    data: { content: (typeof first)[]; totalPages: number };
  }>();
  const get = vi.spyOn(client, 'get').mockReturnValue(response.promise);
  const queryClient = new QueryClient();
  queryClient.setQueryData(queryKeys.tradeItems.list({ ids: ['first'] }), [first]);
  const firstLine = { lot: { tradeItemId: first.id } };
  const { result, rerender } = renderHook(useLotManufacturers, {
    initialProps: [firstLine],
    wrapper: ({ children }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  });
  onTestFinished(() => get.mockRestore());
  expect(result.current.get(first.id)).toBe(first.manufacturerOfTradeItem);

  rerender([firstLine, { lot: { tradeItemId: second.id } }]);
  await waitFor(() => expect(get).toHaveBeenCalledOnce());
  expect(result.current.get(first.id)).toBe(first.manufacturerOfTradeItem);

  response.resolve({ data: { content: [first, second], totalPages: 1 } });
  await waitFor(() => expect(result.current.get(second.id)).toBe(second.manufacturerOfTradeItem));
});
