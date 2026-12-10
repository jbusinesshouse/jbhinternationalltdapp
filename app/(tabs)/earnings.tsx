import { showAppAlert } from '@/context/AppAlertContext'
import { useFocusedProfile } from '@/hooks/useProfile'
import { isSellerAccount } from '@/lib/accountType'
import {
    cancelWithdrawal,
    type EarningsEntry,
    type EarningsSummary,
    fetchEarningsEntries,
    fetchEarningsSummary,
    fetchPayoutMethods,
    fetchWithdrawals,
    formatDateTimeBn,
    PAYOUT_METHOD_LABEL,
    type PayoutMethod,
    type PayoutMethodKind,
    requestWithdrawal,
    type Withdrawal,
    WITHDRAWAL_STATUS_LABEL,
} from '@/lib/earnings'
import { goToSignIn } from '@/lib/guestAuth'
import { es, PRIMARY, WITHDRAWAL_BADGE } from '@/styles/earnings'
import { type Href, router, useFocusEffect } from 'expo-router'
import React, { useCallback, useState } from 'react'
import {
    ActivityIndicator,
    Pressable,
    RefreshControl,
    ScrollView,
    Text,
    TextInput,
    View,
} from 'react-native'

const bn = (n: number) => n.toLocaleString('bn-BD')
const taka = (n: number) => `৳${Math.round(n).toLocaleString('bn-BD')}`
const date = (iso: string) =>
    new Date(iso).toLocaleString('bn-BD', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

function methodLine(w: { method: PayoutMethodKind; account_number_masked: string; bank_name?: string | null }) {
    const name = w.method === 'bank' && w.bank_name ? w.bank_name : PAYOUT_METHOD_LABEL[w.method]
    return `${name} · ${w.account_number_masked}`
}

function Stat({ label, value, hint, strong }: { label: string; value: string; hint?: string; strong?: boolean }) {
    return (
        <View style={[es.stat, strong && es.statStrong]}>
            <Text style={es.statLabel}>{label}</Text>
            <Text style={[es.statValue, strong && { color: '#9A3412' }]}>{value}</Text>
            {hint ? <Text style={es.statHint}>{hint}</Text> : null}
        </View>
    )
}

function Badge({ status }: { status: Withdrawal['status'] }) {
    const tone = WITHDRAWAL_BADGE[status]
    return <Text style={[es.badge, { backgroundColor: tone.bg, color: tone.fg }]}>{WITHDRAWAL_STATUS_LABEL[status]}</Text>
}

type Data = {
    summary: EarningsSummary
    methods: PayoutMethod[]
    withdrawals: Withdrawal[]
    entries: EarningsEntry[]
    entriesTotal: number
}

export default function EarningsTab() {
    const { profile, loading: profileLoading } = useFocusedProfile()
    const [data, setData] = useState<Data | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [refreshing, setRefreshing] = useState(false)
    const [amount, setAmount] = useState('')
    const [method, setMethod] = useState<PayoutMethodKind | ''>('')
    const [submitting, setSubmitting] = useState(false)
    const isSeller = isSellerAccount(profile?.store_type)

    const load = useCallback(async () => {
        try {
            const [summary, m, w, e] = await Promise.all([
                fetchEarningsSummary(),
                fetchPayoutMethods(),
                fetchWithdrawals(0, 10),
                fetchEarningsEntries(0, 30),
            ])
            setData({ summary, methods: m.methods, withdrawals: w.withdrawals, entries: e.entries, entriesTotal: e.total })
            setError(null)
            setMethod((prev) => prev || (m.methods.find((x) => x.is_default && x.ready) ?? m.methods.find((x) => x.ready))?.method || '')
        } catch (err) {
            setError(err instanceof Error ? err.message : 'তথ্য লোড করা যায়নি।')
        }
    }, [])

    // Refresh whenever the tab is opened: a payout may have landed meanwhile.
    useFocusEffect(
        useCallback(() => {
            if (isSeller) void load()
        }, [isSeller, load])
    )

    const onRefresh = useCallback(async () => {
        setRefreshing(true)
        await load()
        setRefreshing(false)
    }, [load])

    if (profileLoading) {
        return (
            <View style={es.center}>
                <ActivityIndicator size="large" color={PRIMARY} />
            </View>
        )
    }
    if (!profile) {
        return (
            <View style={es.center}>
                <Text style={es.sectionTitle}>সাইন ইন প্রয়োজন</Text>
                <Pressable style={es.btn} onPress={() => goToSignIn('/(tabs)/earnings')}>
                    <Text style={es.btnText}>Sign In</Text>
                </Pressable>
            </View>
        )
    }
    if (!isSeller) {
        return (
            <View style={es.center}>
                <Text style={es.text}>আয় ও টাকা তোলা শুধু বিক্রেতাদের জন্য।</Text>
            </View>
        )
    }

    const summary = data?.summary
    const methods = data?.methods ?? []
    const amountNum = Number(amount)
    const open = summary?.open_withdrawal ?? null
    const canWithdraw = Boolean(summary && summary.balance.withdrawable >= summary.rules.min_amount)

    const submit = () => {
        if (!summary) return
        const rules = summary.rules
        let problem: string | null = null
        if (!method) problem = 'কোন মাধ্যমে টাকা নেবেন বাছাই করুন।'
        else if (!(amountNum > 0)) problem = 'কত টাকা তুলবেন লিখুন।'
        else if (amountNum < rules.min_amount) problem = `সর্বনিম্ন ${taka(rules.min_amount)} তোলা যাবে।`
        else if (amountNum > summary.balance.withdrawable) problem = `সর্বোচ্চ ${taka(summary.balance.withdrawable)} তোলা যাবে।`
        if (problem) {
            showAppAlert('টাকা তোলা', problem)
            return
        }
        const chosen = methods.find((m) => m.method === method)!
        showAppAlert('টাকা তোলার অনুরোধ', `${taka(Math.floor(amountNum))} পাঠানো হবে: ${methodLine(chosen)}`, [
            { text: 'বাতিল', style: 'cancel' },
            {
                text: 'নিশ্চিত করুন',
                onPress: async () => {
                    setSubmitting(true)
                    try {
                        await requestWithdrawal(Math.floor(amountNum), method as PayoutMethodKind)
                        setAmount('')
                        await load()
                    } catch (err) {
                        showAppAlert('টাকা তোলা', err instanceof Error ? err.message : 'অনুরোধ পাঠানো যায়নি।')
                    } finally {
                        setSubmitting(false)
                    }
                },
            },
        ])
    }

    const cancelOpen = () => {
        if (!open) return
        showAppAlert('অনুরোধ বাতিল', 'টাকা তোলার অনুরোধটি বাতিল করবেন?', [
            { text: 'না', style: 'cancel' },
            {
                text: 'বাতিল করুন',
                style: 'destructive',
                onPress: async () => {
                    try {
                        await cancelWithdrawal(open.id)
                        await load()
                    } catch (err) {
                        showAppAlert('টাকা তোলা', err instanceof Error ? err.message : 'বাতিল করা যায়নি।')
                    }
                },
            },
        ])
    }

    return (
        <View style={es.screen}>
            <View style={es.header}>
                <Text style={es.headerTitle}>আয় ও টাকা তোলা</Text>
                <Pressable onPress={() => router.push('/paymentMethods' as Href)} hitSlop={10}>
                    <Text style={es.headerLink}>পেমেন্ট মাধ্যম</Text>
                </Pressable>
            </View>

            <ScrollView
                contentContainerStyle={es.body}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
                keyboardShouldPersistTaps="handled"
            >
                {!summary ? (
                    error ? (
                        <View style={es.card}>
                            <Text style={es.error}>{error}</Text>
                            <Pressable style={[es.btnOutline, { marginTop: 10 }]} onPress={() => void load()}>
                                <Text style={es.btnOutlineText}>আবার চেষ্টা করুন</Text>
                            </Pressable>
                        </View>
                    ) : (
                        <ActivityIndicator style={{ marginTop: 40 }} color={PRIMARY} />
                    )
                ) : (
                    <>
                        <View style={es.statGrid}>
                            <Stat label="তোলা যাবে" value={taka(summary.balance.withdrawable)} strong />
                            <Stat
                                label="Pathao থেকে আসছে"
                                value={taka(summary.balance.awaiting_settlement)}
                                hint="ডেলিভারি হয়েছে, টাকা এখনো আসেনি"
                            />
                            <Stat label="তোলার প্রক্রিয়ায়" value={taka(summary.balance.pending_withdrawal)} />
                            <Stat label="মোট তোলা হয়েছে" value={taka(summary.balance.paid_out)} />
                        </View>

                        <View style={es.card}>
                            <Text style={es.sectionTitle}>বিক্রির হিসাব</Text>
                            <View style={es.statGrid}>
                                <View style={{ flexBasis: '45%', flexGrow: 1 }}>
                                    <Text style={es.statLabel}>ডেলিভারি হওয়া অর্ডার</Text>
                                    <Text style={es.statValue}>{bn(summary.sales.delivered_orders)}</Text>
                                </View>
                                <View style={{ flexBasis: '45%', flexGrow: 1 }}>
                                    <Text style={es.statLabel}>মোট বিক্রি</Text>
                                    <Text style={es.statValue}>{taka(summary.sales.total_sold)}</Text>
                                </View>
                                <View style={{ flexBasis: '45%', flexGrow: 1 }}>
                                    <Text style={es.statLabel}>এই মাসের অর্ডার</Text>
                                    <Text style={es.statValue}>{bn(summary.sales.this_month.delivered_orders)}</Text>
                                </View>
                                <View style={{ flexBasis: '45%', flexGrow: 1 }}>
                                    <Text style={es.statLabel}>এই মাসের বিক্রি</Text>
                                    <Text style={es.statValue}>{taka(summary.sales.this_month.total_sold)}</Text>
                                </View>
                            </View>
                            {(summary.sales.direct_total ?? 0) > 0 && (
                                <Text style={[es.text, { marginTop: 10 }]}>
                                    মোট বিক্রির মধ্যে {taka(summary.sales.direct_total ?? 0)} আগের অর্ডারের, যার টাকা আপনি ক্রেতার কাছ থেকে
                                    সরাসরি পেয়েছেন। এটি তোলা যাবে না।
                                </Text>
                            )}
                            <Text style={[es.muted, { marginTop: 8 }]}>
                                শুধু ডেলিভারি হওয়া অর্ডার গোনা হয়। টাকার হিসাব আপনার পণ্যের দামে, JBH সার্ভিস চার্জ ও ডেলিভারি চার্জ ছাড়া।
                            </Text>
                        </View>

                        <View style={es.card}>
                            <Text style={es.sectionTitle}>টাকা তুলুন</Text>
                            {open ? (
                                <View style={{ gap: 6 }}>
                                    <View style={[es.row, { justifyContent: 'space-between' }]}>
                                        <Text style={es.statValue}>{taka(open.amount)}</Text>
                                        <Badge status={open.status} />
                                    </View>
                                    <Text style={es.muted}>{methodLine(open)}</Text>
                                    <Text style={es.text}>
                                        অনুরোধ করা হয়েছে {date(open.requested_at)}। সাধারণত {bn(summary.rules.payout_hours)} ঘণ্টার মধ্যে টাকা পাঠানো হয়।
                                    </Text>
                                    {open.can_cancel && (
                                        <Pressable style={es.btnOutline} onPress={cancelOpen}>
                                            <Text style={es.btnOutlineText}>অনুরোধ বাতিল করুন</Text>
                                        </Pressable>
                                    )}
                                </View>
                            ) : methods.length === 0 ? (
                                <View style={{ gap: 10 }}>
                                    <Text style={es.text}>টাকা তুলতে আগে বিকাশ, নগদ বা ব্যাংকের তথ্য যোগ করুন।</Text>
                                    <Pressable style={es.btn} onPress={() => router.push('/paymentMethods' as Href)}>
                                        <Text style={es.btnText}>পেমেন্ট মাধ্যম যোগ করুন</Text>
                                    </Pressable>
                                </View>
                            ) : (
                                <View style={{ gap: 10 }}>
                                    <Text style={es.label}>কোথায় নেবেন</Text>
                                    <View style={[es.row, { flexWrap: 'wrap' }]}>
                                        {methods.map((m) => {
                                            const active = method === m.method
                                            return (
                                                <Pressable
                                                    key={m.method}
                                                    disabled={!m.ready}
                                                    onPress={() => setMethod(m.method)}
                                                    style={[es.chip, active && es.chipActive, !m.ready && es.btnDisabled]}
                                                >
                                                    <Text style={[es.chipText, active && es.chipTextActive]}>{methodLine(m)}</Text>
                                                    {!m.ready && (
                                                        <Text style={es.statHint}>{formatDateTimeBn(m.usable_from)} থেকে</Text>
                                                    )}
                                                </Pressable>
                                            )
                                        })}
                                    </View>
                                    <Text style={es.label}>টাকার পরিমাণ</Text>
                                    <View style={es.row}>
                                        <TextInput
                                            style={[es.input, { flex: 1 }]}
                                            keyboardType="number-pad"
                                            placeholder={`কমপক্ষে ${taka(summary.rules.min_amount)}`}
                                            placeholderTextColor="#9CA3AF"
                                            value={amount}
                                            editable={canWithdraw}
                                            onChangeText={(v) => setAmount(v.replace(/[^\d]/g, ''))}
                                        />
                                        <Pressable
                                            style={[es.btnOutline, !canWithdraw && es.btnDisabled]}
                                            disabled={!canWithdraw}
                                            onPress={() => setAmount(String(Math.floor(summary.balance.withdrawable)))}
                                        >
                                            <Text style={es.btnOutlineText}>সব</Text>
                                        </Pressable>
                                    </View>
                                    {!canWithdraw && (
                                        <Text style={es.muted}>তুলতে কমপক্ষে {taka(summary.rules.min_amount)} ব্যালেন্স লাগবে।</Text>
                                    )}
                                    <Pressable
                                        style={[es.btn, (!canWithdraw || submitting) && es.btnDisabled]}
                                        disabled={!canWithdraw || submitting}
                                        onPress={submit}
                                    >
                                        {submitting ? (
                                            <ActivityIndicator color="#fff" />
                                        ) : (
                                            <Text style={es.btnText}>টাকা তোলার অনুরোধ করুন</Text>
                                        )}
                                    </Pressable>
                                    <Text style={es.muted}>
                                        {bn(summary.rules.payout_hours)} ঘণ্টার মধ্যে পাঠানো হয়। পাঠানোর খরচ JBH দেয়, আপনি পুরো টাকা পাবেন।
                                    </Text>
                                </View>
                            )}
                        </View>

                        {data!.withdrawals.length > 0 && (
                            <View style={es.card}>
                                <Text style={es.sectionTitle}>টাকা তোলার ইতিহাস</Text>
                                {data!.withdrawals.map((w) => (
                                    <View key={w.id} style={es.listRow}>
                                        <View style={{ flex: 1 }}>
                                            <Text style={[es.text, es.bold]}>{taka(w.amount)}</Text>
                                            <Text style={es.muted}>
                                                {methodLine(w)} · {date(w.requested_at)}
                                            </Text>
                                            {w.reference ? <Text style={es.muted}>রেফারেন্স: {w.reference}</Text> : null}
                                            {w.reject_reason ? (
                                                <Text style={[es.muted, { color: '#B42318' }]}>কারণ: {w.reject_reason}</Text>
                                            ) : null}
                                        </View>
                                        <Badge status={w.status} />
                                    </View>
                                ))}
                            </View>
                        )}

                        <View style={es.card}>
                            <Text style={es.sectionTitle}>লেনদেন</Text>
                            {data!.entries.length === 0 ? (
                                <Text style={es.muted}>অর্ডার ডেলিভারি হলে এখানে আপনার আয় দেখা যাবে।</Text>
                            ) : (
                                data!.entries.map((e) => {
                                    const isSale = e.entry_type === 'sale'
                                    return (
                                        <Pressable
                                            key={e.id}
                                            style={es.listRow}
                                            disabled={!isSale || !e.order_id}
                                            onPress={() => router.push(`/sales/${e.order_id}` as Href)}
                                        >
                                            <View style={{ flex: 1 }}>
                                                <Text style={es.text} numberOfLines={1}>
                                                    {isSale
                                                        ? `${e.product_name ?? 'অর্ডার'}${e.quantity ? ` × ${bn(e.quantity)}` : ''}`
                                                        : e.entry_type === 'payout'
                                                          ? 'টাকা তোলা হয়েছে'
                                                          : 'সমন্বয়'}
                                                </Text>
                                                <Text style={es.muted}>
                                                    {date(e.created_at)}
                                                    {isSale && e.status === 'awaiting_settlement' ? ' · Pathao থেকে আসছে' : ''}
                                                </Text>
                                            </View>
                                            <Text style={[es.bold, { color: e.amount < 0 ? '#111' : '#0F766E' }]}>
                                                {e.amount < 0 ? `−${taka(-e.amount)}` : `+${taka(e.amount)}`}
                                            </Text>
                                        </Pressable>
                                    )
                                })
                            )}
                            {data!.entries.length < data!.entriesTotal && (
                                <Text style={[es.muted, { marginTop: 8 }]}>
                                    সাম্প্রতিক {bn(data!.entries.length)}টি লেনদেন দেখানো হচ্ছে।
                                </Text>
                            )}
                        </View>
                    </>
                )}
            </ScrollView>
        </View>
    )
}
