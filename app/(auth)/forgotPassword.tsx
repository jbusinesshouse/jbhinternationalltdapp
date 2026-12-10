import PasswordInput from '@/components/ui/PasswordInput'
import { showAppAlert } from '@/context/AppAlertContext'
import {
    formatCountdown,
    normalizeBdPhone,
    onlyAsciiDigits,
    otpErrorMessage,
    requestPasswordResetOtp,
    resetPasswordWithOtp,
    verifyPasswordResetOtp,
} from '@/lib/phoneOtp'
import { supabase } from '@/lib/supabase'
import { useRouter } from 'expo-router'
import React, { useEffect, useState } from 'react'
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native'

/** Phone number → SMS code → new password, then signed in. */
export default function ForgotPassword() {
    const router = useRouter()
    const [step, setStep] = useState<'phone' | 'code' | 'password'>('phone')
    const [phone, setPhone] = useState('')
    const [code, setCode] = useState('')
    const [password, setPassword] = useState('')
    const [confirm, setConfirm] = useState('')
    const [busy, setBusy] = useState(false)
    const [resendIn, setResendIn] = useState(0)
    const [debugOtp, setDebugOtp] = useState<string | null>(null)

    useEffect(() => {
        if (resendIn <= 0) return
        const t = setTimeout(() => setResendIn((n) => n - 1), 1000)
        return () => clearTimeout(t)
    }, [resendIn])

    const sendCode = async () => {
        const normalized = normalizeBdPhone(phone)
        if (!normalized) {
            showAppAlert('ভুল নম্বর', 'সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)।')
            return
        }
        setBusy(true)
        try {
            const sent = await requestPasswordResetOtp(normalized)
            setPhone(normalized)
            setCode('')
            setDebugOtp(sent.debugOtp ?? null)
            setResendIn(sent.resendAfterSeconds ?? 120)
            setStep('code')
        } catch (err) {
            showAppAlert('সমস্যা', otpErrorMessage(err, 'কোড পাঠানো যায়নি। আবার চেষ্টা করুন।'))
        } finally {
            setBusy(false)
        }
    }

    const verify = async () => {
        if (code.length !== 6) {
            showAppAlert('তথ্য অসম্পূর্ণ', 'SMS-এ পাওয়া ৬ সংখ্যার কোডটি দিন।')
            return
        }
        setBusy(true)
        try {
            await verifyPasswordResetOtp(phone, code)
            setStep('password')
        } catch (err) {
            showAppAlert('সমস্যা', otpErrorMessage(err, 'যাচাই করা যায়নি।'))
        } finally {
            setBusy(false)
        }
    }

    const save = async () => {
        if (password.length < 6) {
            showAppAlert('পাসওয়ার্ড ছোট', 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।')
            return
        }
        if (password !== confirm) {
            showAppAlert('মিলছে না', 'দুটি পাসওয়ার্ড মিলছে না।')
            return
        }
        setBusy(true)
        let email: string
        try {
            const res = await resetPasswordWithOtp(phone, code, password)
            email = res.email
        } catch (err) {
            showAppAlert('সমস্যা', otpErrorMessage(err, 'পাসওয়ার্ড পরিবর্তন করা যায়নি।'))
            // The code ran out while typing: start again from the number.
            const errorCode = (err as { code?: string } | null)?.code
            if (errorCode === 'OTP_EXPIRED' || errorCode === 'OTP_NOT_FOUND' || errorCode === 'OTP_USED') {
                setStep('phone')
            }
            setBusy(false)
            return
        }
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) {
            setBusy(false)
            showAppAlert('সফল', 'পাসওয়ার্ড পরিবর্তন হয়েছে। এখন সাইন ইন করুন।')
            router.back()
            return
        }
        // Sign out anyone else who was using the old password. Navigation is automatic.
        await supabase.auth.signOut({ scope: 'others' }).catch(() => undefined)
        showAppAlert('সফল', 'আপনার পাসওয়ার্ড পরিবর্তন হয়েছে।')
    }

    const button = (label: string, onPress: () => void) => (
        <TouchableOpacity style={s.button} onPress={onPress} disabled={busy}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.buttonText}>{label}</Text>}
        </TouchableOpacity>
    )

    return (
        <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
            <View style={s.container}>
                <Text style={s.title}>পাসওয়ার্ড ভুলে গেছেন?</Text>

                {step === 'phone' ? (
                    <>
                        <Text style={s.subtitle}>
                            যে মোবাইল নম্বর দিয়ে অ্যাকাউন্ট খুলেছিলেন সেটি দিন। আমরা SMS-এ একটি কোড পাঠাব।
                        </Text>
                        <TextInput
                            style={s.input}
                            placeholder="01XXXXXXXXX"
                            placeholderTextColor="#9CA3AF"
                            keyboardType="phone-pad"
                            value={phone}
                            onChangeText={setPhone}
                        />
                        {button('কোড পাঠান', sendCode)}
                    </>
                ) : step === 'code' ? (
                    <>
                        <Text style={s.subtitle}>{phone} নম্বরে একটি ৬ সংখ্যার কোড পাঠানো হয়েছে।</Text>
                        <TextInput
                            style={[s.input, s.code]}
                            placeholder="৬ সংখ্যার কোড"
                            placeholderTextColor="#9CA3AF"
                            keyboardType="number-pad"
                            autoComplete="sms-otp"
                            textContentType="oneTimeCode"
                            value={code}
                            onChangeText={(v) => setCode(onlyAsciiDigits(v))}
                        />
                        {debugOtp ? <Text style={s.subtitle}>টেস্ট কোড: {debugOtp}</Text> : null}
                        {button('যাচাই করুন', verify)}
                        {resendIn > 0 ? (
                            <Text style={s.link}>{formatCountdown(resendIn)} পরে আবার চাইতে পারবেন</Text>
                        ) : (
                            <TouchableOpacity onPress={sendCode} disabled={busy}>
                                <Text style={[s.link, s.linkStrong]}>আবার কোড পাঠান</Text>
                            </TouchableOpacity>
                        )}
                        <TouchableOpacity onPress={() => setStep('phone')}>
                            <Text style={s.link}>নম্বর পরিবর্তন করুন</Text>
                        </TouchableOpacity>
                    </>
                ) : (
                    <>
                        <Text style={s.subtitle}>নতুন পাসওয়ার্ড দিন।</Text>
                        <PasswordInput style={s.input} placeholder="নতুন পাসওয়ার্ড" value={password} onChangeText={setPassword} />
                        <PasswordInput style={s.input} placeholder="নতুন পাসওয়ার্ড আবার" value={confirm} onChangeText={setConfirm} />
                        {button('পাসওয়ার্ড সেট করুন', save)}
                    </>
                )}

                <TouchableOpacity onPress={() => router.back()}>
                    <Text style={[s.link, s.linkStrong]}>সাইন ইনে ফিরে যান</Text>
                </TouchableOpacity>
            </View>
        </ScrollView>
    )
}

const s = StyleSheet.create({
    container: { flex: 1, padding: 24, paddingTop: 80, backgroundColor: '#fff', justifyContent: 'center' },
    title: { fontSize: 24, fontWeight: '600', textAlign: 'center', marginBottom: 12, color: '#000' },
    subtitle: { fontSize: 15, color: '#666', textAlign: 'center', marginBottom: 20, lineHeight: 22 },
    input: {
        borderWidth: 1,
        borderColor: '#ddd',
        borderRadius: 8,
        padding: 14,
        marginBottom: 16,
        fontSize: 15,
        color: '#000',
        backgroundColor: '#fff',
    },
    code: { textAlign: 'center', fontSize: 20, letterSpacing: 4 },
    button: { backgroundColor: '#000', padding: 16, borderRadius: 8, alignItems: 'center', marginTop: 4 },
    buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
    link: { textAlign: 'center', color: '#666', fontSize: 14, marginTop: 18 },
    linkStrong: { color: '#f5832b', fontWeight: '600' },
})
