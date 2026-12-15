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

const existingLot = (lots: readonly LotSummary[], lotCode: string) =>
  lots.some((lot) => sameLotCode(lot.lotCode, lotCode));

function stockLotSchema(
  { tradeItemId, lots, lines, today, deviceLots = [] }: LotContext & { tradeItemId: string },
  editing?: { lot: NewLot; lineKey: string },
) {
  return lotFields(today).superRefine((values, context) => {
    const changedCode = values.lotCode !== editing?.lot.lotCode;
    if (changedCode && existingLot(lots, values.lotCode)) {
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
    if (!changedCode) return;
    const conflictingDate = draftLotDateConflict(lines, tradeItemId, values, editing?.lineKey);
    if (conflictingDate) {
      context.addIssue({
        code: 'custom',
        path: [editing ? conflictingDate : 'lotCode'],
        message: !editing
          ? 'stock-events.lot-code-exists'
          : conflictingDate === 'expirationDate'
            ? 'stock-events.lot-expiry-conflict'
            : 'stock-events.lot-manufacture-conflict',
      });
    }
  });
}

export function newLotSchema(context: LotContext & { tradeItemId: string }) {
  return stockLotSchema(context);
}

export function editLotSchema({
  lot,
  lineKey,
  ...context
}: LotContext & { lot: NewLot; lineKey: string }) {
  return stockLotSchema({ ...context, tradeItemId: lot.tradeItemId }, { lot, lineKey });
}
