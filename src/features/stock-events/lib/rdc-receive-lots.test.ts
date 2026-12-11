import { AxiosError } from 'axios';
import { expect, it, vi } from 'vitest';
import { quantityValue } from '@/components/form/quantity-value';
import {
  changeEventLot,
  type EventLine,
  eventPayload,
  newEventLine,
} from '@/features/stock-events/lib/event-form';
import { newLotSchema } from '@/features/stock-events/lib/new-lot';
import type { InventoryLotBody } from '@/features/stock-events/lib/physical-inventory-lots';
import { prepareReceiveLots } from '@/features/stock-events/lib/receive-lots';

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
    { lotCode: 'A' },
  );
  expect(persist).not.toHaveBeenCalled();
  lookup.mockResolvedValue([{ ...wrong, manufactureDate: today }]);
  await expect(
    prepareReceiveLots([first, sibling], create, lookup, persist),
  ).resolves.toMatchObject([{ lot: { id: 'existing' } }, { lot: { id: 'existing' } }]);
  expect(create).toHaveBeenCalledTimes(2);
  expect(persist).toHaveBeenCalledTimes(1);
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
