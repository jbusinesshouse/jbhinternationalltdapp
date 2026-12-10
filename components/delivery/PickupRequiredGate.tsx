import PickupAddress from '@/app/pickupAddress'
import { useUser } from '@/context/UserContext'
import { fetchPickupStore } from '@/lib/courier'
import React, { useCallback, useEffect, useState } from 'react'
import { AppState, BackHandler, Linking, Pressable, StyleSheet, Text, View } from 'react-native'

const SUPPORT_EMAIL = 'marketplace@jbhinternationallimited.com'

/**
 * Blocks the app until a seller has submitted a usable Pathao pickup address.
 * A failed check (offline, server error) never blocks.
 */
export default function PickupRequiredGate() {
    const { profile, signOut } = useUser()
    const [required, setRequired] = useState(false)
    const isSeller = profile?.store_type === 'wholesale' || profile?.store_type === 'retail'

    const check = useCallback(async () => {
        try {
            const { enabled, store } = await fetchPickupStore()
            setRequired(
                enabled && (!store || ['rejected', 'disabled', 'failed'].includes(store.status))
            )
        } catch {
            // Keep the current state; the server still blocks uploads and orders.
        }
    }, [])

    useEffect(() => {
        if (!isSeller) {
            setRequired(false)
            return
        }
        void check()
        const sub = AppState.addEventListener('change', (state) => {
            if (state === 'active') void check()
        })
        return () => sub.remove()
    }, [isSeller, profile?.id, check])

    const visible = isSeller && required

    // The Android back button must not slip past the screen.
    useEffect(() => {
        if (!visible) return
        const sub = BackHandler.addEventListener('hardwareBackPress', () => true)
        return () => sub.remove()
    }, [visible])

    if (!visible) return null

    return (
        <View style={s.overlay}>
            <PickupAddress
                gate
                onSubmitted={() => setRequired(false)}
                footer={
                    <View style={s.footer}>
                        <Text style={s.note}>
                            অর্ডার পেতে পিকআপ ঠিকানা দেওয়া বাধ্যতামূলক।
                        </Text>
                        <Pressable onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`).catch(() => {})}>
                            <Text style={s.link}>সমস্যা হলে: {SUPPORT_EMAIL}</Text>
                        </Pressable>
                        <Pressable onPress={() => void signOut()}>
                            <Text style={s.link}>লগ আউট</Text>
                        </Pressable>
                    </View>
                }
            />
        </View>
    )
}

const s = StyleSheet.create({
    overlay: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 9998,
        elevation: 9998,
        backgroundColor: '#f6f7fb',
    },
    footer: { alignItems: 'center', gap: 14, paddingVertical: 20 },
    note: { fontSize: 13, color: '#555', textAlign: 'center' },
    link: { fontSize: 14, color: '#f5832b', fontWeight: '600' },
})
