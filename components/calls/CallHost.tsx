import { showAppAlert } from '@/context/AppAlertContext'
import { useUser } from '@/context/UserContext'
import {
    getCallState,
    hangUp,
    initCalls,
    setMinimized,
    subscribeCall,
    switchCamera,
    toggleCamera,
    toggleMute,
    toggleSpeaker,
    type CallState,
} from '@/lib/callEngine'
import { getCallNative } from '@/lib/callNative'
import { fetchCallConfig, formatDuration } from '@/lib/calls'
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Device from 'expo-device'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Image, Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

const GUIDE_KEY = 'jbh.callBackgroundGuide.v1'
/** These phones stop background apps, so calls may not ring until allowed. */
const STRICT_MAKERS = /xiaomi|redmi|poco|vivo|oppo|realme|oneplus|infinix|tecno|huawei|honor/i

async function showBackgroundGuideOnce() {
    if (!getCallNative() || !STRICT_MAKERS.test(Device.manufacturer ?? '')) return
    if (!(await fetchCallConfig()).enabled) return
    if (await AsyncStorage.getItem(GUIDE_KEY)) return
    await AsyncStorage.setItem(GUIDE_KEY, '1')
    showAppAlert(
        'কল পেতে একটি সেটিং',
        'অ্যাপ বন্ধ থাকলেও যেন কল আসে, সেটিংসে গিয়ে এই অ্যাপের "Autostart" চালু করুন এবং ব্যাটারি সেভার থেকে "No restrictions" বেছে নিন।',
        [
            { text: 'পরে', style: 'cancel' },
            { text: 'সেটিংস খুলুন', onPress: () => void Linking.openSettings() },
        ]
    )
}

function statusText(call: CallState, now: number): string {
    if (call.phase === 'calling') return 'রিং হচ্ছে...'
    if (call.phase === 'connecting') return 'যুক্ত হচ্ছে...'
    if (call.phase === 'reconnecting') return 'পুনরায় যুক্ত হচ্ছে...'
    if (!call.connectedAt) return ''
    const elapsed = Math.min(Math.max(0, (now - call.connectedAt) / 1000), call.maxSeconds)
    return `${formatDuration(elapsed)} / ${formatDuration(call.maxSeconds)}`
}

const Control = ({ icon, label, active, onPress }: { icon: string; label: string; active?: boolean; onPress: () => void }) => (
    <Pressable style={styles.control} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
        <View style={[styles.controlCircle, active && styles.controlCircleActive]}>
            <Text style={styles.controlIcon}>{icon}</Text>
        </View>
        <Text style={styles.controlLabel}>{label}</Text>
    </Pressable>
)

function CallScreen({ call }: { call: CallState }) {
    const insets = useSafeAreaInsets()
    const [now, setNow] = useState(() => Date.now())
    useEffect(() => {
        const id = setInterval(() => setNow(Date.now()), 1000)
        return () => clearInterval(id)
    }, [])

    const status = statusText(call, now)
    const secondsLeft = call.connectedAt ? Math.ceil(call.maxSeconds - (now - call.connectedAt) / 1000) : null
    const warning = secondsLeft !== null && secondsLeft <= 20 ? `আর ${Math.max(secondsLeft, 0)} সেকেন্ড বাকি` : null

    if (call.minimized) {
        return (
            <Pressable style={[styles.bar, { paddingTop: insets.top + 8 }]} onPress={() => setMinimized(false)}>
                <Text numberOfLines={1} style={styles.barText}>
                    📞 {call.peer.name} · {status} — ফিরে যেতে চাপুন
                </Text>
            </Pressable>
        )
    }

    const VideoTrack = getCallNative()?.livekit.VideoTrack
    const showRemote = Boolean(VideoTrack && call.remoteVideo)

    return (
        <Modal visible animationType="slide" statusBarTranslucent onRequestClose={() => setMinimized(true)}>
            <View style={styles.screen}>
                {VideoTrack && call.remoteVideo ? (
                    <VideoTrack trackRef={call.remoteVideo} style={StyleSheet.absoluteFill} objectFit="cover" />
                ) : null}
                {VideoTrack && call.localVideo ? (
                    <View style={[styles.preview, { top: insets.top + 60 }]}>
                        <VideoTrack
                            trackRef={call.localVideo}
                            style={styles.previewVideo}
                            objectFit="cover"
                            mirror={call.frontCamera}
                            zOrder={1}
                        />
                    </View>
                ) : null}

                <Pressable style={[styles.minimize, { top: insets.top + 12 }]} onPress={() => setMinimized(true)}>
                    <Text style={styles.minimizeText}>ছোট করুন</Text>
                </Pressable>

                <View style={[styles.who, { paddingTop: insets.top + 90 }]}>
                    {!showRemote ? (
                        <Image
                            source={
                                call.peer.avatarUrl
                                    ? { uri: call.peer.avatarUrl }
                                    : require('@/assets/images/icons/default-avatar.png')
                            }
                            style={styles.avatar}
                        />
                    ) : null}
                    <Text numberOfLines={2} style={styles.name}>{call.peer.name}</Text>
                    <Text style={styles.status}>{status}</Text>
                    {call.note ? <Text style={styles.note}>{call.note}</Text> : null}
                    {warning ? <Text style={styles.note}>{warning}</Text> : null}
                </View>

                <View style={[styles.controls, { paddingBottom: insets.bottom + 30 }]}>
                    <View style={styles.controlRow}>
                        <Control icon={call.muted ? '🔇' : '🎙️'} label="মিউট" active={call.muted} onPress={() => toggleMute()} />
                        <Control icon="🔊" label="স্পিকার" active={call.speaker} onPress={toggleSpeaker} />
                        {call.kind === 'video' ? (
                            <>
                                <Control icon="📷" label="ক্যামেরা" active={call.cameraOn} onPress={toggleCamera} />
                                <Control icon="🔄" label="ঘুরান" onPress={() => void switchCamera()} />
                            </>
                        ) : null}
                    </View>
                    <Pressable style={styles.hangUp} onPress={hangUp} accessibilityRole="button" accessibilityLabel="কল কাটুন">
                        <Text style={styles.hangUpText}>কল কাটুন</Text>
                    </Pressable>
                </View>
            </View>
        </Modal>
    )
}

/** Mounted once at the root: listens for calls and draws the call screen over the app. */
export default function CallHost() {
    const { user } = useUser()
    const call = useSyncExternalStore(subscribeCall, getCallState)

    useEffect(() => {
        initCalls()
    }, [])

    useEffect(() => {
        if (user) void showBackgroundGuideOnce()
    }, [user])

    return call ? <CallScreen call={call} /> : null
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: '#111827', justifyContent: 'space-between' },
    who: { alignItems: 'center', paddingHorizontal: 24 },
    avatar: { width: 110, height: 110, borderRadius: 55, marginBottom: 18, backgroundColor: '#374151' },
    name: { color: '#ffffff', fontSize: 22, fontWeight: '700', textAlign: 'center' },
    status: { color: '#e5e7eb', fontSize: 15, marginTop: 8 },
    note: { color: '#fbbf24', fontSize: 13, marginTop: 8, textAlign: 'center' },
    preview: {
        position: 'absolute',
        right: 16,
        width: 100,
        height: 140,
        borderRadius: 10,
        overflow: 'hidden',
        backgroundColor: '#000000',
    },
    previewVideo: { width: '100%', height: '100%' },
    minimize: { position: 'absolute', left: 16, zIndex: 2, padding: 8 },
    minimizeText: { color: '#ffffff', fontSize: 13 },
    controls: { alignItems: 'center', paddingHorizontal: 12 },
    controlRow: { flexDirection: 'row', justifyContent: 'center', gap: 18, marginBottom: 28 },
    control: { alignItems: 'center', width: 66 },
    controlCircle: {
        width: 58,
        height: 58,
        borderRadius: 29,
        backgroundColor: 'rgba(255,255,255,0.18)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    controlCircleActive: { backgroundColor: '#f5832b' },
    controlIcon: { fontSize: 22 },
    controlLabel: { color: '#ffffff', fontSize: 12, marginTop: 6 },
    hangUp: { backgroundColor: '#dc2626', paddingVertical: 15, paddingHorizontal: 48, borderRadius: 30 },
    hangUpText: { color: '#ffffff', fontSize: 16, fontWeight: '700' },
    bar: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 2000,
        elevation: 20,
        backgroundColor: '#15803d',
        paddingBottom: 8,
        paddingHorizontal: 16,
    },
    barText: { color: '#ffffff', fontWeight: '600', textAlign: 'center' },
})
