import { expect, it } from 'vitest';
import {
  ADD_NEW_LOT,
  eventLotOptions,
  receiveLotOptions,
} from '@/features/stock-events/lib/products';
import { receiveScanProduct } from '@/features/stock-events/lib/scan-products';
import { resolveScan } from '@/lib/stock-scan';

const orderable = {
  id: 'p',
  productCode: 'P',
  fullProductName: 'Product',
  identifiers: { tradeItem: 'trade' },
};
const lotless = { orderable, lot: null, stockOnHand: 5 };
const lot = { id: 'lot', lotCode: 'A', expirationDate: null };

it('excludes lotless stock and leaves only the real lot available for auto-selection', () => {
  expect(eventLotOptions([lotless])).toEqual([]);
  expect(eventLotOptions([lotless, { ...lotless, lot }]).map(({ value }) => value)).toEqual([
    'lot',
  ]);
});

it('offers a sole Add New Lot option for a product without lots only when authorized', () => {
  expect(receiveLotOptions({ orderable }, [], {}, false)).toEqual([]);
  expect(receiveLotOptions({ orderable }, [], {}, true).map(({ value }) => value)).toEqual([
    ADD_NEW_LOT,
  ]);
  expect(receiveLotOptions({ orderable }, [lot], {}, false).map(({ value }) => value)).toEqual([
    'lot',
  ]);
});

it.each([[[]], [[lotless]]])(
  'reports a product without lots but can increment a saved lotless line with cards %j',
  (cards) => {
    const options = {
      tradeItemId: 'trade',
      scan: { gtin: 'barcode' },
      products: [{ orderable, cards }],
      policy: { allowsNewLot: false } as const,
    };
    expect(resolveScan({ ...options, lines: [] })).toMatchObject({
      type: 'refuse',
      reason: 'noLotsDefined',
    });
    expect(resolveScan({ ...options, lines: [{ ...lotless, key: 'saved' }] })).toEqual({
      type: 'count',
      lineKey: 'saved',
    });
  },
);

it.each([{ lots: [] }, { lots: [lot] }])(
  'uses the explicit Receive template to add an unknown scanned lot',
  ({ lots }) => {
    const found = receiveScanProduct({ orderable }, lots, {});
    expect(found.type).toBe('found');
    if (found.type !== 'found') return;
    expect(found.product.cards).toHaveLength(lots.length);
    expect(
      resolveScan({
        tradeItemId: 'trade',
        scan: { gtin: 'barcode', lotCode: 'NEW' },
        products: [found.product],
        lines: [],
        policy: { allowsNewLot: true, today: '2026-10-07' },
      }),
    ).toEqual({
      type: 'add',
      card: {
        orderable,
        stockOnHand: 0,
        lot: { lotCode: 'NEW', expirationDate: null, tradeItemId: 'trade' },
      },
    });
  },
);
