/** The seller's own unit price (without the JBH service charge): what they sold for and are paid. */
export function sellerUnitPrice(item: { price_snapshot: number | string; base_price_snapshot?: number | string | null }): number {
  const base = Number(item.base_price_snapshot);
  // Orders from before the service charge have no separate base price.
  return base > 0 ? base : Number(item.price_snapshot) || 0;
}

export function calcSellerTotal(
  items: { quantity: number; price_snapshot: number | string; base_price_snapshot?: number | string | null }[] = []
): number {
  return items.reduce((sum, i) => sum + sellerUnitPrice(i) * i.quantity, 0);
}
