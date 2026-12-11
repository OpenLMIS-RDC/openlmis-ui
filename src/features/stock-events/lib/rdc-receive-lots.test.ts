import { AxiosError } from 'axios';
import { expect, it, onTestFinished, vi } from 'vitest';
import { quantityValue } from '@/components/form/quantity-value';
import { useLoginData } from '@/features/auth/store/login-data';
import { fetchLotsForReceiveReconciliation } from '@/features/stock-events/api/physical-inventory-api';
import {
  changeEventLot,
  type EventLine,
  eventPayload,
  newEventLine,
} from '@/features/stock-events/lib/event-form';
import { editLotSchema, newLotSchema } from '@/features/stock-events/lib/new-lot';
import type { InventoryLotBody } from '@/features/stock-events/lib/physical-inventory-lots';
import {
  prepareReceiveLots,
  ReceiveLotDraftSaveError,
} from '@/features/stock-events/lib/receive-lots';
import { createStockEventWriter } from '@/features/stock-events/lib/stock-event-autosave';
import {
  createStockEventContext,
  readStockEventDraft,
  saveStockEventDraft,
} from '@/features/stock-events/lib/stock-event-local';
import { client } from '@/integrations/axios';

const today = '2026-10-07';
const orderable = { id: 'p', productCode: 'P', fullProductName: 'Product' };
const line = (lotCode: string, manufactureDate?: string) => ({
  ...newEventLine(
    {
      orderable,
      lot: { lotCode, manufactureDate, expirationDate: null, tradeItemId: 'trade' },
      stockOnHand: 0,
    },
    undefined,
    today,
    { kind: 'receive', productHasLots: false },
  ),
  key: lotCode,
  quantity: quantityValue('1'),
});
const failed = new AxiosError('Lost response');
const resultLot = (id: string, body: InventoryLotBody) => ({ id, ...body });

it('persists each resolved id before the next creation and retries only unresolved lots', async () => {
  let saved: EventLine[] = [line('A', today), line('B', today), line('C')];
  const persist = vi.fn(async (lines: typeof saved) => {
    saved = lines;
  });
  const create = vi.fn(async (body: InventoryLotBody) => {
    if (body.lotCode === 'A') return resultLot('id-a', body);
    expect(saved[0].lot).toMatchObject({ id: 'id-a' });
    throw failed;
  });
  const lookup = vi.fn().mockResolvedValue([]);
  await expect(prepareReceiveLots(saved, create, lookup, persist)).rejects.toMatchObject({
    lotCode: 'B',
    cause: failed,
    reason: 'connection',
  });
  const body = create.mock.calls[1][0];
  expect(body).toEqual({
    lotCode: 'B',
    expirationDate: null,
    manufactureDate: today,
    tradeItemId: 'trade',
    active: true,
  });
  lookup.mockResolvedValue([
    resultLot('wrong-date', { ...body, manufactureDate: '2021-01-01' }),
    resultLot('wrong-expiry', { ...body, expirationDate: '2029-01-01' }),
    resultLot('id-b', body),
  ]);
  const prepared = await prepareReceiveLots(saved, create, lookup, persist);
  expect(create.mock.calls.map(([lot]) => lot.lotCode)).toEqual(['A', 'B', 'B']);
  expect(
    eventPayload({
      kind: 'receive',
      assignments: [],
      facilityId: 'f',
      programId: 'p',
      lines: prepared,
    }).lineItems,
  ).toMatchObject([{ lotId: 'id-a' }, { lotId: 'id-b' }, { lot: { lotCode: 'C' } }]);
});

it('resolves sibling lines together and does not reuse a lot with conflicting manufacture dates', async () => {
  const first = line('A', today);
  const sibling = { ...first, key: 'sibling' };
  const duplicate = Object.assign(new AxiosError('Duplicate'), {
    response: { status: 400, data: { messageKey: 'referenceData.error.lot.lotCode.mustBeUnique' } },
  });
  const create = vi.fn().mockRejectedValue(duplicate);
  const wrong = {
    id: 'existing',
    tradeItemId: 'trade',
    lotCode: 'a',
    expirationDate: null,
    manufactureDate: '2000-01-01',
  };
  const lookup = vi.fn().mockResolvedValue([wrong]);
  const persist = vi.fn();
  await expect(prepareReceiveLots([first, sibling], create, lookup, persist)).rejects.toMatchObject(
    { lotCode: 'A', reason: 'code-taken' },
  );
  expect(persist).not.toHaveBeenCalled();
  lookup.mockResolvedValue([{ ...wrong, manufactureDate: today }]);
  await expect(
    prepareReceiveLots([first, sibling], create, lookup, persist),
  ).resolves.toMatchObject([{ lot: { id: 'existing' } }, { lot: { id: 'existing' } }]);
  expect(create).toHaveBeenCalledTimes(2);
  expect(persist).toHaveBeenCalledTimes(1);
});

it('reports a matching code with different expiry after an unsuccessful creation', async () => {
  const serverError = Object.assign(new AxiosError('Server error'), { response: { status: 500 } });
  const create = vi.fn().mockRejectedValue(serverError);
  const lookup = vi.fn().mockResolvedValue([
    { id: 'other', lotCode: 'A', tradeItemId: 'other', manufactureDate: today },
    {
      id: 'existing',
      lotCode: 'a',
      tradeItemId: 'trade',
      manufactureDate: today,
      expirationDate: '2030-01-01',
    },
  ]);
  const persist = vi.fn();
  await expect(
    prepareReceiveLots([line('A', today)], create, lookup, persist),
  ).rejects.toMatchObject({ lotCode: 'A', reason: 'code-taken' });
  expect(persist).not.toHaveBeenCalled();
});

it('includes quarantined lots from every page during Receive reconciliation', async () => {
  const hidden = { id: 'hidden', lotCode: 'A', tradeItemId: 'trade' };
  const get = vi
    .spyOn(client, 'get')
    .mockResolvedValueOnce({
      data: { content: [], totalPages: 2 },
    })
    .mockResolvedValueOnce({
      data: { content: [hidden], totalPages: 2 },
    });
  onTestFinished(() => get.mockRestore());
  await expect(fetchLotsForReceiveReconciliation('trade')).resolves.toEqual([hidden]);
  for (const page of [0, 1]) {
    expect(get).toHaveBeenNthCalledWith(page + 1, '/lots', {
      params: { tradeItemId: 'trade', includeQuarantined: true, page, size: 100 },
    });
  }
});

it('stops after a draft save failure and reuses the created lot when reloading before retry', async () => {
  const lines = [line('A', today), line('B', today)];
  const saved = vi.fn().mockRejectedValueOnce(new Error('Draft unavailable'));
  const create = vi.fn(async (body: InventoryLotBody) => resultLot(body.lotCode, body));
  const lookup = vi.fn();
  const failed = prepareReceiveLots(lines, create, lookup, saved);
  await expect(failed).rejects.toBeInstanceOf(ReceiveLotDraftSaveError);
  await expect(failed).rejects.toMatchObject({ lotCode: 'A' });
  expect(create).toHaveBeenCalledTimes(1);

  lookup.mockResolvedValue([resultLot('A', create.mock.calls[0][0])]);
  create.mockRejectedValueOnce(new AxiosError('Lost response'));
  await expect(prepareReceiveLots(lines, create, lookup, saved)).resolves.toMatchObject([
    { lot: { id: 'A' } },
    { lot: { id: 'B' } },
  ]);
});

it('rejects future dates and conflicts, and updates every matching draft lot on Edit Lot', () => {
  const lines = [line('A', today), { ...line('A', today), key: 'sibling' }, line('B', today)];
  const schema = newLotSchema({ lines, lots: [], tradeItemId: 'trade', today });
  expect(
    schema.safeParse({ lotCode: 'C', expirationDate: '', manufactureDate: '2026-10-08' }).error
      ?.issues,
  ).toContainEqual(expect.objectContaining({ path: ['manufactureDate'] }));
  expect(
    schema.safeParse({ lotCode: 'a', expirationDate: '', manufactureDate: '2025-01-01' }).error
      ?.issues,
  ).toContainEqual(expect.objectContaining({ path: ['lotCode'] }));
  expect(
    changeEventLot(lines, 'A', {
      lotCode: 'A',
      expirationDate: '2031-02-01',
      manufactureDate: '2025-09-10',
    }).map(({ lot }) => lot?.manufactureDate),
  ).toEqual(['2025-09-10', '2025-09-10', today]);
});

it('checks a stale tab before lot creation and queues the revision with the resolved id', async () => {
  useLoginData.getState().setLoginData({
    referenceDataUserId: 'rdc-receive-lot-test',
    username: 'test',
    accessToken: 'token',
  });
  const context = createStockEventContext({ kind: 'receive', facilityId: 'f', programId: 'p' });
  const original = await saveStockEventDraft(context, undefined, [line('A', today)]);
  const active = createStockEventWriter(context, original, vi.fn());
  const stale = createStockEventWriter(context, original, vi.fn());
  const create = vi.fn(async (body: InventoryLotBody) => resultLot('resolved', body));
  await active.verifySaved();
  const prepared = await prepareReceiveLots(
    original?.lines ?? [],
    create,
    vi.fn(),
    async (lines) => {
      active.stage(lines);
      expect(await active.flush()).toBe(true);
    },
  );
  expect((await readStockEventDraft(context))?.lines).toMatchObject([{ lot: { id: 'resolved' } }]);
  await expect(stale.verifySaved()).rejects.toMatchObject({ stored: { revision: 2 } });
  const payload = eventPayload({
    kind: 'receive',
    assignments: [],
    facilityId: 'f',
    programId: 'p',
    lines: prepared,
  });
  const queued = await active.submit(payload, {
    facility: { id: 'f', code: 'F', name: 'Facility' },
    program: { id: 'p', code: 'P', name: 'Program' },
  });
  expect(queued.payload.lineItems[0]).toMatchObject({ lotId: 'resolved' });
  expect(queued.payload.lineItems[0]).not.toHaveProperty('lot');
  expect(queued.lines[0].lot).toMatchObject({ id: 'resolved', manufactureDate: today });
  expect(create).toHaveBeenCalledTimes(1);
});

it('reports a manufacture date conflict for a matching code from a draft or queued receipt', () => {
  const lot = { lotCode: 'NEW', expirationDate: null, tradeItemId: 'trade' };
  const values = { lotCode: 'NEW', expirationDate: '', manufactureDate: today };
  const options = { lines: [], lots: [], tradeItemId: 'trade', today };
  const expected = expect.objectContaining({
    path: ['manufactureDate'],
    message: 'stock-events.lot-manufacture-conflict',
  });
  expect(
    newLotSchema({ ...options, deviceLots: [lot] }).safeParse(values).error?.issues,
  ).toContainEqual(expected);
  expect(
    editLotSchema({
      ...options,
      lot: { ...lot, lotCode: 'OTHER' },
      lineKey: 'edited',
      lines: [{ key: 'other', lot }],
    }).safeParse(values).error?.issues,
  ).toContainEqual(expected);
});
