import OtpCodeInput, { useCountdown } from '@/components/account/OtpCodeInput'
import { showAppAlert } from '@/context/AppAlertContext'
import { useAuth } from '@/hooks/useAuth'
import {
    confirmPhoneChange,
    fetchPhoneStatus,
    normalizeBdPhone,
    otpErrorMessage,
    PhoneStatus,
    requestPhoneChangeOtp,
} from '@/lib/phoneOtp'
import { useNavigation } from 'expo-router'
import React, { useEffect, useState } from 'react'
import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native'

function formatBnDate(iso: string): string {
    try {
        return new Date(iso).toLocaleDateString('bn-BD', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
            timeZone: 'Asia/Dhaka',
        })
    } catch {
        return new Date(iso).toDateString()
    }
}

/**
 * Mobile number on the account. Changing it needs an SMS code to the new
 * number and is allowed once every 15 days (the API enforces both).
 * Older accounts can verify the number they already have.
 */
const PhoneScreen = () => {
    const navigation = useNavigation()
    const { refreshProfile } = useAuth()
    const [status, setStatus] = useState<PhoneStatus | null>(null)
    const [loadError, setLoadError] = useState<string | null>(null)
    const [mode, setMode] = useState<'idle' | 'enter' | 'code'>('idle')
    const [newPhone, setNewPhone] = useState('')
    const [sentTo, setSentTo] = useState<string | null>(null)
    const [otp, setOtp] = useState('')
    const [debugOtp, setDebugOtp] = useState<string | null>(null)
    const [busy, setBusy] = useState(false)
    const [resendIn, startResendCountdown] = useCountdown()

    useEffect(() => {
        fetchPhoneStatus()
            .then(setStatus)
            .catch((e) => setLoadError(otpErrorMessage(e, 'লোড করা যায়নি।')))
    }, [])

    const sendCode = async (rawPhone: string) => {
        const phone = normalizeBdPhone(rawPhone)
        if (!phone) {
            showAppAlert('মোবাইল নম্বর', 'সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)।')
            return
        }
        setBusy(true)
        try {
            const sent = await requestPhoneChangeOtp(phone)
            setSentTo(phone)
            setOtp('')
            setDebugOtp(sent.debugOtp ?? null)
            startResendCountdown(sent.resendAfterSeconds ?? 120)
            setMode('code')
        } catch (e) {
            showAppAlert('কোড পাঠানো যায়নি', otpErrorMessage(e, 'আবার চেষ্টা করুন।'))
        } finally {
            setBusy(false)
        }
    }

    const confirm = async () => {
        if (!sentTo || !status) return
        setBusy(true)
        try {
            await confirmPhoneChange(sentTo, otp)
            const changed = sentTo !== status.phone
            setStatus(await fetchPhoneStatus().catch(() => ({ ...status, phone: sentTo, verified: true })))
            setMode('idle')
            setSentTo(null)
            setNewPhone('')
            void refreshProfile()
            showAppAlert('সফল', changed ? 'মোবাইল নম্বর পরিবর্তন হয়েছে।' : 'মোবাইল নম্বর যাচাই হয়েছে।')
        } catch (e) {
            showAppAlert('যাচাই হয়নি', otpErrorMessage(e, 'আবার চেষ্টা করুন।'))
        } finally {
            setBusy(false)
        }
    }

    const cancel = () => {
        setMode('idle')
        setSentTo(null)
        setOtp('')
    }

    return (
        <View style={{ flex: 1, backgroundColor: '#f6f7fb' }}>
            <View style={s.header}>
                <Pressable onPress={() => navigation.goBack()} hitSlop={10}>
                    <Text style={s.back}>‹</Text>
                </Pressable>
                <Text style={s.headerTitle}>মোবাইল নম্বর</Text>
                <View style={{ width: 24 }} />
            </View>

            {!status ? (
                loadError ? (
                    <Text style={[s.body, { padding: 20, textAlign: 'center' }]}>{loadError}</Text>
                ) : (
                    <ActivityIndicator style={{ marginTop: 40 }} />
                )
            ) : (
                <ScrollView contentContainerStyle={{ padding: 15 }} keyboardShouldPersistTaps="handled">
                    <View style={s.card}>
                        <Text style={s.label}>বর্তমান নম্বর</Text>
                        <View style={s.phoneRow}>
                            <Text style={s.phone}>{status.phone || '—'}</Text>
                            <Text style={[s.badge, status.verified ? s.badgeOk : s.badgeWarn]}>
                                {status.verified ? '✓ যাচাই করা' : 'যাচাই করা হয়নি'}
                            </Text>
                        </View>

                        {mode === 'idle' ? (
                            <>
                                {!status.verified && status.phone ? (
                                    <Pressable
                                        style={[s.btnOutline, (busy || !status.smsAvailable) && s.disabled]}
                                        disabled={busy || !status.smsAvailable}
                                        onPress={() => void sendCode(status.phone ?? '')}
                                    >
                                        <Text style={s.btnOutlineText}>
                                            {busy ? 'পাঠানো হচ্ছে…' : 'এই নম্বর যাচাই করুন'}
                                        </Text>
                                    </Pressable>
                                ) : null}
                                {status.canChangeAt ? (
                                    <Text style={[s.body, { marginTop: 12 }]}>
                                        নম্বর ১৫ দিনে একবার পরিবর্তন করা যায়। {formatBnDate(status.canChangeAt)} থেকে
                                        আবার পরিবর্তন করতে পারবেন।
                                    </Text>
                                ) : (
                                    <Pressable
                                        style={[s.btn, (busy || !status.smsAvailable) && s.disabled]}
                                        disabled={busy || !status.smsAvailable}
                                        onPress={() => setMode('enter')}
                                    >
                                        <Text style={s.btnText}>নম্বর পরিবর্তন</Text>
                                    </Pressable>
                                )}
                                {!status.smsAvailable ? (
                                    <Text style={[s.body, { marginTop: 10 }]}>
                                        এই মুহূর্তে SMS পাঠানো যাচ্ছে না। কিছুক্ষণ পরে আবার চেষ্টা করুন।
                                    </Text>
                                ) : null}
                            </>
                        ) : null}

                        {mode === 'enter' ? (
                            <View style={{ marginTop: 12 }}>
                                <Text style={s.label}>নতুন মোবাইল নম্বর</Text>
                                <TextInput
                                    style={s.input}
                                    value={newPhone}
                                    onChangeText={setNewPhone}
                                    placeholder="01XXXXXXXXX"
                                    placeholderTextColor="#9CA3AF"
                                    keyboardType="phone-pad"
                                    autoComplete="tel"
                                    textContentType="telephoneNumber"
                                    autoFocus
                                />
                                <Text style={s.body}>
                                    নতুন নম্বরে একটি SMS কোড যাবে। পরিবর্তনের পর ১৫ দিন আবার পরিবর্তন করা যাবে না।
                                </Text>
                                <Pressable
                                    style={[s.btn, (busy || !newPhone.trim()) && s.disabled]}
                                    disabled={busy || !newPhone.trim()}
                                    onPress={() => void sendCode(newPhone)}
                                >
                                    {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.btnText}>কোড পাঠান</Text>}
                                </Pressable>
                                <Pressable style={s.cancel} onPress={cancel} disabled={busy}>
                                    <Text style={s.cancelText}>বাতিল</Text>
                                </Pressable>
                            </View>
                        ) : null}

                        {mode === 'code' && sentTo ? (
                            <View style={{ marginTop: 12 }}>
                                <OtpCodeInput
                                    phone={sentTo}
                                    code={otp}
                                    onCodeChange={setOtp}
                                    onVerify={() => void confirm()}
                                    onResend={() => void sendCode(sentTo)}
                                    resendIn={resendIn}
                                    verifying={busy}
                                    resending={busy}
                                    verifyLabel={sentTo === status.phone ? 'যাচাই করুন' : 'নম্বর পরিবর্তন করুন'}
                                    debugOtp={debugOtp}
                                />
                                <Pressable style={s.cancel} onPress={cancel} disabled={busy}>
                                    <Text style={s.cancelText}>বাতিল</Text>
                                </Pressable>
                            </View>
                        ) : null}
                    </View>
                </ScrollView>
            )}
        </View>
    )
}

export default PhoneScreen

const s = StyleSheet.create({
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 15,
        paddingTop: 50,
        paddingBottom: 12,
        backgroundColor: '#fff',
    },
    back: { fontSize: 28, color: '#111' },
    headerTitle: { fontSize: 17, fontWeight: '600', color: '#111' },
    card: { backgroundColor: '#fff', padding: 15, borderRadius: 14 },
    label: { fontSize: 13, color: '#777', marginBottom: 6 },
    phoneRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
    phone: { fontSize: 17, fontWeight: '700', color: '#111' },
    badge: {
        fontSize: 12,
        fontWeight: '700',
        paddingHorizontal: 10,
        paddingVertical: 3,
        borderRadius: 999,
        overflow: 'hidden',
    },
    badgeOk: { backgroundColor: '#e6f4f2', color: '#0f766e' },
    badgeWarn: { backgroundColor: '#FFF4E5', color: '#8A4B00' },
    body: { fontSize: 13, color: '#555', lineHeight: 19 },
    input: {
        borderWidth: 1,
        borderColor: '#ddd',
        padding: 12,
        borderRadius: 8,
        marginBottom: 8,
        color: '#111',
        fontSize: 16,
    },
    btn: {
        backgroundColor: '#f5832b',
        paddingVertical: 14,
        borderRadius: 10,
        alignItems: 'center',
        marginTop: 12,
    },
    btnText: { color: '#fff', fontWeight: '600' },
    btnOutline: {
        borderWidth: 1.5,
        borderColor: '#f5832b',
        paddingVertical: 12,
        borderRadius: 10,
        alignItems: 'center',
    },
    btnOutlineText: { color: '#c2410c', fontWeight: '600' },
    disabled: { opacity: 0.5 },
    cancel: { alignItems: 'center', marginTop: 16 },
    cancelText: { color: '#6B7280', fontWeight: '600' },
})
