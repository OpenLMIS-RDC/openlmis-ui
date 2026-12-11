type TradeItemSource = {
  lot?: { tradeItemId?: string } | null;
  newLot?: { tradeItemId?: string };
  orderable?: { identifiers?: Record<string, string> };
};

const tradeItemIds = (source: TradeItemSource) => [
  source.lot?.tradeItemId ?? source.newLot?.tradeItemId,
  source.orderable?.identifiers?.tradeItem,
];

export function lotManufacturerIds(lines: readonly TradeItemSource[]) {
  return [...new Set(lines.flatMap(tradeItemIds).filter((id): id is string => !!id))].sort();
}

export function lotManufacturer(manufacturers: ReadonlyMap<string, string>, line: TradeItemSource) {
  const [lot, product] = tradeItemIds(line);
  return (lot && manufacturers.get(lot)) || (product && manufacturers.get(product)) || undefined;
}
