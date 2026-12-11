import { QueryClient } from '@tanstack/react-query';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, onTestFinished, vi } from 'vitest';
import { quantityValue } from '@/components/form/quantity-value';
import { useLoginData } from '@/features/auth/store/login-data';
import {
  deploymentTimeZoneOptions,
  validSourcesOptions,
} from '@/features/reference-data/api/queries';
import {
  eventStockCardsOptions,
  eventValidReasonsOptions,
  homeStockScope,
} from '@/features/stock-events/api/queries';
import { EventEditor } from '@/features/stock-events/components/event-editor';
import { newEventLine } from '@/features/stock-events/lib/event-form';
import {
  createStockEventContext,
  readStockEventDraft,
  saveStockEventDraft,
} from '@/features/stock-events/lib/stock-event-local';
import type { DeviceEvent } from '@/features/stock-events/lib/stock-event-sync';
import { client } from '@/integrations/axios';
import { getLocalDb, LOCAL_TABLES } from '@/integrations/local-db';
import { httpError } from '@/test-utils/http-error';
import { renderPage } from '@/test-utils/render-page';

vi.mock('@/components/app-shell/app-breadcrumbs', () => ({ AppBreadcrumbs: () => null }));
vi.mock('@/features/stock-events/lib/stock-event-delivery', async (original) => ({
  ...(await original<typeof import('@/features/stock-events/lib/stock-event-delivery')>()),
  waitForStockEventReceipt: async () => ({ kind: 'queued' }),
}));

const manufactureDate = '2025-01-15';

async function openDatedReceive(facilityId: string, { canManageLots = true, typed = true } = {}) {
  const user = userEvent.setup();
  useLoginData.getState().setLoginData({
    referenceDataUserId: facilityId,
    username: 'test',
    accessToken: 'token',
  });
  vi.spyOn(client, 'get').mockImplementation(async (path) => {
    if (path === '/orderableFulfills') return { data: {} };
    if (path === '/tradeItems' || path === `/facilities/${facilityId}/approvedProducts`)
      return { data: { content: [], totalPages: 1, totalElements: 0 } };
    throw new Error(`Unexpected GET ${path}`);
  });
  const post = vi.spyOn(client, 'post');
  onTestFinished(() => {
    vi.restoreAllMocks();
    useLoginData.getState().clearLoginData();
  });

  const filter = { facilityId, programId: 'program' };
  const display = {
    facility: { id: facilityId, code: 'F', name: 'Facility' },
    program: { id: 'program', code: 'P', name: 'Program' },
  };
  const line = newEventLine(
    {
      orderable: { id: 'product', productCode: 'P', fullProductName: 'Product' },
      lot: {
        lotCode: 'A',
        manufactureDate,
        expirationDate: null,
        tradeItemId: 'trade',
        ...(typed && { manuallyEntered: true as const }),
      },
      stockOnHand: null,
    },
    undefined,
    manufactureDate,
    { kind: 'receive', productHasLots: true },
  );
  const context = createStockEventContext({ kind: 'receive', ...filter });
  await saveStockEventDraft(context, undefined, [
    { ...line, quantity: quantityValue('1'), reasonId: 'transferred', counterparty: 'hospital' },
  ]);
  const queue = getLocalDb().table<DeviceEvent>(LOCAL_TABLES.stockEventQueue);

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  const scope = homeStockScope(filter, 'type');
  queryClient.setQueryData(deploymentTimeZoneOptions().queryKey, { zone: 'UTC', read: true });
  queryClient.setQueryData(eventStockCardsOptions(filter, scope).queryKey, {
    cards: [],
    device: undefined,
  });
  queryClient.setQueryData(
    eventValidReasonsOptions({ program: 'program', facilityType: 'type' }, scope).queryKey,
    [
      {
        id: 'transferred',
        reason: {
          id: 'transferred',
          name: 'Transfer In',
          reasonType: 'CREDIT',
          reasonCategory: 'TRANSFER',
          isFreeTextAllowed: false,
          tags: [],
        },
        hidden: false,
      },
    ],
  );
  queryClient.setQueryData(validSourcesOptions(filter).queryKey, [
    {
      id: 'hospital',
      name: 'Hospital',
      programId: filter.programId,
      facilityTypeId: 'type',
      geoLevelAffinityId: null,
      node: { id: 'hospital-node', referenceId: 'hospital-facility', refDataFacility: true },
    },
  ]);

  const onSubmitted = vi.fn();
  renderPage(
    <EventEditor
      {...filter}
      kind="receive"
      facilityTypeId="type"
      username="test"
      canViewStock
      canManageLots={canManageLots}
      deviceDisplay={display}
      search={{}}
      onSearchChange={() => {}}
      onSubmitted={onSubmitted}
    >
      <h1>Receive</h1>
    </EventEditor>,
    { queryClient },
  );

  const submit = await screen.findByRole('button', { name: 'stock-events.submit' });
  await waitFor(() => expect(submit).toBeEnabled());
  await user.click(submit);
  const confirm = await screen.findByRole('button', { name: 'stock-events.confirm' });
  return { user, confirm, post, queue, onSubmitted, context };
}

it('waits for the server lot id before queueing a dated Receive draft', async () => {
  const { user, confirm, post, queue, onSubmitted } = await openDatedReceive('receive-queue');
  const lotResponse = Promise.withResolvers<{ data: { id: string } }>();
  post.mockReturnValue(lotResponse.promise);
  await user.click(confirm);

  await waitFor(() =>
    expect(post).toHaveBeenCalledExactlyOnceWith('/lots', {
      lotCode: 'A',
      manufactureDate,
      expirationDate: null,
      tradeItemId: 'trade',
      active: true,
    }),
  );
  expect(await queue.count()).toBe(0);
  lotResponse.resolve({ data: { id: 'resolved' } });

  await waitFor(() => expect(onSubmitted).toHaveBeenCalledOnce());
  const [event] = await queue.toArray();
  expect(event.payload.lineItems[0]).toMatchObject({ lotId: 'resolved' });
  expect(event.payload.lineItems[0]).not.toHaveProperty('lot');
  expect(event.lines[0].lot).toMatchObject({ id: 'resolved', manufactureDate });
});

it('refuses to create a lot when another tab edits the draft after confirmation opens', async () => {
  const { user, confirm, post, queue, context } = await openDatedReceive('receive-stale');
  post.mockResolvedValue({ data: { id: 'unexpected' } });
  const original = await readStockEventDraft(context);
  if (!original) throw new Error('Expected to find the stored Receive draft');
  const other = await saveStockEventDraft(context, original, [
    { ...original.lines[0], quantity: quantityValue('2') },
  ]);

  await user.click(confirm);

  await waitFor(() => expect(confirm).not.toBeInTheDocument());
  expect(post).not.toHaveBeenCalled();
  expect(screen.getByText('stock-events.draft-failed')).toBeVisible();
  expect(await queue.count()).toBe(0);
  expect(await readStockEventDraft(context)).toEqual(other);
});

it('leaves a created lot unqueued when another tab removes the draft during creation', async () => {
  const { user, confirm, post, queue, context } = await openDatedReceive('receive-removed');
  const lotResponse = Promise.withResolvers<{ data: { id: string } }>();
  post.mockReturnValue(lotResponse.promise);
  await user.click(confirm);
  await waitFor(() => expect(post).toHaveBeenCalledOnce());

  const original = await readStockEventDraft(context);
  if (!original) throw new Error('Expected to find the stored Receive draft');
  await saveStockEventDraft(context, original, []);
  await act(async () => lotResponse.resolve({ data: { id: 'created' } }));

  expect(await screen.findByText('stock-receive.dated-lot-draft-conflict')).toBeVisible();
  expect(post).toHaveBeenCalledOnce();
  expect(await queue.count()).toBe(0);
  expect(await readStockEventDraft(context)).toBeUndefined();
});

it('reconciles an existing dated lot found on a later page of the trade item lookup', async () => {
  const { user, confirm, post, queue, onSubmitted } = await openDatedReceive('receive-reconcile');
  post.mockRejectedValue(httpError(409));
  const get = vi.mocked(client.get);
  get
    .mockClear()
    .mockResolvedValueOnce({ data: { content: [], totalPages: 2 } })
    .mockResolvedValueOnce({
      data: {
        content: [
          {
            id: 'existing',
            lotCode: 'A',
            tradeItemId: 'trade',
            manufactureDate,
            expirationDate: null,
          },
        ],
        totalPages: 2,
      },
    });

  await user.click(confirm);
  await waitFor(() => expect(onSubmitted).toHaveBeenCalledOnce());

  for (const page of [0, 1]) {
    expect(get).toHaveBeenNthCalledWith(page + 1, '/lots', {
      params: { tradeItemId: ['trade'], page, size: 100 },
      paramsSerializer: { indexes: null },
    });
  }
  expect((await queue.toArray())[0].payload.lineItems[0]).toMatchObject({ lotId: 'existing' });
});

it.each([
  { canManageLots: false, typed: false },
  { canManageLots: true, typed: false },
  { canManageLots: false, typed: true },
])(
  'queues a dated lot as nested with LOTS_MANAGE=$canManageLots and typed=$typed',
  async (options) => {
    const { user, confirm, post, queue, onSubmitted } = await openDatedReceive(
      `receive-nested-${options.canManageLots}-${options.typed}`,
      options,
    );
    post.mockRejectedValue(httpError(403));

    await user.click(confirm);

    await waitFor(() => expect(onSubmitted).toHaveBeenCalledOnce());
    expect(post).not.toHaveBeenCalled();
    const [event] = await queue.toArray();
    expect(event.payload.lineItems[0].lot).toEqual({ lotCode: 'A' });
  },
);
