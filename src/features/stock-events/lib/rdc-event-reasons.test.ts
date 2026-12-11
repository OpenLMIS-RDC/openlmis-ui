import { expect, it } from 'vitest';
import { quantityValue } from '@/components/form/quantity-value';
import { eventLinesSchema, newEventLine } from '@/features/stock-events/lib/event-form';

it.each(['issue', 'receive'] as const)('requires a reason for %s without a default', (kind) => {
  const today = '2026-10-07';
  const line = newEventLine(
    {
      orderable: { id: 'product', productCode: 'P', fullProductName: 'Product' },
      lot: null,
      stockOnHand: 5,
    },
    undefined,
    today,
    { kind, productHasLots: false },
  );
  const result = eventLinesSchema({ kind, today, reasons: [] }).safeParse({
    lines: [{ ...line, quantity: quantityValue('1') }],
  });
  expect(result.error?.issues).toContainEqual(
    expect.objectContaining({ path: ['lines', 0, 'reasonId'], message: 'stock-events.required' }),
  );
});
