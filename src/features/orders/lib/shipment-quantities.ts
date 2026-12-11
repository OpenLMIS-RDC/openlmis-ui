export const shipmentPackSize = (netContent?: number | null) => netContent || 1;
export const invalidShipmentPackSize = (netContent: number | null | undefined, fill: number) =>
  fill > 0 && !netContent;
export const availableShipmentPacks = (stockOnHand: number, netContent?: number | null) =>
  Math.floor(stockOnHand / shipmentPackSize(netContent));

export function groupQuantities(
  lines: readonly { stockOnHand: number; fill: number; netContent?: number | null }[],
) {
  const fill = lines.reduce((sum, line) => sum + line.fill, 0);
  const available = lines.reduce(
    (sum, line) => sum + availableShipmentPacks(line.stockOnHand, line.netContent),
    0,
  );
  return { fill, available, remaining: available - fill };
}
