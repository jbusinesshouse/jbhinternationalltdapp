/**
 * Where a notification opens, decided by its TYPE (who it was sent to),
 * never by the account's store type: one account can be both a buyer and a seller.
 * Shared by the bell list and push-tap handling.
 */

/** Sent to the seller of the order → seller's order screen. */
const SELLER_ORDER_TYPES = new Set([
    'order_received',
    'order_cancelled_by_buyer',
    'sale_cancelled_by_admin',
    'order_cancel_response', // legacy
    'product_review',
    'sale_delivered',
    'missed_call_seller',
])

/** Sent to the buyer of the order → buyer's order screen. */
const BUYER_ORDER_TYPES = new Set([
    'order_placed',
    'missed_call_buyer',
    'order_processing',
    'order_shipped',
    'order_courier_booked',
    'order_cancelled_by_seller',
    'order_cancelled_by_admin',
    'order_cancel_request', // legacy
])

export type NotificationRoute =
    | { kind: 'chat'; roomId: string }
    | { kind: 'chats' }
    | { kind: 'path'; path: string }
    | { kind: 'none' }

export function routeForNotification(
    type: string | null | undefined,
    ids: { orderId?: string | null; roomId?: string | null }
): NotificationRoute {
    const { orderId, roomId } = ids

    if (type === 'chat_message' || type === 'missed_call') {
        return roomId ? { kind: 'chat', roomId } : { kind: 'chats' }
    }

    // Admin switched the account type → profile, which shows the new menus.
    if (type === 'account_type_changed') {
        return { kind: 'path', path: '/(tabs)/profile' }
    }

    // Withdrawal paid / rejected → the seller's Earnings tab.
    if (type === 'seller_withdrawal') {
        return { kind: 'path', path: '/(tabs)/earnings' }
    }

    if (!orderId || !type) return { kind: 'none' }

    if (type === 'order_review_request') {
        return { kind: 'path', path: `/review/${orderId}` }
    }
    if (SELLER_ORDER_TYPES.has(type) || type.startsWith('sale_parcel_')) {
        return { kind: 'path', path: `/sales/${orderId}` }
    }
    if (BUYER_ORDER_TYPES.has(type)) {
        return { kind: 'path', path: `/orders/${orderId}` }
    }
    return { kind: 'none' }
}
