import { formatCountdown, onlyAsciiDigits } from '@/lib/phoneOtp'
import React, { useEffect, useState } from 'react'
import { ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native'

/** Seconds-left countdown. Start it from an event handler (e.g. after a code is sent). */
export function useCountdown(): [number, (seconds: number) => void] {
    const [left, setLeft] = useState(0)
    useEffect(() => {
        if (left <= 0) return
        const t = setTimeout(() => setLeft((n) => n - 1), 1000)
        return () => clearTimeout(t)
    }, [left])
    return [left, setLeft]
}

/**
 * "Enter the 6-digit code we texted to …" box with verify + resend.
 * The parent owns the code, the requests and the resend countdown.
 */
export default function OtpCodeInput({
    phone,
    code,
    onCodeChange,
    onVerify,
    onResend,
    resendIn,
    verifying,
    resending,
    verifyLabel = 'যাচাই করুন',
    debugOtp,
}: {
    phone: string
    code: string
    onCodeChange: (code: string) => void
    onVerify: () => void
    onResend: () => void
    resendIn: number
    verifying: boolean
    resending: boolean
    verifyLabel?: string
    debugOtp?: string | null
}) {
    const ready = code.length === 6 && !verifying
    return (
        <View>
            <Text style={styles.hint}>
                <Text style={styles.phone}>{phone}</Text> নম্বরে একটি ৬ সংখ্যার কোড পাঠানো হয়েছে। কোডটি নিচে লিখুন।
            </Text>
            <TextInput
                style={styles.codeInput}
                value={code}
                onChangeText={(v) => onCodeChange(onlyAsciiDigits(v))}
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                autoComplete="sms-otp"
                maxLength={6}
                placeholder="------"
                placeholderTextColor="#9CA3AF"
                autoFocus
                onSubmitEditing={() => {
                    if (ready) onVerify()
                }}
                accessibilityLabel="SMS কোড"
            />
            <TouchableOpacity
                style={[styles.button, !ready && styles.buttonDisabled]}
                onPress={onVerify}
                disabled={!ready}
            >
                {verifying ? (
                    <ActivityIndicator color="#fff" />
                ) : (
                    <Text style={styles.buttonText}>{verifyLabel}</Text>
                )}
            </TouchableOpacity>
            <View style={styles.resendRow}>
                <Text style={styles.muted}>কোড পাননি? </Text>
                {resendIn > 0 ? (
                    <Text style={styles.muted}>{formatCountdown(resendIn)} পরে আবার চাইতে পারবেন</Text>
                ) : (
                    <TouchableOpacity onPress={onResend} disabled={resending}>
                        <Text style={styles.link}>{resending ? 'পাঠানো হচ্ছে…' : 'আবার কোড পাঠান'}</Text>
                    </TouchableOpacity>
                )}
            </View>
            {debugOtp ? (
                <Text style={styles.debug}>টেস্ট কোড (SMS পাঠানো হয়নি): {debugOtp}</Text>
            ) : null}
        </View>
    )
}

const styles = StyleSheet.create({
    hint: { fontSize: 15, color: '#4B5563', marginBottom: 16, lineHeight: 22 },
    phone: { fontWeight: '700', color: '#111827' },
    codeInput: {
        borderWidth: 1,
        borderColor: '#ddd',
        borderRadius: 8,
        paddingVertical: 14,
        fontSize: 24,
        letterSpacing: 10,
        textAlign: 'center',
        color: '#000',
        backgroundColor: '#fff',
        marginBottom: 12,
    },
    button: {
        backgroundColor: '#000',
        padding: 16,
        borderRadius: 8,
        alignItems: 'center',
    },
    buttonDisabled: { opacity: 0.5 },
    buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
    resendRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        marginTop: 16,
    },
    muted: { color: '#6B7280', fontSize: 14 },
    link: { color: '#c2410c', fontSize: 14, fontWeight: '600' },
    debug: { marginTop: 12, textAlign: 'center', color: '#8A4B00', fontSize: 12 },
})
