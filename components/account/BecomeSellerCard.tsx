import { becomeSellerSupportParams } from '@/lib/accountType'
import { router } from 'expo-router'
import React from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

/**
 * General users can't list products. This opens a prefilled support request;
 * an admin switches the account type from the admin panel.
 */
const BecomeSellerCard = ({ compact = false }: { compact?: boolean }) => {
    const open = (target: 'retail' | 'wholesale') =>
        router.push({ pathname: '/support', params: becomeSellerSupportParams(target) })

    return (
        <View style={[s.card, compact && s.compact]}>
            <Text style={s.title}>বিক্রেতা হতে চান?</Text>
            <Text style={s.body}>
                নিজের পণ্য বিক্রি করতে চাইলে বিক্রেতা অ্যাকাউন্টের জন্য আবেদন করুন। অ্যাডমিন যাচাই করে আপনার অ্যাকাউন্ট আপডেট করবেন।
            </Text>
            <View style={s.row}>
                <Pressable style={s.btn} onPress={() => open('retail')}>
                    <Text style={s.btnText}>খুচরা বিক্রেতা</Text>
                </Pressable>
                <Pressable style={[s.btn, s.btnAlt]} onPress={() => open('wholesale')}>
                    <Text style={[s.btnText, s.btnAltText]}>পাইকারি বিক্রেতা</Text>
                </Pressable>
            </View>
        </View>
    )
}

export default BecomeSellerCard

const s = StyleSheet.create({
    card: {
        backgroundColor: '#fff7ed',
        borderRadius: 14,
        padding: 15,
        borderWidth: 1,
        borderColor: '#fed7aa',
        marginVertical: 10,
    },
    compact: { marginVertical: 6 },
    title: { fontSize: 15, fontWeight: '700', color: '#9a3412' },
    body: { fontSize: 13, color: '#7c2d12', marginTop: 4, lineHeight: 19 },
    row: { flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' },
    btn: { backgroundColor: '#f5832b', paddingVertical: 9, paddingHorizontal: 14, borderRadius: 10 },
    btnText: { color: '#fff', fontSize: 13, fontWeight: '600' },
    btnAlt: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#f5832b' },
    btnAltText: { color: '#c2410c' },
})
