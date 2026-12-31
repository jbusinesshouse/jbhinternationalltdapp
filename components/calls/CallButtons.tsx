import { useUser } from '@/context/UserContext'
import { startCall } from '@/lib/callEngine'
import { getCallNative } from '@/lib/callNative'
import { fetchCallConfig, type CallConfig, type CallKind, type CallTarget } from '@/lib/calls'
import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

/**
 * Audio and video call buttons. `compact` for the chat header, otherwise a
 * labelled row for order screens. Nothing is shown when signed out, when
 * calling is off, or where the phone can't make calls.
 */
export default function CallButtons({
    target,
    compact,
    label,
}: {
    target: CallTarget
    compact?: boolean
    /** Row heading, e.g. "বিক্রেতাকে কল করুন". */
    label?: string
}) {
    const { user } = useUser()
    const [config, setConfig] = useState<CallConfig | null>(null)
    const [busy, setBusy] = useState(false)

    useEffect(() => {
        let cancelled = false
        if (getCallNative()) {
            void fetchCallConfig().then((value) => !cancelled && setConfig(value))
        }
        return () => {
            cancelled = true
        }
    }, [])

    if (!user || !config?.enabled) return null

    const call = async (kind: CallKind) => {
        if (busy) return
        setBusy(true)
        await startCall(target, kind)
        setBusy(false)
    }

    const button = (kind: CallKind, icon: string, text: string) => (
        <Pressable
            onPress={() => void call(kind)}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={text}
            style={[compact ? styles.compactButton : styles.button, busy && styles.busy]}
        >
            <Text style={compact ? styles.compactIcon : styles.buttonText}>
                {compact ? icon : `${icon} ${text}`}
            </Text>
        </Pressable>
    )

    return (
        <View style={compact ? styles.compactRow : styles.wrapper}>
            {!compact && label ? <Text style={styles.label}>{label}</Text> : null}
            <View style={compact ? styles.compactRow : styles.row}>
                {button('audio', '📞', 'অডিও কল')}
                {config.video ? button('video', '🎥', 'ভিডিও কল') : null}
            </View>
        </View>
    )
}

const styles = StyleSheet.create({
    wrapper: { marginVertical: 10 },
    label: { fontSize: 14, fontWeight: '600', color: '#111827', marginBottom: 8 },
    row: { flexDirection: 'row', gap: 10 },
    button: {
        flex: 1,
        alignItems: 'center',
        paddingVertical: 12,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#f5832b',
        backgroundColor: '#ffffff',
    },
    buttonText: { color: '#c2620f', fontWeight: '700' },
    compactRow: { flexDirection: 'row', gap: 6 },
    compactButton: {
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#f3f4f6',
    },
    compactIcon: { fontSize: 18 },
    busy: { opacity: 0.5 },
})
