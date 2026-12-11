import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { expect, it, onTestFinished } from 'vitest';
import { resolveColumnVisibility } from '@/components/data-table/responsive-columns';
import { formatDateValue } from '@/components/form/date-value';
import { DeviceEventLines } from '@/features/stock-events/components/device-event-lines';
import {
  eventFitColumns,
  eventHideableColumns,
} from '@/features/stock-events/components/event-line-table';
import { newEventLine } from '@/features/stock-events/lib/event-form';
import type { DeviceEvent } from '@/features/stock-events/lib/stock-event-sync';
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
  onTestFinished(() => onlineManager.setOnline(wasOnline));
  const client = new QueryClient();
  client.setQueryData(queryKeys.tradeItems.list({ ids: ['trade'] }), [
    { id: 'trade', manufacturerOfTradeItem: 'Previously Loaded Manufacturer' },
  ]);
  render(
    <QueryClientProvider client={client}>
      <DeviceEventLines event={event} />
    </QueryClientProvider>,
  );
  expect(screen.getByText(formatDateValue(manufactureDate, 'en'))).toBeVisible();
  expect(screen.queryByText('Previously Loaded Manufacturer')).not.toBeInTheDocument();
});

it.each(['adjustment', 'issue', 'receive', 'unpack'] as const)(
  'keeps lot details visible by default in the %s desktop table and lets View hide them',
  (kind) => {
    const columns = eventHideableColumns(kind);
    expect(resolveColumnVisibility(columns, {}, 672)).toMatchObject({
      manufactureDate: true,
      manufacturer: true,
    });
    expect(
      resolveColumnVisibility(columns, { manufactureDate: false, manufacturer: false }, 672),
    ).toMatchObject({ manufactureDate: false, manufacturer: false });
    expect(eventFitColumns(kind).map(({ id }) => id)).not.toContain('manufactureDate');
    expect(eventFitColumns(kind).map(({ id }) => id)).not.toContain('manufacturer');
  },
);
