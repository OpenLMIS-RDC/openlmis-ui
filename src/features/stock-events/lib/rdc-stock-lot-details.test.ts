import { expect, it } from 'vitest';
import { formatDateValue } from '@/components/form/date-value';
import { newEventLine } from '@/features/stock-events/lib/event-form';
import { filterEventLines } from '@/features/stock-events/lib/line-filter';
import { lotManufacturer } from '@/features/stock-events/lib/lot-manufacturer';

const orderable = {
  id: 'product',
  productCode: 'P',
  fullProductName: 'Product',
  identifiers: { tradeItem: 'product-trade' },
};
const lot = {
  id: 'lot',
  lotCode: 'LOT',
  expirationDate: null,
  tradeItemId: 'lot-trade',
  manufactureDate: '2025-01-15',
};

it('looks up the manufacturer on the lot first and falls back to the product trade item', () => {
  const product = ['product-trade', 'Product Manufacturer'] as const;
  expect(
    lotManufacturer(new Map([product, ['lot-trade', 'Lot Manufacturer']]), { orderable, lot }),
  ).toBe('Lot Manufacturer');
  expect(lotManufacturer(new Map([product]), { orderable, lot })).toBe('Product Manufacturer');
  expect(lotManufacturer(new Map(), { orderable, lot })).toBeUndefined();
});

it('finds a reloaded line by its localized manufacture date and accepts older lot copies', () => {
  const line = newEventLine({ orderable, lot, stockOnHand: 5 }, undefined, '2026-10-07', {
    kind: 'adjustment',
    productHasLots: true,
  });
  const downloaded = structuredClone(line);
  const old = { ...line, key: 'old', lot: { ...lot, manufactureDate: undefined } };
  const display = (value: string) => formatDateValue(value, 'fr');
  expect(filterEventLines([downloaded, old], display(lot.manufactureDate), [], display)).toEqual([
    downloaded,
  ]);
});
