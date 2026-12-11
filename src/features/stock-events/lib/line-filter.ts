import type { ValidAssignment } from '@/components/valid-assignments/types';
import type { Reason } from '@/features/reference-data/lib/types';
import type { EventLine } from '@/features/stock-events/lib/event-form';

export type LineDateFormatter = (value: string) => string;

export function filterEventLines(
  lines: readonly EventLine[],
  keyword: string,
  reasons: readonly Pick<Reason, 'id' | 'name'>[],
  formatDate: LineDateFormatter,
  noLotLabel = '',
  assignments: readonly ValidAssignment[] = [],
): EventLine[] {
  const query = keyword.trim().toLowerCase();
  if (!query) return [...lines];
  const reasonNames = new Map(reasons.map((reason) => [reason.id, reason.name]));
  return lines.filter((line) => {
    const { orderable, lot } = line;
    const name = orderable.fullProductName || orderable.productCode;
    const unit = orderable.dispensable?.displayUnit;
    const fields = [
      orderable.productCode,
      unit ? `${name} - ${unit}` : name,
      line.stockOnHand === null ? undefined : String(line.stockOnHand),
      assignments.find((item) => item.id === line.counterparty)?.name,
      line.counterpartyComments,
      reasonNames.get(line.reasonId),
      line.reasonFreeText,
      line.quantity.doses,
      lot?.lotCode ?? noLotLabel,
    ];
    if (fields.some((value) => value?.toLowerCase().includes(query))) return true;
    return (
      (!!lot?.expirationDate && formatDate(lot.expirationDate).toLowerCase().includes(query)) ||
      (!!lot?.manufactureDate && formatDate(lot.manufactureDate).toLowerCase().includes(query)) ||
      (!!line.occurredDate && formatDate(line.occurredDate).toLowerCase().includes(query))
    );
  });
}

export function pageOf(index: number, size: number): number {
  return Math.floor(index / size) + 1;
}
