import { ACCOUNT_TYPE_OPTIONS, AccountType } from '@/lib/accountType'
import React from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

/** Three tappable cards: general / retail / wholesale. */
const AccountTypePicker = ({
    value,
    onChange,
}: {
    value: AccountType
    onChange: (v: AccountType) => void
}) => (
    <View style={s.wrap}>
        <Text style={s.label}>অ্যাকাউন্টের ধরন</Text>
        {ACCOUNT_TYPE_OPTIONS.map((opt) => {
            const active = value === opt.value
            return (
                <Pressable
                    key={opt.value}
                    onPress={() => onChange(opt.value)}
                    style={[s.card, active && s.cardActive]}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                >
                    <View style={[s.radio, active && s.radioActive]}>
                        {active ? <View style={s.radioDot} /> : null}
                    </View>
                    <View style={{ flex: 1 }}>
                        <Text style={[s.title, active && s.titleActive]}>{opt.title}</Text>
                        <Text style={s.desc}>{opt.desc}</Text>
                    </View>
                </Pressable>
            )
        })}
    </View>
)

export default AccountTypePicker

const s = StyleSheet.create({
    wrap: { marginBottom: 12 },
    label: { fontSize: 14, fontWeight: '600', color: '#111827', marginBottom: 8 },
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        borderWidth: 1.5,
        borderColor: '#e5e7eb',
        borderRadius: 12,
        padding: 12,
        marginBottom: 8,
        backgroundColor: '#fff',
    },
    cardActive: { borderColor: '#f5832b', backgroundColor: '#fff7ed' },
    radio: {
        width: 20,
        height: 20,
        borderRadius: 10,
        borderWidth: 2,
        borderColor: '#d1d5db',
        alignItems: 'center',
        justifyContent: 'center',
    },
    radioActive: { borderColor: '#f5832b' },
    radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#f5832b' },
    title: { fontSize: 15, fontWeight: '600', color: '#111827' },
    titleActive: { color: '#c2410c' },
    desc: { fontSize: 12, color: '#6b7280', marginTop: 2 },
})
