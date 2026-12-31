import { showAppAlert } from '@/context/AppAlertContext'
import { ApiError } from '@/lib/api'
import { getCallNative } from '@/lib/callNative'
import {
    acceptCall,
    createCall,
    declineCall,
    endCall,
    fetchCallEligibility,
    fetchCallStatus,
    type CallKind,
    type CallPeer,
    type CallTarget,
} from '@/lib/calls'
import { getPushToken } from '@/lib/pushNotifications'
import type { TrackReference } from '@livekit/react-native'
import type { Room } from 'livekit-client'
import { Linking, PermissionsAndroid, type Permission } from 'react-native'

/**
 * One call at a time. The phone's call system (ringing, audio route) is run by
 * expo-callkit-telecom, sound and video by LiveKit, and who may call whom by the
 * backend. This file keeps the three in step; screens only read `getCallState`.
 */

export type CallState = {
    phase: 'calling' | 'connecting' | 'connected' | 'reconnecting'
    kind: CallKind
    peer: CallPeer
    connectedAt: number | null
    /** Longest this call may last, as the server says. */
    maxSeconds: number
    muted: boolean
    speaker: boolean
    cameraOn: boolean
    frontCamera: boolean
    minimized: boolean
    note: string | null
    localVideo: TrackReference | null
    remoteVideo: TrackReference | null
}

type Session = {
    nativeId: string | null
    callId: string | null
    room: Room | null
    timers: Set<ReturnType<typeof setTimeout>>
    poll: ReturnType<typeof setInterval> | null
    goneTimer: ReturnType<typeof setTimeout> | null
    poorTimer: ReturnType<typeof setTimeout> | null
    /** Set once the call is over, so late callbacks do nothing. */
    over: boolean
}

/** A little longer than the server rings, so it normally decides first. */
const RING_MS = 46_000
/** How long to wait for a dropped person to come back. */
const REJOIN_MS = 20_000
const POOR_NETWORK_MS = 10_000
/** Used if the server doesn't say. */
const DEFAULT_MAX_SECONDS = 120
/** A call ending this close to the limit ran out of time, whoever's phone cut it. */
const LIMIT_MARGIN_MS = 5_000

let state: CallState | null = null
let session: Session | null = null
let endedCount = 0
const listeners = new Set<() => void>()

export function subscribeCall(listener: () => void) {
    listeners.add(listener)
    return () => void listeners.delete(listener)
}
export const getCallState = () => state
/** Goes up each time a call finishes, so chat history can refresh. */
export const getEndedCallCount = () => endedCount

function emit() {
    listeners.forEach((l) => l())
}

function update(patch: Partial<CallState>) {
    if (!state) return
    state = { ...state, ...patch }
    emit()
}

const messageOf = (err: unknown) => (err instanceof ApiError ? err.message : 'কল করা যায়নি। আবার চেষ্টা করুন।')

function newSession(): Session {
    return { nativeId: null, callId: null, room: null, timers: new Set(), poll: null, goneTimer: null, poorTimer: null, over: false }
}

function initialState(kind: CallKind, peer: CallPeer, phase: CallState['phase']): CallState {
    return {
        phase,
        kind,
        peer,
        connectedAt: null,
        maxSeconds: DEFAULT_MAX_SECONDS,
        muted: false,
        speaker: kind === 'video',
        cameraOn: false,
        frontCamera: true,
        minimized: false,
        note: null,
        localVideo: null,
        remoteVideo: null,
    }
}

// ---------------------------------------------------------------- permissions

/** Asked on the first call, never before; the camera only for video. */
async function ensurePermissions(kind: CallKind): Promise<boolean> {
    const wanted: Permission[] = [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO]
    if (kind === 'video') wanted.push(PermissionsAndroid.PERMISSIONS.CAMERA)
    const result = await PermissionsAndroid.requestMultiple(wanted)
    if (wanted.every((p) => result[p] === PermissionsAndroid.RESULTS.GRANTED)) return true
    showAppAlert(
        'অনুমতি দরকার',
        kind === 'video'
            ? 'ভিডিও কল করতে মাইক্রোফোন ও ক্যামেরার অনুমতি দিন।'
            : 'কল করতে মাইক্রোফোনের অনুমতি দিন।',
        [
            { text: 'এখন না', style: 'cancel' },
            { text: 'সেটিংস খুলুন', onPress: () => void Linking.openSettings() },
        ]
    )
    return false
}

// ---------------------------------------------------------------- media

function videoOf(room: Room, which: 'local' | 'remote'): TrackReference | null {
    const native = getCallNative()
    if (!native) return null
    const source = native.client.Track.Source.Camera
    const participant =
        which === 'local' ? room.localParticipant : room.remoteParticipants.values().next().value
    const publication = participant?.getTrackPublication(source)
    if (!participant || !publication?.track || publication.isMuted) return null
    return { participant, publication, source }
}

function refreshVideo(s: Session) {
    if (s.over || !s.room) return
    update({ localVideo: videoOf(s.room, 'local'), remoteVideo: videoOf(s.room, 'remote') })
}

async function setCamera(s: Session, on: boolean) {
    if (!s.room || s.over) return
    try {
        await s.room.localParticipant.setCameraEnabled(on)
        update({ cameraOn: on })
        refreshVideo(s)
    } catch (err) {
        if (__DEV__) console.warn('[calls] camera failed:', err)
        update({ cameraOn: false, note: 'ক্যামেরা চালু করা যায়নি' })
    }
}

/** Microphone (and camera) start only once the other person is there. */
async function startMedia(s: Session, kind: CallKind) {
    if (!s.room || s.over) return
    try {
        await s.room.localParticipant.setMicrophoneEnabled(!state?.muted)
        if (kind === 'video') {
            await setCamera(s, true)
            getCallNative()?.telecom.setAudioSessionPortOverride(true)
        }
    } catch (err) {
        if (__DEV__) console.warn('[calls] microphone failed:', err)
        finish(s, { note: 'মাইক্রোফোন চালু করা যায়নি', server: 'failed', native: 'end' })
    }
}

async function connectRoom(s: Session, url: string, token: string) {
    const native = getCallNative()!
    const { Room, RoomEvent, ConnectionQuality } = native.client
    const room = new Room({ adaptiveStream: true, dynacast: true })
    s.room = room

    const videoEvents = [
        RoomEvent.TrackSubscribed,
        RoomEvent.TrackUnsubscribed,
        RoomEvent.TrackMuted,
        RoomEvent.TrackUnmuted,
        RoomEvent.LocalTrackPublished,
        RoomEvent.LocalTrackUnpublished,
    ] as const
    for (const event of videoEvents) room.on(event, () => refreshVideo(s))

    room.on(RoomEvent.Reconnecting, () => !s.over && update({ phase: 'reconnecting' }))
    room.on(RoomEvent.Reconnected, () => !s.over && state?.connectedAt && update({ phase: 'connected' }))
    room.on(RoomEvent.ParticipantDisconnected, () => void peerLeft(s))
    room.on(RoomEvent.ParticipantConnected, () => {
        if (s.goneTimer) clearTimeout(s.goneTimer)
        s.goneTimer = null
        if (state?.connectedAt) update({ phase: 'connected' })
        else void peerJoined(s)
    })
    room.on(RoomEvent.Disconnected, () => finish(s, { server: 'hangup', native: 'end' }))
    room.on(RoomEvent.ConnectionQualityChanged, (quality, participant) => {
        if (participant !== room.localParticipant) return
        const poor = quality === ConnectionQuality.Poor
        if (!poor && s.poorTimer) {
            clearTimeout(s.poorTimer)
            s.poorTimer = null
        }
        if (poor && !s.poorTimer && state?.cameraOn) {
            s.poorTimer = setTimeout(() => {
                s.poorTimer = null
                void setCamera(s, false)
                update({ note: 'দুর্বল নেটওয়ার্ক — ভিডিও বন্ধ করা হলো' })
            }, POOR_NETWORK_MS)
        }
    })

    await room.connect(url, token)
    // The call may have been cancelled while we were connecting.
    if (s.over) await room.disconnect()
}

/** The other phone left the room: hang up, or give them a moment to rejoin. */
async function peerLeft(s: Session) {
    if (s.over || !s.callId) return
    update({ phase: 'reconnecting' })
    const status = await fetchCallStatus(s.callId).catch(() => null)
    if (status && status !== 'active') return finish(s, { native: 'remote' })
    if (s.over || s.room?.remoteParticipants.size) return
    s.goneTimer = setTimeout(() => finish(s, { server: 'hangup', native: 'end' }), REJOIN_MS)
}

// ---------------------------------------------------------------- ending

type FinishOptions = {
    /** Tell the backend, with this reason. */
    server?: 'hangup' | 'timeout' | 'failed'
    /** 'end' = we ended it; 'remote' = they did; omitted = the phone already knows. */
    native?: 'end' | 'remote'
    note?: string
    /** The person pressed hang up, so there is nothing to explain. */
    byUser?: boolean
}

/** The time-up message, if this call has just used all its time. */
function timeUpNote(): string | null {
    if (!state?.connectedAt) return null
    if (Date.now() - state.connectedAt < state.maxSeconds * 1000 - LIMIT_MARGIN_MS) return null
    const minutes = String(Math.round(state.maxSeconds / 60)).replace(/\d/g, (d) => String.fromCharCode(0x09e6 + Number(d)))
    return `কলের সময় শেষ। প্রতিটি কল সর্বোচ্চ ${minutes} মিনিট।`
}

/** Both phones run this from the moment they connect. */
function startLimitTimer(s: Session) {
    if (s.over || !state) return
    s.timers.add(setTimeout(() => finish(s, { server: 'hangup', native: 'end' }), state.maxSeconds * 1000))
}

function finish(s: Session, options: FinishOptions) {
    if (s.over) return
    s.over = true
    const note = (!options.byUser && session === s && timeUpNote()) || options.note
    s.timers.forEach(clearTimeout)
    if (s.poll) clearInterval(s.poll)
    if (s.goneTimer) clearTimeout(s.goneTimer)
    if (s.poorTimer) clearTimeout(s.poorTimer)

    const telecom = getCallNative()?.telecom
    if (s.nativeId && options.native) {
        const done =
            options.native === 'end'
                ? telecom?.endCall(s.nativeId)
                : telecom?.reportCallEnded(s.nativeId, 'remoteEnded')
        done?.catch(() => {})
    }
    if (s.callId && options.server) endCall(s.callId, options.server).catch(() => {})
    void s.room?.disconnect().catch(() => {})

    if (session === s) {
        session = null
        state = null
        endedCount += 1
        emit()
    }
    if (note) showAppAlert('কল শেষ', note)
}

export function hangUp() {
    if (session) finish(session, { server: 'hangup', native: 'end', byUser: true })
}

// ---------------------------------------------------------------- outgoing

async function peerJoined(s: Session) {
    if (s.over || !state || state.connectedAt || !s.nativeId) return
    s.timers.forEach(clearTimeout)
    if (s.poll) clearInterval(s.poll)
    const { kind } = state
    update({ phase: 'connected', connectedAt: Date.now() })
    startLimitTimer(s)
    await getCallNative()?.telecom.reportOutgoingCallConnected(s.nativeId).catch(() => {})
    await startMedia(s, kind)
}

/** While ringing, the server is how we learn of a decline or a missed call. */
function watchRinging(s: Session) {
    s.poll = setInterval(async () => {
        if (s.over || !s.callId) return
        const status = await fetchCallStatus(s.callId).catch(() => null)
        if (s.over || !status || status === 'ringing') return
        if (status === 'active') {
            if (s.room?.remoteParticipants.size) void peerJoined(s)
            return
        }
        finish(s, {
            native: 'remote',
            note: status === 'declined' ? 'তিনি এখন কল ধরতে পারছেন না।' : 'তিনি কল ধরেননি।',
        })
    }, 2000)
    s.timers.add(
        setTimeout(() => finish(s, { server: 'timeout', native: 'end', note: 'তিনি কল ধরেননি।' }), RING_MS)
    )
}

export async function startCall(target: CallTarget, kind: CallKind) {
    const native = getCallNative()
    if (!native) return
    if (session) return showAppAlert('কল', 'আপনি এখন আরেকটি কলে আছেন।')

    const s = newSession()
    session = s
    try {
        const eligibility = await fetchCallEligibility(target)
        if (!eligibility.callable) {
            session = null
            return showAppAlert('কল করা যাচ্ছে না', eligibility.message ?? 'মেসেজ পাঠান।')
        }
        if (!(await ensurePermissions(kind))) {
            session = null
            return
        }
        if (s.over) return

        const call = await createCall(target, kind)
        if (s.over) return void endCall(call.callId).catch(() => {})
        s.callId = call.callId
        state = { ...initialState(kind, call.peer, 'calling'), maxSeconds: call.maxSeconds ?? DEFAULT_MAX_SECONDS }
        emit()

        s.nativeId = await native.telecom.startOutgoingCall(
            {
                id: call.peer.id,
                displayName: call.peer.name,
                ...(call.peer.avatarUrl ? { avatarUrl: call.peer.avatarUrl } : {}),
            },
            { hasVideo: kind === 'video', supportsHolding: false, supportsDTMF: false }
        )
        if (s.over) return void native.telecom.endCall(s.nativeId).catch(() => {})

        watchRinging(s)
        await connectRoom(s, call.url, call.token)
    } catch (err) {
        if (s.over) return
        if (__DEV__) console.warn('[calls] start failed:', err)
        finish(s, { server: 'failed', native: 'end' })
        session = null
        showAppAlert('কল করা যায়নি', messageOf(err))
    }
}

// ---------------------------------------------------------------- incoming

/** The person tapped Answer on the phone's ringing screen. */
async function answered(nativeId: string, requestId: string) {
    const native = getCallNative()!
    const active = await native.telecom.getActiveCallSession()
    const incoming = active?.incomingCallEvent
    if (!active || active.id !== nativeId || !incoming) {
        return native.telecom.failIncomingCallConnected(nativeId, requestId).catch(() => {})
    }
    if (session) finish(session, { server: 'hangup', native: 'end' })

    const s = newSession()
    s.nativeId = nativeId
    s.callId = incoming.serverCallId
    session = s
    state = initialState(
        incoming.hasVideo ? 'video' : 'audio',
        {
            id: incoming.caller.id,
            name: incoming.caller.displayName ?? 'JBH ব্যবহারকারী',
            avatarUrl: incoming.caller.avatarUrl ?? null,
        },
        'connecting'
    )
    emit()

    // Until the server says this phone got the call, it must not end it: the
    // person may have answered on another phone.
    let accepted = false
    try {
        const pushToken = await getPushToken({ requestPermission: false }).catch(() => null)
        const call = await acceptCall(incoming.serverCallId, pushToken)
        accepted = true
        if (s.over) return
        await connectRoom(s, call.url, call.token)
        if (s.over) return
        await native.telecom.fulfillIncomingCallConnected(requestId)
        update({ phase: 'connected', connectedAt: Date.now(), maxSeconds: call.maxSeconds ?? DEFAULT_MAX_SECONDS })
        startLimitTimer(s)

        if (!(await ensurePermissions(call.kind))) {
            return finish(s, { server: 'hangup', native: 'end' })
        }
        await startMedia(s, call.kind)
        if (!s.room?.remoteParticipants.size) void peerLeft(s)
    } catch (err) {
        if (__DEV__) console.warn('[calls] answer failed:', err)
        native.telecom.failIncomingCallConnected(nativeId, requestId).catch(() => {})
        finish(s, { server: accepted ? 'failed' : undefined, native: 'end', note: messageOf(err) })
    }
}

// ---------------------------------------------------------------- controls

export function toggleMute(muted = !state?.muted) {
    const s = session
    if (!s?.room || !state || state.muted === muted) return
    update({ muted })
    if (s.nativeId) getCallNative()?.telecom.setMuted(s.nativeId, muted).catch(() => {})
    if (state.connectedAt) void s.room.localParticipant.setMicrophoneEnabled(!muted).catch(() => {})
}

export function toggleSpeaker() {
    if (!state) return
    const speaker = !state.speaker
    getCallNative()?.telecom.setAudioSessionPortOverride(speaker)
    update({ speaker })
}

export function toggleCamera() {
    if (!session || !state?.connectedAt) return
    update({ note: null })
    void setCamera(session, !state.cameraOn)
}

export async function switchCamera() {
    const s = session
    const native = getCallNative()
    if (!s?.room || !native || !state) return
    const publication = s.room.localParticipant.getTrackPublication(native.client.Track.Source.Camera)
    const track = publication?.videoTrack as import('livekit-client').LocalVideoTrack | undefined
    if (!track) return
    const frontCamera = !state.frontCamera
    try {
        await track.restartTrack({ facingMode: frontCamera ? 'user' : 'environment' })
        update({ frontCamera })
        refreshVideo(s)
    } catch (err) {
        if (__DEV__) console.warn('[calls] switch camera failed:', err)
    }
}

export const setMinimized = (minimized: boolean) => update({ minimized })

// ---------------------------------------------------------------- wiring

let started = false

/** Subscribe to the phone's call events. Call once, as early as possible. */
export function initCalls() {
    const native = getCallNative()
    if (!native || started) return
    started = true
    const { telecom } = native

    // An answer tapped while the app was closed is queued and arrives here.
    telecom.addCallAnsweredListener(({ id, requestId }) => void answered(id, requestId))

    // Ended on the phone's own screen or notification (decline or hang up).
    telecom.addCallEndedListener(({ id, session: ended }) => {
        if (session?.nativeId === id) return finish(session, { server: 'hangup' })
        const incoming = ended.incomingCallEvent
        if (incoming && !ended.connectedAt) {
            const token = incoming.metadata?.declineToken
            declineCall(incoming.serverCallId, typeof token === 'string' ? token : undefined).catch(() => {})
        }
    })

    // Ended for another reason: the caller gave up, ringing timed out, or the system failed it.
    telecom.addReportedCallEndedListener(({ id, reason }) => {
        if (session?.nativeId !== id) return
        finish(session, {
            server: reason === 'failed' ? 'failed' : reason === 'unanswered' ? 'timeout' : undefined,
        })
    })

    telecom.addSetMutedActionListener(({ id, isMuted }) => {
        if (session?.nativeId === id) toggleMute(isMuted)
    })

    telecom.addAudioRouteChangedListener(({ currentRoute }) => {
        update({ speaker: currentRoute.outputs[0]?.portType === 'builtInSpeaker' })
    })
}
