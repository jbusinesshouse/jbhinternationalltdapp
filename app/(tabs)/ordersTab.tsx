import { useFocusedProfile } from '@/hooks/useProfile'
import { isSellerAccount } from '@/lib/accountType'
import { goToSignIn } from '@/lib/guestAuth'
import { es, PRIMARY } from '@/styles/earnings'
import { useLocalSearchParams } from 'expo-router'
import React, { useState } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { Orders } from '../orders'
import { Sales } from '../sales'

/**
 * One Orders tab. Buyers see their purchases; sellers get Sales (orders that need
 * their action, shown first) and their own purchases. The file isn't called
 * `orders` because app/orders/index.tsx already owns the /orders path.
 */
export default function OrdersTab() {
    const { profile, loading } = useFocusedProfile()
    const params = useLocalSearchParams<{ tab?: string }>()
    const [tab, setTab] = useState<'sales' | 'purchases'>(params.tab === 'purchases' ? 'purchases' : 'sales')

    if (loading) {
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
                <Text style={[es.muted, { marginBottom: 12 }]}>অর্ডার দেখতে লগ ইন করুন।</Text>
                <Pressable style={es.btn} onPress={() => goToSignIn('/(tabs)/ordersTab')}>
                    <Text style={es.btnText}>Sign In</Text>
                </Pressable>
            </View>
        )
    }

    const seller = isSellerAccount(profile.store_type)
    return (
        <View style={es.screen}>
            <View style={[es.header, { flexDirection: 'column', alignItems: 'stretch', gap: 10 }]}>
                <Text style={es.headerTitle}>অর্ডার</Text>
                {seller && (
                    <View style={es.row}>
                        {(
                            [
                                ['sales', 'বিক্রি'],
                                ['purchases', 'আমার কেনা'],
                            ] as const
                        ).map(([key, label]) => {
                            const active = tab === key
                            return (
                                <Pressable
                                    key={key}
                                    onPress={() => setTab(key)}
                                    style={[es.chip, active && es.chipActive]}
                                    accessibilityRole="tab"
                                    accessibilityState={{ selected: active }}
                                >
                                    <Text style={[es.chipText, active && es.chipTextActive]}>{label}</Text>
                                </Pressable>
                            )
                        })}
                    </View>
                )}
            </View>
            {seller && tab === 'sales' ? <Sales embedded /> : <Orders embedded />}
        </View>
    )
}
