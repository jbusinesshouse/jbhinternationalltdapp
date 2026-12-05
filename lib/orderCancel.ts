/** Display helpers for cancelled orders (fields set by the backend's cancel_order). */

export const CANCELLED_BY_LABEL: Record<string, string> = {
    buyer: 'ক্রেতা',
    seller: 'সেলার',
    admin: 'JBH',
}

export function cancelledByLabel(by: string | null | undefined): string | null {
    if (!by) return null
    return CANCELLED_BY_LABEL[by] ?? by
}
