import type { ParseKeys } from 'i18next';
import { z } from 'zod';
import type { LotSummary } from '@/features/reference-data/lib/types';
import { isNewLot } from '@/features/stock-events/lib/event-form';
import type { EventLot, NewLot } from '@/features/stock-events/lib/types';
import { dateValue } from '@/lib/date-value';
import { conflictingDeviceLot, lotCodeSchema, sameLotCode } from '@/lib/lot-code';

type DraftLine = { key: string; lot: EventLot | null };
type LotContext = {
  lots: readonly LotSummary[];
  lines: readonly DraftLine[];
  today: string;
  deviceLots?: readonly NewLot[];
};

const errorKey = (key: ParseKeys) => key;

export const manufactureDateSchema = (today: string) =>
  dateValue({ optional: true }).pipe(
    z.string().refine((date) => !date || date <= today, errorKey('stock-events.date-future')),
  );

const lotFields = (today: string) =>
  z.object({
    lotCode: lotCodeSchema({
      required: 'stock-events.required',
      tooLong: 'stock-events.lot-code-too-long',
      invalid: 'stock-events.lot-code-invalid',
    }),
    manufactureDate: manufactureDateSchema(today),
    expirationDate: dateValue({ optional: true }).pipe(
      z.string().refine((date) => !date || date >= today, errorKey('stock-events.lot-expiry-past')),
    ),
  });

export type NewLotValues = z.infer<ReturnType<typeof lotFields>>;

function draftLotDateConflict(
  lines: readonly DraftLine[],
  tradeItemId: string,
  { lotCode, expirationDate, manufactureDate }: NewLotValues,
  exceptKey?: string,
) {
  const match = lines.find(
    ({ key, lot }) =>
      key !== exceptKey &&
      isNewLot(lot) &&
      lot.tradeItemId === tradeItemId &&
      sameLotCode(lot.lotCode, lotCode) &&
      ((lot.expirationDate ?? '') !== expirationDate ||
        (lot.manufactureDate ?? '') !== manufactureDate),
  )?.lot;
  if (!match) return undefined;
  return (match.expirationDate ?? '') !== expirationDate ? 'expirationDate' : 'manufactureDate';
}

function queuedManufactureConflict(
  lots: readonly NewLot[],
  tradeItemId: string,
  values: NewLotValues,
) {
  return lots.some(
    (lot) =>
      lot.tradeItemId === tradeItemId &&
      sameLotCode(lot.lotCode, values.lotCode) &&
      (lot.manufactureDate ?? '') !== values.manufactureDate,
  );
}

const existingLot = (lots: readonly LotSummary[], lotCode: string) =>
  lots.some((lot) => sameLotCode(lot.lotCode, lotCode));

export function newLotSchema({
  tradeItemId,
  lots,
  lines,
  today,
  deviceLots = [],
}: LotContext & { tradeItemId: string }) {
  return lotFields(today).superRefine((values, context) => {
    if (existingLot(lots, values.lotCode)) {
      context.addIssue({
        code: 'custom',
        path: ['lotCode'],
        message: 'stock-events.lot-code-exists',
      });
      return;
    }
    const conflict = conflictingDeviceLot(
      deviceLots,
      tradeItemId,
      values.lotCode,
      values.expirationDate,
    );
    if (conflict) {
      context.addIssue({
        code: 'custom',
        path: ['lotCode'],
        message: conflict.expirationDate
          ? 'stock-events.lot-code-queued'
          : 'stock-events.lot-code-queued-no-expiry',
      });
      return;
    }
    if (queuedManufactureConflict(deviceLots, tradeItemId, values)) {
      context.addIssue({
        code: 'custom',
        path: ['manufactureDate'],
        message: 'stock-events.lot-manufacture-conflict',
      });
      return;
    }
    if (draftLotDateConflict(lines, tradeItemId, values))
      context.addIssue({
        code: 'custom',
        path: ['lotCode'],
        message: 'stock-events.lot-code-exists',
      });
  });
}

export function editLotSchema({
  lot,
  lineKey,
  lots,
  lines,
  today,
  deviceLots = [],
}: LotContext & { lot: NewLot; lineKey: string }) {
  return lotFields(today).superRefine((values, context) => {
    if (values.lotCode !== lot.lotCode && existingLot(lots, values.lotCode)) {
      context.addIssue({
        code: 'custom',
        path: ['lotCode'],
        message: 'stock-events.lot-code-exists',
      });
      return;
    }
    const conflict = conflictingDeviceLot(
      deviceLots,
      lot.tradeItemId,
      values.lotCode,
      values.expirationDate,
    );
    if (conflict) {
      context.addIssue({
        code: 'custom',
        path: ['lotCode'],
        message: conflict.expirationDate
          ? 'stock-events.lot-code-queued'
          : 'stock-events.lot-code-queued-no-expiry',
      });
      return;
    }
    const conflictingDate = queuedManufactureConflict(deviceLots, lot.tradeItemId, values)
      ? 'manufactureDate'
      : values.lotCode !== lot.lotCode
        ? draftLotDateConflict(lines, lot.tradeItemId, values, lineKey)
        : undefined;
    if (conflictingDate)
      context.addIssue({
        code: 'custom',
        path: [conflictingDate],
        message:
          conflictingDate === 'expirationDate'
            ? 'stock-events.lot-expiry-conflict'
            : 'stock-events.lot-manufacture-conflict',
      });
  });
}
