import { expect, it } from 'vitest';
import {
  availableShipmentPacks,
  groupQuantities,
  invalidShipmentPackSize,
} from '@/features/orders/lib/shipment-quantities';

it.each([1, 10, 20, 84])('truncates whole packs at pack size %s', (packSize) => {
  expect(availableShipmentPacks(1000, packSize)).toBe(Math.floor(1000 / packSize));
});

it('discards a partial pack, including seven doses at ten per pack', () => {
  expect(availableShipmentPacks(7, 10)).toBe(0);
});

it('sums available, filled and remaining packs across lots with different pack sizes', () => {
  const lines = [
    { stockOnHand: 27, fill: 1, netContent: 10 },
    { stockOnHand: 65, fill: 2, netContent: 20 },
  ];
  expect(groupQuantities(lines)).toEqual({ fill: 3, available: 5, remaining: 2 });
});

it.each([0, null, undefined])(
  'displays an invalid pack size %s as one and blocks positive fill',
  (netContent) => {
    expect(availableShipmentPacks(7, netContent)).toBe(7);
    expect(invalidShipmentPackSize(netContent, 1)).toBe(true);
    expect(invalidShipmentPackSize(netContent, 0)).toBe(false);
  },
);
