import { apiRequest } from '@/lib/api'

/** Backend API for in-app calls. The server decides who may call whom. */

export type CallKind = 'audio' | 'video'
export type CallStatus = 'ringing' | 'active' | 'ended' | 'declined' | 'missed' | 'cancelled' | 'failed'
export type CallTarget = { roomId: string } | { orderId: string }
export type CallPeer = { id: string; name: string; avatarUrl: string | null }

export type CallRecord = {
    id: string
    room_id: string | null
    order_id: string | null
    caller_id: string
    callee_id: string
    kind: CallKind
    status: CallStatus
    created_at: string
    duration_seconds: number | null
}

export type CallConfig = { enabled: boolean; video: boolean }

const CONFIG_TTL_MS = 5 * 60_000
let configCache: { at: number; value: CallConfig } | null = null

/** Whether calling is switched on. Off when the server can't be asked. */
export async function fetchCallConfig(): Promise<CallConfig> {
    if (configCache && Date.now() - configCache.at < CONFIG_TTL_MS) return configCache.value
    try {
        const value = await apiRequest<CallConfig>('/calls/config', { auth: false })
        configCache = { at: Date.now(), value }
        return value
    } catch {
        return { enabled: false, video: false }
    }
}

export function fetchCallEligibility(target: CallTarget) {
    const query = 'roomId' in target ? `roomId=${target.roomId}` : `orderId=${target.orderId}`
    return apiRequest<{ callable: boolean; message: string | null; video: boolean }>(
        `/calls/eligibility?${query}`
    )
}

export function createCall(target: CallTarget, kind: CallKind) {
    return apiRequest<{ callId: string; url: string; token: string; peer: CallPeer; maxSeconds?: number }>('/calls', {
        method: 'POST',
        body: { ...target, kind },
    })
}

export function acceptCall(callId: string, pushToken: string | null) {
    return apiRequest<{ callId: string; kind: CallKind; url: string; token: string; peer: CallPeer; maxSeconds?: number }>(
        `/calls/${callId}/accept`,
        { method: 'POST', body: pushToken ? { pushToken } : {} }
    )
}

export function declineCall(callId: string, declineToken?: string) {
    return apiRequest(`/calls/${callId}/decline`, {
        method: 'POST',
        auth: 'optional',
        body: declineToken ? { declineToken } : {},
    })
}

export function endCall(callId: string, reason: 'hangup' | 'timeout' | 'failed' = 'hangup') {
    return apiRequest(`/calls/${callId}/end`, { method: 'POST', body: { reason } })
}

export async function fetchCallStatus(callId: string): Promise<CallStatus> {
    const res = await apiRequest<{ call: CallRecord }>(`/calls/${callId}`)
    return res.call.status
}

export async function fetchCallHistory(roomId: string): Promise<CallRecord[]> {
    const res = await apiRequest<{ calls: CallRecord[] }>(`/calls/history?roomId=${roomId}`)
    return res.calls ?? []
}

export function formatDuration(seconds: number): string {
    const m = Math.floor(seconds / 60)
    const s = String(Math.floor(seconds % 60)).padStart(2, '0')
    return `${m}:${s}`
}

/** The line shown for a call inside a chat. */
export function describeCall(call: CallRecord, userId: string | undefined): { text: string; missed: boolean } {
    const what = call.kind === 'video' ? 'ভিডিও কল' : 'অডিও কল'
    const mine = call.caller_id === userId
    if (call.status === 'ended') {
        return { text: `${what} · ${formatDuration(call.duration_seconds ?? 0)}`, missed: false }
    }
    if (call.status === 'ringing' || call.status === 'active') return { text: `${what} চলছে`, missed: false }
    if (mine) return { text: `${what} · ধরেননি`, missed: false }
    return { text: `মিসড ${what}`, missed: true }
}
