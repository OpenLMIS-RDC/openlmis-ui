import { expect, it } from 'vitest';
import { validatePodLine } from '@/features/orders/lib/pod-validation';

it.each(['STAGE_3', 'STAGE_4'])('accepts RDC VVM %s when confirming a delivery', (vvm) => {
  expect(
    validatePodLine(
      { accepted: '5', reason: '', vvm, notes: '' },
      { quantityShipped: 5, useVvm: true },
      'confirm',
    ),
  ).toEqual({});
});
