import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { fetchTradeItemsByIds } from '@/features/reference-data/api/api';
import { LOOKUP_STALE_TIME } from '@/features/reference-data/api/queries';
import type { TradeItem } from '@/features/reference-data/lib/types';
import { lotManufacturerIds } from '@/features/stock-events/lib/lot-manufacturer';
import { queryKeys } from '@/lib/key-factory';
import { useOnline } from '@/lib/online';

const EMPTY_MANUFACTURERS: ReadonlyMap<string, string> = new Map();

const manufacturerEntries = (items: TradeItem[]) =>
  items.flatMap(({ id, manufacturerOfTradeItem }) =>
    manufacturerOfTradeItem?.trim() ? [[id, manufacturerOfTradeItem] as const] : [],
  );

export function useLotManufacturers(lines: Parameters<typeof lotManufacturerIds>[0]) {
  const online = useOnline();
  const ids = lotManufacturerIds(lines);
  const { data } = useQuery({
    queryKey: queryKeys.tradeItems.list({ ids }),
    queryFn: () => fetchTradeItemsByIds(ids),
    enabled: online && ids.length > 0,
    staleTime: LOOKUP_STALE_TIME,
    placeholderData: keepPreviousData,
    select: manufacturerEntries,
  });
  return useMemo(() => (online && data ? new Map(data) : EMPTY_MANUFACTURERS), [online, data]);
}
