import { SUPPORT_PHONE } from '@/lib/support'
import { useRouter } from 'expo-router'
import React from 'react'
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native'

/** "Contact us" card on order and sale screens. */
const SupportHelp = () => {
    const router = useRouter()
    return (
        <View style={s.card}>
            <Text style={s.text}>এই অর্ডার নিয়ে কোনো সমস্যা হলে আমাদের সাথে যোগাযোগ করুন।</Text>
            <View style={s.row}>
                <Pressable onPress={() => Linking.openURL(`tel:${SUPPORT_PHONE}`)} style={s.btn}>
                    <Text style={s.btnText}>📞 সাপোর্টে কল করুন</Text>
                </Pressable>
                <Pressable onPress={() => router.push('/support')} style={s.btn}>
                    <Text style={s.btnText}>সাপোর্টে লিখুন</Text>
                </Pressable>
            </View>
        </View>
    )
}

const s = StyleSheet.create({
    card: { backgroundColor: '#fff', padding: 15, borderRadius: 14, marginBottom: 12 },
    text: { fontSize: 13, lineHeight: 20, color: '#444' },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
    btn: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 10, backgroundColor: '#f0f6ff' },
    btnText: { color: '#2563eb', fontSize: 13, fontWeight: '600' },
})

export default SupportHelp
