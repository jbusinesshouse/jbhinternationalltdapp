import { isRunningInExpoGo } from 'expo'
import { Platform } from 'react-native'

/**
 * The native calling libraries, loaded only where they exist: Android 8+ in a
 * real build. Expo Go, iOS and web get null and never see call buttons.
 */
type CallNative = {
    telecom: typeof import('expo-callkit-telecom')
    client: typeof import('livekit-client')
    livekit: typeof import('@livekit/react-native')
}

let cached: CallNative | null | undefined

export function getCallNative(): CallNative | null {
    if (cached !== undefined) return cached
    cached = null
    if (Platform.OS !== 'android' || Number(Platform.Version) < 26 || isRunningInExpoGo()) return cached
    try {
        /* eslint-disable @typescript-eslint/no-require-imports */
        const livekit = require('@livekit/react-native') as CallNative['livekit']
        livekit.registerGlobals() // must run before livekit-client is used
        cached = {
            livekit,
            client: require('livekit-client') as CallNative['client'],
            telecom: require('expo-callkit-telecom') as CallNative['telecom'],
        }
        /* eslint-enable @typescript-eslint/no-require-imports */
    } catch (err) {
        if (__DEV__) console.warn('[calls] native modules unavailable:', err)
    }
    return cached
}
