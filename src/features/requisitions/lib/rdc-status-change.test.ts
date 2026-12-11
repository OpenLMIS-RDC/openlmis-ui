import { expect, it } from 'vitest';
import { latestStatusChange } from '@/features/requisitions/lib/status-change';

it('selects the latest actual instant regardless of status order or offset', () => {
  expect(
    latestStatusChange({
      SUBMITTED: { changeDate: '2026-11-11T23:00:00-03:00' },
      APPROVED: { changeDate: '2026-11-12T01:00:00Z' },
      AUTHORIZED: {},
      RELEASED: { changeDate: 'invalid' },
    }),
  ).toEqual({ status: 'SUBMITTED', changeDate: '2026-11-11T23:00:00-03:00' });
});

it('leaves the latest change empty when no valid date exists', () => {
  expect(latestStatusChange({ SUBMITTED: {} })).toBeUndefined();
  expect(latestStatusChange(undefined)).toBeUndefined();
});
