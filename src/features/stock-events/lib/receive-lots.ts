import { AxiosError, isAxiosError } from 'axios';
import type { LotSummary } from '@/features/reference-data/lib/types';
import { type EventLine, isNewLot } from '@/features/stock-events/lib/event-form';
import type { InventoryLotBody } from '@/features/stock-events/lib/physical-inventory-lots';
import type { EventLot, NewLot } from '@/features/stock-events/lib/types';
import { isSilentApiError, serverMessageKey } from '@/lib/api-error';
import { isOfflineError } from '@/lib/http';
import { sameLotCode } from '@/lib/lot-code';
import { assertSessionScope, getSessionScope } from '@/lib/session-scope';

export class ReceiveLotCreationError extends Error {
  constructor(
    public lotCode: string,
    public cause: unknown,
    public reason: 'connection' | 'code-taken' | 'other',
  ) {
    super(lotCode, { cause });
  }
}

export class ReceiveLotDraftSaveError extends Error {
  constructor(
    public lotCode: string,
    cause: unknown,
  ) {
    super(lotCode, { cause });
  }
}

const isDatedManualLot = (
  lot: EventLot | null | undefined,
): lot is NewLot & { manufactureDate: string } =>
  isNewLot(lot) && lot.manuallyEntered === true && !!lot.manufactureDate;

export const hasDatedManualLot = (lines: readonly EventLine[]) =>
  lines.some(({ lot }) => isDatedManualLot(lot));

export async function prepareReceiveLots(
  lines: EventLine[],
  create: (body: InventoryLotBody) => Promise<LotSummary>,
  lookup: (tradeItemId: string) => Promise<LotSummary[]>,
  persist: (lines: EventLine[]) => Promise<void>,
) {
  const scope = getSessionScope();
  let current = lines;
  for (const { key } of lines) {
    const pending = current.find((line) => line.key === key)?.lot;
    if (!isDatedManualLot(pending)) continue;
    assertSessionScope(scope);
    const matchesCode = (lot: LotSummary) =>
      !!lot.id &&
      (!lot.tradeItemId || lot.tradeItemId === pending.tradeItemId) &&
      sameLotCode(lot.lotCode, pending.lotCode);
    let resolved: LotSummary;
    try {
      resolved = await create({
        lotCode: pending.lotCode,
        expirationDate: pending.expirationDate,
        manufactureDate: pending.manufactureDate,
        tradeItemId: pending.tradeItemId,
        active: true,
      });
      assertSessionScope(scope);
      if (!resolved?.id) throw new AxiosError('Lot creation response did not contain an ID');
    } catch (error) {
      assertSessionScope(scope);
      if (isSilentApiError(error)) throw error;
      const duplicate =
        serverMessageKey(error)?.endsWith('lotCode.mustBeUnique') ||
        (isAxiosError(error) && error.response?.status === 409);
      const noResponse = isOfflineError(error) || (isAxiosError(error) && !error.response);
      const reason = duplicate ? 'code-taken' : noResponse ? 'connection' : 'other';
      const failure = new ReceiveLotCreationError(pending.lotCode, error, reason);
      const serverError = isAxiosError(error) && (error.response?.status ?? 0) >= 500;
      if (!duplicate && !noResponse && !serverError) throw failure;
      const lots = await lookup(pending.tradeItemId).catch((lookupError: unknown) => {
        assertSessionScope(scope);
        if (isSilentApiError(lookupError)) throw lookupError;
        throw failure;
      });
      assertSessionScope(scope);
      const sameCode = lots.filter(matchesCode);
      const match = sameCode.find(
        (lot) =>
          (lot.expirationDate ?? null) === (pending.expirationDate ?? null) &&
          lot.manufactureDate === pending.manufactureDate,
      );
      if (!match) {
        if (sameCode.length)
          throw new ReceiveLotCreationError(pending.lotCode, error, 'code-taken');
        throw failure;
      }
      resolved = match;
    }
    const lot = {
      ...pending,
      ...resolved,
      tradeItemId: pending.tradeItemId,
      manufactureDate: pending.manufactureDate,
    };
    current = current.map((line) => {
      const candidate = line.lot;
      return isDatedManualLot(candidate) &&
        candidate.tradeItemId === pending.tradeItemId &&
        sameLotCode(candidate.lotCode, pending.lotCode) &&
        (candidate.expirationDate ?? null) === (pending.expirationDate ?? null) &&
        candidate.manufactureDate === pending.manufactureDate
        ? { ...line, lot }
        : line;
    });
    try {
      await persist(current);
    } catch (error) {
      assertSessionScope(scope);
      if (isSilentApiError(error)) throw error;
      throw new ReceiveLotDraftSaveError(pending.lotCode, error);
    }
    assertSessionScope(scope);
  }
  return current;
}
