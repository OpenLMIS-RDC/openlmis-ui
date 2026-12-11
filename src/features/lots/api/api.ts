import { toLotRows } from '@/features/lots/lib/lot-rows';
import type { Lot, LotsQuery, LotWrite } from '@/features/lots/lib/types';
import { fetchOrderables, fetchOrderablesByTradeItems } from '@/features/reference-data/api/api';
import type { Orderable } from '@/features/reference-data/lib/types';
import { client } from '@/integrations/axios';
import type { Page } from '@/lib/types';

export async function fetchLotRows(query: LotsQuery) {
  const { data } = await client.get<Page<Lot>>('/lots', { params: query });
  const tradeItemIds = [...new Set(data.content.map((lot) => lot.tradeItemId))];
  const orderables = await fetchOrderablesByTradeItems(tradeItemIds);
  return { ...data, content: toLotRows(data.content, orderables) };
}

export async function fetchLot(id: string) {
  const { data } = await client.get<Lot>(`/lots/${id}`);
  return data;
}

/** The server builds the lot from the body alone, so the whole record goes back. */
export async function updateLot(lot: Lot) {
  const { data } = await client.put<Lot>(`/lots/${lot.id}`, lot);
  return data;
}

export async function createLot(lot: LotWrite) {
  const { data } = await client.post<Lot>('/lots', lot);
  return data;
}

export async function fetchLotProducts() {
  const products: Orderable[] = [];
  for (let page = 0; ; page += 1) {
    const result = await fetchOrderables({ page, size: 100 });
    products.push(...result.content.filter((product) => product.identifiers?.tradeItem));
    if (page + 1 >= result.totalPages)
      return products.toSorted((a, b) => a.productCode.localeCompare(b.productCode));
  }
}
