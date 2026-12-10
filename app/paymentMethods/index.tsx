import OtpCodeInput, { useCountdown } from '@/components/account/OtpCodeInput'
import { showAppAlert } from '@/context/AppAlertContext'
import {
    deletePayoutMethod,
    fetchPayoutMethods,
    formatDateTimeBn,
    PAYOUT_METHOD_LABEL,
    type PayoutMethod,
    type PayoutMethodForm,
    type PayoutMethodKind,
    savePayoutMethod,
    sendPayoutMethodCode,
    setDefaultPayoutMethod,
} from '@/lib/earnings'
import { es, PRIMARY } from '@/styles/earnings'
import { useNavigation } from 'expo-router'
import React, { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native'

const KINDS: PayoutMethodKind[] = ['bkash', 'nagad', 'bank']
const HINT: Record<PayoutMethodKind, string> = {
    bkash: 'পার্সোনাল বিকাশ নম্বর',
    nagad: 'পার্সোনাল নগদ নম্বর',
    bank: 'আপনার নামের ব্যাংক অ্যাকাউন্ট',
}
const msg = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback)

function Field({
    label,
    value,
    onChange,
    numeric,
    placeholder,
}: {
    label: string
    value: string
    onChange: (v: string) => void
    numeric?: boolean
    placeholder?: string
}) {
    return (
        <View>
            <Text style={es.label}>{label}</Text>
            <TextInput
                style={es.input}
                value={value}
                onChangeText={onChange}
                keyboardType={numeric ? 'number-pad' : 'default'}
                placeholder={placeholder}
                placeholderTextColor="#9CA3AF"
            />
        </View>
    )
}

function Editor({
    initial,
    isFirst,
    onDone,
    onCancel,
}: {
    initial: PayoutMethodForm
    isFirst: boolean
    onDone: () => void
    onCancel: () => void
}) {
    const [form, setForm] = useState(initial)
    const [makeDefault, setMakeDefault] = useState(isFirst)
    const [codePhone, setCodePhone] = useState<string | null>(null)
    const [debugOtp, setDebugOtp] = useState<string | null>(null)
    const [code, setCode] = useState('')
    const [sending, setSending] = useState(false)
    const [saving, setSaving] = useState(false)
    const [resendIn, startResend] = useCountdown()
    const isBank = form.method === 'bank'
    const set = (key: keyof PayoutMethodForm) => (v: string) => setForm((f) => ({ ...f, [key]: v }))

    const filled =
        form.account_name.trim().length >= 2 &&
        form.account_number.trim().length >= (isBank ? 6 : 11) &&
        (!isBank || (Boolean(form.bank_name?.trim()) && Boolean(form.branch_name?.trim())))

    const sendCode = async () => {
        setSending(true)
        try {
            const res = await sendPayoutMethodCode()
            setCodePhone(res.phone)
            setDebugOtp(res.debugOtp ?? null)
            startResend(res.resendAfterSeconds)
        } catch (err) {
            showAppAlert('যাচাই কোড', msg(err, 'কোড পাঠানো যায়নি।'))
        } finally {
            setSending(false)
        }
    }

    const save = async () => {
        setSaving(true)
        try {
            const body: PayoutMethodForm = isBank
                ? form
                : { method: form.method, account_name: form.account_name, account_number: form.account_number }
            await savePayoutMethod(body, code, makeDefault)
            onDone()
        } catch (err) {
            showAppAlert('সেভ করা যায়নি', msg(err, 'আবার চেষ্টা করুন।'))
        } finally {
            setSaving(false)
        }
    }

    return (
        <View style={{ gap: 10, marginTop: 12, borderTopWidth: 1, borderTopColor: '#eee', paddingTop: 12 }}>
            <Field label="অ্যাকাউন্টধারীর নাম" value={form.account_name} onChange={set('account_name')} />
            <Field
                label={isBank ? 'অ্যাকাউন্ট নম্বর' : `${PAYOUT_METHOD_LABEL[form.method]} নম্বর`}
                value={form.account_number}
                onChange={set('account_number')}
                numeric
                placeholder={isBank ? '' : '01XXXXXXXXX'}
            />
            {isBank && (
                <>
                    <Field label="ব্যাংকের নাম" value={form.bank_name ?? ''} onChange={set('bank_name')} />
                    <Field label="শাখা" value={form.branch_name ?? ''} onChange={set('branch_name')} />
                    <Field label="রাউটিং নম্বর (ঐচ্ছিক)" value={form.routing_number ?? ''} onChange={set('routing_number')} numeric />
                </>
            )}
            <View style={[es.row, { justifyContent: 'space-between' }]}>
                <Text style={es.text}>এটি আমার ডিফল্ট মাধ্যম</Text>
                <Switch value={makeDefault} onValueChange={setMakeDefault} trackColor={{ true: PRIMARY }} />
            </View>

            {codePhone ? (
                <OtpCodeInput
                    phone={codePhone}
                    code={code}
                    onCodeChange={setCode}
                    onVerify={() => void save()}
                    onResend={() => void sendCode()}
                    resendIn={resendIn}
                    verifying={saving}
                    resending={sending}
                    verifyLabel="সেভ করুন"
                    debugOtp={debugOtp}
                />
            ) : (
                <>
                    <Pressable
                        style={[es.btn, (!filled || sending) && es.btnDisabled]}
                        disabled={!filled || sending}
                        onPress={() => void sendCode()}
                    >
                        {sending ? <ActivityIndicator color="#fff" /> : <Text style={es.btnText}>যাচাই কোড পাঠান</Text>}
                    </Pressable>
                    <Text style={es.muted}>নিরাপত্তার জন্য কোডটি আপনার অ্যাকাউন্টের মোবাইল নম্বরে যাবে।</Text>
                </>
            )}
            <Pressable style={es.btnOutline} onPress={onCancel} disabled={saving}>
                <Text style={es.btnOutlineText}>বাতিল</Text>
            </Pressable>
        </View>
    )
}

export default function PaymentMethodsScreen() {
    const navigation = useNavigation()
    const [methods, setMethods] = useState<PayoutMethod[] | null>(null)
    const [codePhone, setCodePhone] = useState<string | null>(null)
    const [editing, setEditing] = useState<PayoutMethodForm | null>(null)

    const apply = useCallback((res: Awaited<ReturnType<typeof fetchPayoutMethods>>) => {
        setMethods(res.methods)
        setCodePhone(res.code_phone)
    }, [])
    const fail = useCallback((err: unknown) => {
        showAppAlert('পেমেন্ট মাধ্যম', msg(err, 'তথ্য লোড করা যায়নি।'))
        setMethods([])
    }, [])
    const load = useCallback(() => fetchPayoutMethods().then(apply, fail), [apply, fail])

    useEffect(() => {
        let cancelled = false
        fetchPayoutMethods().then(
            (res) => !cancelled && apply(res),
            (err) => !cancelled && fail(err)
        )
        return () => {
            cancelled = true
        }
    }, [apply, fail])

    const run = async (fn: () => Promise<unknown>) => {
        try {
            await fn()
            await load()
        } catch (err) {
            showAppAlert('পেমেন্ট মাধ্যম', msg(err, 'কাজটি করা যায়নি।'))
        }
    }

    const confirmRemove = (kind: PayoutMethodKind) =>
        showAppAlert('মাধ্যমটি মুছবেন?', `${PAYOUT_METHOD_LABEL[kind]}-এর তথ্য মুছে যাবে।`, [
            { text: 'না', style: 'cancel' },
            { text: 'মুছুন', style: 'destructive', onPress: () => void run(() => deletePayoutMethod(kind)) },
        ])

    return (
        <View style={es.screen}>
            <View style={es.header}>
                <Pressable onPress={() => navigation.goBack()} hitSlop={10}>
                    <Text style={es.back}>‹</Text>
                </Pressable>
                <Text style={es.headerTitle}>পেমেন্ট মাধ্যম</Text>
                <View style={{ width: 24 }} />
            </View>
            <ScrollView contentContainerStyle={es.body} keyboardShouldPersistTaps="handled">
                <Text style={es.muted}>বিক্রির টাকা কোথায় নেবেন: বিকাশ, নগদ বা ব্যাংক। প্রতিটির একটি করে যোগ করা যাবে।</Text>
                {methods && !codePhone && (
                    <Text style={es.error}>
                        প্রোফাইলে সঠিক মোবাইল নম্বর নেই, তাই যাচাই কোড পাঠানো যাবে না। আগে মোবাইল নম্বর ঠিক করুন।
                    </Text>
                )}
                {!methods ? (
                    <ActivityIndicator style={{ marginTop: 30 }} color={PRIMARY} />
                ) : (
                    KINDS.map((kind) => {
                        const saved = methods.find((m) => m.method === kind)
                        const isEditing = editing?.method === kind
                        return (
                            <View key={kind} style={es.card}>
                                <View style={[es.row, { justifyContent: 'space-between' }]}>
                                    <Text style={es.sectionTitle}>
                                        {PAYOUT_METHOD_LABEL[kind]}
                                        {saved?.is_default ? '  · ডিফল্ট' : ''}
                                    </Text>
                                </View>
                                {saved ? (
                                    <View style={{ gap: 2 }}>
                                        <Text style={[es.text, es.bold]}>
                                            {saved.account_number_masked} · {saved.account_name}
                                        </Text>
                                        {kind === 'bank' && (
                                            <Text style={es.muted}>
                                                {saved.bank_name}, {saved.branch_name}
                                                {saved.routing_number ? ` · রাউটিং ${saved.routing_number}` : ''}
                                            </Text>
                                        )}
                                        {!saved.ready && (
                                            <Text style={es.warn}>
                                                নিরাপত্তার জন্য {formatDateTimeBn(saved.usable_from)} থেকে এই মাধ্যমে টাকা নেওয়া যাবে।
                                            </Text>
                                        )}
                                    </View>
                                ) : (
                                    <Text style={es.muted}>{HINT[kind]} যোগ করা নেই।</Text>
                                )}

                                {isEditing && editing ? (
                                    <Editor
                                        initial={editing}
                                        isFirst={methods.length === 0 || Boolean(saved?.is_default)}
                                        onCancel={() => setEditing(null)}
                                        onDone={() => {
                                            setEditing(null)
                                            void load()
                                        }}
                                    />
                                ) : (
                                    <View style={[es.row, { flexWrap: 'wrap', marginTop: 10 }]}>
                                        <Pressable
                                            style={[saved ? es.btnOutline : es.btn, !codePhone && es.btnDisabled]}
                                            disabled={!codePhone}
                                            onPress={() =>
                                                setEditing({
                                                    method: kind,
                                                    account_name: saved?.account_name ?? '',
                                                    // The full number never comes back from the API: type it again.
                                                    account_number: '',
                                                    bank_name: saved?.bank_name ?? '',
                                                    branch_name: saved?.branch_name ?? '',
                                                    routing_number: saved?.routing_number ?? '',
                                                })
                                            }
                                        >
                                            <Text style={saved ? es.btnOutlineText : es.btnText}>
                                                {saved ? 'পরিবর্তন' : 'যোগ করুন'}
                                            </Text>
                                        </Pressable>
                                        {saved && !saved.is_default && (
                                            <Pressable style={es.btnOutline} onPress={() => void run(() => setDefaultPayoutMethod(kind))}>
                                                <Text style={es.btnOutlineText}>ডিফল্ট করুন</Text>
                                            </Pressable>
                                        )}
                                        {saved && (
                                            <Pressable style={es.btnOutline} onPress={() => confirmRemove(kind)}>
                                                <Text style={[es.btnOutlineText, { color: '#B42318' }]}>মুছুন</Text>
                                            </Pressable>
                                        )}
                                    </View>
                                )}
                            </View>
                        )
                    })
                )}
                <Text style={es.muted}>
                    সঠিক নম্বর ও নাম দেওয়া আপনার দায়িত্ব; ভুল তথ্যে পাঠানো টাকা ফেরত আনা সম্ভব নাও হতে পারে। প্রতিটি পরিবর্তনের SMS
                    আপনার মোবাইলে যায়।
                </Text>
            </ScrollView>
        </View>
    )
}
