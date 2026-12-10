import CancelOrderModal from '@/components/modal/CancelOrderModal'
import ConfirmModal from '@/components/modal/ConfirmModal'
import { showAppAlert } from '@/context/AppAlertContext'
import { ApiError } from '@/lib/api'
import { fetchSaleDetail, updateSaleStatus } from '@/lib/catalogApi'
import {
    COURIER_CONTROLLED,
    PublicShipment,
    SHIPMENT_STATUS_LABEL,
} from '@/lib/courier'
import { cancelledByLabel } from '@/lib/orderCancel'
import { styles } from '@/styles/profile'
import { useLocalSearchParams, useNavigation } from 'expo-router'
import React, { useEffect, useState } from 'react'
import { sellerUnitPrice } from '@/lib/sellerPrice'
import {
    ActivityIndicator,
    Image,
    Linking,
    Pressable,
    ScrollView,
    Share,
    StyleSheet,
    Text,
    View
} from 'react-native'

type Order = {
    id: string
    status: string
    created_at: string
    full_name: string
    phone: string
    email: string
    city: string
    delivery_address: string
    user_id: string
    order_items?: any[]
    delivery_method?: string | null
    delivery_fee?: number | string | null
    cancelled_by?: string | null
    cancel_reason?: string | null
}

const COURIER_ERROR_CODES = new Set([
    'PICKUP_STORE_NOT_ACTIVE',
    'COURIER_MANAGED',
    'INVALID_PHONE',
    'DELIVERY_DISABLED',
])

/** Next step the seller can take (matches the backend's SELLER_TRANSITIONS). */
const NEXT_STEP: Record<string, { status: string; label: string }> = {
    pending: { status: 'processing', label: 'অর্ডার গ্রহণ করুন' },
    hold: { status: 'processing', label: 'অর্ডার গ্রহণ করুন' },
    processing: { status: 'shipped', label: 'পার্সেল পাঠিয়েছি' },
    shipped: { status: 'completed', label: 'ডেলিভারি সম্পন্ন ও টাকা পেয়েছি' },
}

const STEP_CONFIRM: Record<string, string> = {
    processing: 'অর্ডারটি গ্রহণ করবেন? ক্রেতাকে জানানো হবে যে আপনি অর্ডার প্রস্তুত করছেন।',
    shipped: 'পার্সেল পাঠিয়েছেন? ক্রেতাকে জানানো হবে যে পার্সেল পথে আছে।',
    completed: 'ক্রেতা পার্সেল পেয়েছেন এবং টাকা পরিশোধ করেছেন?',
}

/** Bangladesh number → digits for wa.me (e.g. 01712… → 8801712…). */
function whatsappNumber(phone: string): string | null {
    const digits = (phone || '').replace(/\D/g, '')
    if (/^8801\d{9}$/.test(digits)) return digits
    if (/^01\d{9}$/.test(digits)) return `88${digits}`
    if (/^1\d{9}$/.test(digits)) return `880${digits}`
    return digits.length >= 10 ? digits : null
}

const SalesDetails = () => {
    const navigation = useNavigation()
    const { id } = useLocalSearchParams<{ id: string }>()

    const [order, setOrder] = useState<Order | null>(null)
    const [loading, setLoading] = useState(true)
    const [updating, setUpdating] = useState(false)
    const [canCancel, setCanCancel] = useState(false)

    const [pendingStatus, setPendingStatus] = useState<string | null>(null)
    const [cancelOpen, setCancelOpen] = useState(false)
    const [shipment, setShipment] = useState<PublicShipment | null>(null)

    const fetchOrder = async () => {
        if (!id) return

        try {
            setLoading(true)
            const res = await fetchSaleDetail(id)
            setOrder(res.order as Order)
            setShipment(res.shipment ?? null)
            setCanCancel(Boolean(res.can_cancel))
        } catch (err) {
            if (__DEV__) {
                console.log(err)
            }
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        fetchOrder()
    }, [id])

    const confirmUpdate = async (statusToApply: string) => {
        if (!order || !statusToApply || updating) return

        const oldStatus = order.status

        try {
            setUpdating(true)
            setOrder(prev => (prev ? { ...prev, status: statusToApply } : prev))
            await updateSaleStatus(order.id, statusToApply)
            // Server decides what's next (e.g. whether cancel is still allowed).
            void fetchOrder()
        } catch (err) {
            if (__DEV__) {
                console.log(err)
            }
            setOrder(prev => (prev ? { ...prev, status: oldStatus } : prev))
            // Courier-specific errors carry their own message.
            if (err instanceof ApiError && err.code && COURIER_ERROR_CODES.has(err.code)) {
                showAppAlert('কুরিয়ার', err.message)
                return
            }
            showAppAlert(
                'সমস্যা',
                err instanceof ApiError && err.status === 409
                    ? 'অর্ডারটি অন্য কোথাও থেকে আপডেট হয়েছে। রিফ্রেশ করে আবার চেষ্টা করুন।'
                    : 'স্ট্যাটাস আপডেট করা যায়নি।'
            )
            void fetchOrder()
        } finally {
            setUpdating(false)
            setPendingStatus(null)
        }
    }

    const confirmCancel = async (reason?: string) => {
        if (!order || updating) return
        try {
            setUpdating(true)
            await updateSaleStatus(order.id, 'cancelled', reason)
            setCancelOpen(false)
            showAppAlert('বাতিল হয়েছে', 'অর্ডারটি বাতিল হয়েছে। ক্রেতাকে জানানো হয়েছে।')
            await fetchOrder()
        } catch (err) {
            if (__DEV__) {
                console.log(err)
            }
            setCancelOpen(false)
            showAppAlert(
                'বাতিল করা যায়নি',
                err instanceof ApiError && err.status < 500
                    ? err.message
                    : 'অর্ডার বাতিল করা যায়নি। আবার চেষ্টা করুন।'
            )
            void fetchOrder()
        } finally {
            setUpdating(false)
        }
    }

    if (loading) {
        return (
            <View style={s.center}>
                <ActivityIndicator size="large" />
            </View>
        )
    }

    if (!order) {
        return (
            <View style={s.center}>
                <Text>Order not found</Text>
            </View>
        )
    }

    const totalItems =
        order.order_items?.reduce((sum: number, item: any) => sum + item.quantity, 0) || 0

    const totalPrice =
        order.order_items?.reduce(
            (sum: number, item: any) => sum + item.price_snapshot * item.quantity,
            0
        ) || 0

    // The seller sees their own price; the buyer pays it plus the JBH service charge.
    const soldTotal =
        order.order_items?.reduce((sum: number, item: any) => sum + sellerUnitPrice(item) * item.quantity, 0) || 0

    const status = String(order.status).toLowerCase()
    const isCourierOrder = order.delivery_method === 'pathao'
    const courierControlled =
        isCourierOrder && !!shipment && COURIER_CONTROLLED.has(shipment.status)
    const isOpen = status !== 'cancelled' && status !== 'completed'

    // Courier-controlled orders get shipped/completed from Pathao, not the seller.
    const nextStep =
        NEXT_STEP[status] && !(courierControlled && NEXT_STEP[status].status !== 'processing')
            ? NEXT_STEP[status]
            : null

    const deliveryFee = Number(order.delivery_fee) || 0
    const amountToCollect = totalPrice + deliveryFee
    const productName = order.order_items?.[0]?.product_name_snapshot || 'Order'
    const waNumber = whatsappNumber(order.phone)

    const shareAddress = () => {
        void Share.share({
            message: `${order.full_name}\n${order.phone}\n${order.delivery_address}, ${order.city}\nপণ্য: ${productName} (${totalItems} টি)\nআদায়: ৳${amountToCollect.toFixed(0)}`,
        })
    }

    const getStatusColor = () => {
        switch (status) {
            case 'completed': return '#16a34a'
            case 'pending': return '#f59e0b'
            case 'processing': return '#3b82f6'
            case 'shipped': return '#8b5cf6'
            case 'cancelled': return '#ef4444'
            case 'hold': return '#ea580c'
            default: return '#6b7280'
        }
    }

    return (
        <View style={{ flex: 1, backgroundColor: '#f6f7fb' }}>

            <View style={styles.header}>
                <Pressable onPress={() => navigation.goBack()}>
                    <Image
                        source={require('@/assets/images/icons/chevron-right.png')}
                        style={styles.backIcon}
                    />
                </Pressable>

                <Text style={styles.headerTitle}>Sales Details</Text>

                <View style={{ width: 30 }} />
            </View>

            <ScrollView contentContainerStyle={s.scroll}>

                <Card>
                    <SectionTitle>Order</SectionTitle>

                    <Text style={s.titleText}>
                        {productName}
                    </Text>

                    <Text style={s.subText}>
                        {totalItems} items • ৳{soldTotal.toFixed(2)}
                    </Text>

                    <View style={{ marginTop: 10 }}>
                        {order.order_items?.map((item: any, index: number) => (
                            <View key={index} style={{ marginBottom: 8 }}>

                                <View style={s.badgeRow}>
                                    {item.product_variants?.color && (
                                        <View style={s.badge}>
                                            <Text style={s.badgeText}>
                                                {item.product_variants.color}
                                            </Text>
                                        </View>
                                    )}

                                    {item.product_sizes?.size && (
                                        <View style={s.badge}>
                                            <Text style={s.badgeText}>
                                                {item.product_sizes.size}
                                            </Text>
                                        </View>
                                    )}
                                </View>

                                <Text style={s.subText}>
                                    ৳{sellerUnitPrice(item)} × {item.quantity}
                                </Text>
                            </View>
                        ))}
                    </View>
                </Card>

                <Card>
                    <SectionTitle>Status</SectionTitle>

                    <Text style={[s.titleText, { color: getStatusColor() }]}>
                        {order.status}
                    </Text>

                    {status === 'cancelled' && cancelledByLabel(order.cancelled_by) ? (
                        <Text style={[s.subText, { marginTop: 6 }]}>
                            বাতিল করেছেন: {cancelledByLabel(order.cancelled_by)}
                            {order.cancel_reason ? `\nকারণ: ${order.cancel_reason}` : ''}
                        </Text>
                    ) : null}

                    {isOpen ? (
                        <View style={s.btnRow}>
                            {nextStep ? (
                                <Pressable
                                    onPress={() => setPendingStatus(nextStep.status)}
                                    disabled={updating}
                                    style={[s.primaryBtn, updating && { opacity: 0.5 }]}
                                >
                                    <Text style={s.primaryBtnText}>{nextStep.label}</Text>
                                </Pressable>
                            ) : null}
                            {canCancel ? (
                                <Pressable
                                    onPress={() => setCancelOpen(true)}
                                    disabled={updating}
                                    style={[s.cancelBtn, updating && { opacity: 0.5 }]}
                                >
                                    <Text style={s.cancelBtnText}>অর্ডার বাতিল</Text>
                                </Pressable>
                            ) : null}
                        </View>
                    ) : null}
                </Card>

                {!isCourierOrder && isOpen ? (
                    <Card>
                        <SectionTitle>ক্রেতার সাথে যোগাযোগ</SectionTitle>
                        <Text style={s.valueText}>{order.full_name}</Text>
                        <Text style={[s.subText, { marginTop: 2 }]}>{order.phone}</Text>

                        <View style={s.btnRow}>
                            <ContactBtn label="📞 কল" onPress={() => Linking.openURL(`tel:${order.phone}`)} />
                            {waNumber ? (
                                <ContactBtn label="WhatsApp" onPress={() => Linking.openURL(`https://wa.me/${waNumber}`)} />
                            ) : null}
                            <ContactBtn label="ঠিকানা শেয়ার" onPress={shareAddress} />
                        </View>

                        <View style={s.collectBox}>
                            <Text style={s.labelText}>ডেলিভারির সময় আদায় করুন</Text>
                            <Text style={s.collectAmount}>৳{amountToCollect.toFixed(0)}</Text>
                            {deliveryFee > 0 ? (
                                <Text style={s.subText}>পণ্য ৳{totalPrice.toFixed(0)} + ডেলিভারি ৳{deliveryFee.toFixed(0)}</Text>
                            ) : null}
                        </View>

                        <Text style={s.guide}>
                            ১. ক্রেতাকে কল করে অর্ডার ও ঠিকানা নিশ্চিত করুন, তারপর &quot;অর্ডার গ্রহণ করুন&quot; চাপুন।{'\n'}
                            ২. নিজে বা আপনার পছন্দের কুরিয়ারে পার্সেল পাঠিয়ে &quot;পার্সেল পাঠিয়েছি&quot; চাপুন।{'\n'}
                            ৩. ক্রেতা পার্সেল পেয়ে টাকা দিলে &quot;ডেলিভারি সম্পন্ন&quot; চাপুন।
                        </Text>
                    </Card>
                ) : null}

                {isCourierOrder ? (
                    <Card>
                        <SectionTitle>Pathao কুরিয়ার</SectionTitle>
                        {shipment ? (
                            <>
                                <Info
                                    label="অবস্থা"
                                    value={SHIPMENT_STATUS_LABEL[shipment.status] ?? shipment.status}
                                />
                                <Info label="পার্সেলের গায়ে লিখুন" value={shipment.merchant_order_id} />
                                {shipment.consignment_id ? (
                                    <Info label="কনসাইনমেন্ট আইডি" value={shipment.consignment_id} />
                                ) : null}
                                <Info label="ক্রেতার কাছ থেকে আদায়" value={`৳${shipment.amount_to_collect}`} />
                            </>
                        ) : (
                            <Text style={s.subText}>
                                &quot;Processing&quot; করলে Pathao পিকআপ বুক হবে। শিপড/সম্পন্ন স্ট্যাটাস কুরিয়ার থেকে স্বয়ংক্রিয়ভাবে আসবে।
                            </Text>
                        )}
                    </Card>
                ) : null}

                <Card>
                    <SectionTitle>Customer</SectionTitle>
                    <Info label="Name" value={order.full_name} />
                    <Info label="Phone" value={order.phone} />
                    <Info label="Email" value={order.email || 'N/A'} />
                </Card>

                <Card>
                    <SectionTitle>Delivery</SectionTitle>
                    <Info label="City" value={order.city} />
                    <Info label="Address" value={order.delivery_address} />
                </Card>

            </ScrollView>

            <ConfirmModal
                visible={pendingStatus !== null}
                title="স্ট্যাটাস আপডেট"
                description={pendingStatus ? STEP_CONFIRM[pendingStatus] ?? '' : ''}
                confirmText={updating ? 'আপডেট হচ্ছে...' : 'নিশ্চিত'}
                cancelText="ফিরে যান"
                onConfirm={() => confirmUpdate(pendingStatus!)}
                onCancel={() => {
                    if (updating) return
                    setPendingStatus(null)
                }}
            />

            <CancelOrderModal
                visible={cancelOpen}
                role="seller"
                submitting={updating}
                onConfirm={confirmCancel}
                onClose={() => setCancelOpen(false)}
            />

        </View>
    )
}

const Card = ({ children }: any) => <View style={s.card}>{children}</View>

const SectionTitle = ({ children }: any) => (
    <Text style={s.sectionTitle}>{children}</Text>
)

const Info = ({ label, value }: any) => (
    <View style={{ marginBottom: 8 }}>
        <Text style={s.labelText}>{label}</Text>
        <Text style={s.valueText}>{value}</Text>
    </View>
)

const ContactBtn = ({ label, onPress }: { label: string; onPress: () => void }) => (
    <Pressable onPress={onPress} style={s.contactBtn}>
        <Text style={s.contactBtnText}>{label}</Text>
    </Pressable>
)

const s = StyleSheet.create({
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    scroll: { padding: 15, paddingBottom: 40 },

    card: {
        backgroundColor: '#fff',
        padding: 15,
        borderRadius: 14,
        marginBottom: 12
    },

    sectionTitle: { fontSize: 12, opacity: 0.5, marginBottom: 8 },

    titleText: { fontSize: 16, fontWeight: '600' },

    subText: { fontSize: 13, opacity: 0.6 },

    badgeRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },

    badge: {
        backgroundColor: '#f0f0f0',
        borderRadius: 6,
        paddingHorizontal: 8,
        paddingVertical: 3
    },

    badgeText: { fontSize: 12, color: '#444', fontWeight: '500' },

    btnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },

    primaryBtn: {
        paddingVertical: 10,
        paddingHorizontal: 16,
        borderRadius: 10,
        backgroundColor: '#111'
    },

    primaryBtnText: { color: '#fff', fontSize: 14, fontWeight: '600' },

    cancelBtn: {
        paddingVertical: 10,
        paddingHorizontal: 16,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#ef4444'
    },

    cancelBtnText: { color: '#ef4444', fontSize: 14, fontWeight: '600' },

    contactBtn: {
        paddingVertical: 8,
        paddingHorizontal: 14,
        borderRadius: 10,
        backgroundColor: '#f0f6ff'
    },

    contactBtnText: { color: '#2563eb', fontSize: 13, fontWeight: '600' },

    collectBox: {
        marginTop: 14,
        padding: 12,
        borderRadius: 10,
        backgroundColor: '#fff7ed'
    },

    collectAmount: { fontSize: 20, fontWeight: '700', color: '#c2410c', marginVertical: 2 },

    guide: { marginTop: 14, fontSize: 13, lineHeight: 21, color: '#444' },

    labelText: { fontSize: 11, opacity: 0.5 },

    valueText: { fontSize: 14, fontWeight: '500' }
})

export default SalesDetails
