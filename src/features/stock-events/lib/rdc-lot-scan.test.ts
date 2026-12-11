import { expect, it } from 'vitest';
import { receiveScanProduct } from '@/features/stock-events/lib/scan-products';
import { resolveScan } from '@/lib/stock-scan';

const orderable = {
  id: 'p',
  productCode: 'P',
  fullProductName: 'Product',
  identifiers: { tradeItem: 'trade' },
};
const lotless = { orderable, lot: null, stockOnHand: 5 };
it('refuses to add lotless stock from a scan but counts an existing lotless line', () => {
  const options = {
    tradeItemId: 'trade',
    scan: { gtin: 'barcode' },
    products: [{ orderable, cards: [lotless] }],
    policy: { allowsNewLot: false } as const,
  };
  expect(resolveScan({ ...options, lines: [] })).toEqual({
    type: 'refuse',
    reason: 'noLotsDefined',
    params: {},
  });
  expect(resolveScan({ ...options, lines: [{ ...lotless, key: 'saved' }] })).toEqual({
    type: 'count',
    lineKey: 'saved',
  });
});

it('can add a scanned Receive lot before any lots exist for the product', () => {
  const found = receiveScanProduct({ orderable }, [], {});
  if (found.type !== 'found') throw new Error('Expected the approved product to be found');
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
});
