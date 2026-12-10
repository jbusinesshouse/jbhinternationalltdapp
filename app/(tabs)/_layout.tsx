import { IconSymbol, IconSymbolSecond } from '@/components/ui/icon-symbol'
import { useProfile } from '@/hooks/useProfile'
import { isSellerAccount } from '@/lib/accountType'
import { Tabs } from 'expo-router'
import React from 'react'

const TabLayout = () => {
    // Earnings is a seller-only tab; everyone else never sees it.
    const { profile } = useProfile()
    const isSeller = isSellerAccount(profile?.store_type)
    return (
        <Tabs
            screenOptions={{
                headerShown: false,
            }}
        >
            <Tabs.Screen
                name="index"
                options={{
                    title: 'Home',
                    tabBarIcon: ({ color }) => <IconSymbol size={28} name="house.fill" color={color} />,
                }}
            />
            {/* Category browse moved to Home — hide tab for now */}
            <Tabs.Screen
                name="categories"
                options={{
                    href: null,
                    title: 'Categories',
                    tabBarIcon: ({ color }) => <IconSymbol size={28} name="paperplane.fill" color={color} />,
                }}
            />
            <Tabs.Screen
                name="messages"
                options={{
                    title: 'Messages',
                    tabBarIcon: ({ color }) => <IconSymbol size={28} name="message" color={color} />,
                }}
            />
            <Tabs.Screen
                name="ordersTab"
                options={{
                    title: 'Orders',
                    tabBarIcon: ({ color }) => <IconSymbol size={28} name="list.bullet.rectangle" color={color} />,
                }}
            />
            <Tabs.Screen
                name="earnings"
                options={{
                    href: isSeller ? undefined : null,
                    title: 'Earnings',
                    tabBarIcon: ({ color }) => <IconSymbol size={28} name="wallet.pass" color={color} />,
                }}
            />
            <Tabs.Screen
                name="profile"
                options={{
                    title: 'Profile',
                    tabBarIcon: ({ color }) => <IconSymbolSecond size={28} name="user" color={color} />,
                }}
            />
        </Tabs>
    )
}

export default TabLayout
