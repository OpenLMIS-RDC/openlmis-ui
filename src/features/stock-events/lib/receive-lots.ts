import { AxiosError, isAxiosError } from 'axios';
import type { LotSummary } from '@/features/reference-data/lib/types';
import { type EventLine, isNewLot } from '@/features/stock-events/lib/event-form';
import type { InventoryLotBody } from '@/features/stock-events/lib/physical-inventory-lots';
import { isSilentApiError, serverMessageKey } from '@/lib/api-error';
import { sameLotCode } from '@/lib/lot-code';
import { assertSessionScope, getSessionScope } from '@/lib/session-scope';

export class ReceiveLotCreationError extends Error {
  constructor(
    public lotCode: string,
    public cause: unknown,
  ) {
    super(lotCode, { cause });
  }
}

export const hasDatedNewLot = (lines: readonly EventLine[]) =>
  lines.some(({ lot }) => isNewLot(lot) && !!lot.manufactureDate);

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
    if (!isNewLot(pending) || !pending.manufactureDate) continue;
    assertSessionScope(scope);
    const matches = (lot: LotSummary) =>
      !!lot.id &&
      (!lot.tradeItemId || lot.tradeItemId === pending.tradeItemId) &&
      sameLotCode(lot.lotCode, pending.lotCode) &&
      (lot.expirationDate ?? null) === (pending.expirationDate ?? null) &&
      lot.manufactureDate === pending.manufactureDate;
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
      const unclear = isAxiosError(error) && (!error.response || error.response.status >= 500);
      if (!duplicate && !unclear) throw new ReceiveLotCreationError(pending.lotCode, error);
      const lots = await lookup(pending.tradeItemId).catch((lookupError: unknown) => {
        assertSessionScope(scope);
        if (isSilentApiError(lookupError)) throw lookupError;
        throw new ReceiveLotCreationError(pending.lotCode, error);
      });
      assertSessionScope(scope);
      const match = lots.find(matches);
      if (!match) throw new ReceiveLotCreationError(pending.lotCode, error);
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
      return isNewLot(candidate) &&
        candidate.tradeItemId === pending.tradeItemId &&
        sameLotCode(candidate.lotCode, pending.lotCode) &&
        (candidate.expirationDate ?? null) === (pending.expirationDate ?? null) &&
        candidate.manufactureDate === pending.manufactureDate
        ? { ...line, lot }
        : line;
    });
    await persist(current);
    assertSessionScope(scope);
  }
  return current;
}
