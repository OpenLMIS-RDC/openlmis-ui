import { expect, it } from 'vitest';
import { groupPodLines, shippedDoses } from '@/features/orders/lib/pod-lines';
import {
  POD_ERRORS,
  podShippedDay,
  validatePodFooter,
  validatePodLine,
} from '@/features/orders/lib/pod-validation';

const timeZone = 'Africa/Kinshasa';
const now = new Date('2026-11-12T23:30:00Z');
const shipment = '2026-11-11T23:30:00Z';
const fields = { deliveredBy: 'Supplier', receivedBy: 'Receiver' };

it.each(['save', 'confirm'] as const)(
  'checks inclusive deployment calendar bounds on %s',
  (mode) => {
    const earliest = podShippedDay(shipment, timeZone);
    const validate = (receivedDate: string) =>
      validatePodFooter({ ...fields, receivedDate }, mode, timeZone, { earliest, now })
        .receivedDate;
    expect(validate('2026-11-11')).toBe(POD_ERRORS.beforeShipment);
    expect(validate('2026-11-12')).toBeUndefined();
    expect(validate('2026-11-13')).toBeUndefined();
    expect(validate('2026-11-14')).toBe(POD_ERRORS.futureDate);
  },
);

it('preserves date-only shipments and ignores unavailable dates', () => {
  expect(podShippedDay('2026-11-12', 'Pacific/Honolulu')).toBe('2026-11-12');
  expect(podShippedDay(null, timeZone)).toBeUndefined();
  expect(podShippedDay('unavailable', timeZone)).toBeUndefined();
});

it('converts known packs and net content to doses, including zero', () => {
  expect(shippedDoses(3, 12)).toBe(36);
  expect(shippedDoses(0, 12)).toBe(0);
  expect(shippedDoses(3, 0)).toBe(0);
  expect(shippedDoses(0, undefined)).toBeNull();
  expect(shippedDoses(null, 12)).toBeNull();
});

it('uses each orderable version for doses, including a line without a lot', () => {
  const product = (versionNumber: number, netContent: number) => ({
    id: 'product',
    meta: { versionNumber },
    netContent,
  });
  const lines = [1, 2].map((versionNumber) => ({
    id: String(versionNumber),
    orderable: { id: 'product', versionNumber },
    lot: versionNumber === 1 ? { id: 'lot' } : null,
    quantityAccepted: null,
    quantityRejected: null,
    vvmStatus: null,
    useVvm: false,
    rejectionReasonId: null,
    notes: null,
  }));
  const [group] = groupPodLines(
    [{ orderable: product(1, 10), orderedQuantity: 6 }],
    lines,
    lines.map((line) => ({ ...line, quantityShipped: 3 })),
    {},
    [product(1, 10), product(2, 20)],
  );
  expect(group.products[0].lines.map((line) => line.quantityShippedInDoses)).toEqual([30, 60]);
});

it.each(['STAGE_3', 'STAGE_4'])('accepts RDC VVM %s when confirming a delivery', (vvm) => {
  expect(
    validatePodLine(
      { accepted: '5', reason: '', vvm, notes: '' },
      { quantityShipped: 5, useVvm: true },
      'confirm',
    ),
  ).toEqual({});
});
