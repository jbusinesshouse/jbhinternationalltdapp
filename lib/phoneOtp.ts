/**
 * SMS codes for account creation and phone-number changes (same API as the website).
 */
import { apiRequest } from './api'

const BN_DIGITS = '০১২৩৪৫৬৭৮৯'

/** Bangla digits → ASCII, then drop everything that isn't a digit. */
export function onlyAsciiDigits(value: string, max = 6): string {
    return value
        .replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)))
        .replace(/\D/g, '')
        .slice(0, max)
}

/** Normalise a Bangladesh mobile number to 01XXXXXXXXX, or null when invalid. */
export function normalizeBdPhone(raw: string): string | null {
    let digits = onlyAsciiDigits(String(raw ?? ''), 20)
    if (digits.startsWith('880')) digits = digits.slice(3)
    if (digits.startsWith('0')) digits = digits.slice(1)
    if (!/^1[3-9]\d{8}$/.test(digits)) return null
    return `0${digits}`
}

/** 125 → "২:০৫" */
export function formatCountdown(seconds: number): string {
    const m = Math.floor(seconds / 60)
    const s = String(seconds % 60).padStart(2, '0')
    const bn = (v: string) => v.replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)])
    return `${bn(String(m))}:${bn(s)}`
}

export type OtpSent = {
    phone: string
    expiresInSeconds: number
    resendAfterSeconds: number
    debugOtp?: string
}

/** Bangla message for any signup / phone-change / code error. */
export function otpErrorMessage(err: unknown, fallback: string): string {
    const code = (err as { code?: string } | null)?.code
    switch (code) {
        case 'EMAIL_IN_USE':
            return 'এই ইমেইল দিয়ে আগেই অ্যাকাউন্ট খোলা আছে। সাইন ইন করুন।'
        case 'PHONE_IN_USE':
            return 'এই নম্বর দিয়ে আগেই একটি অ্যাকাউন্ট খোলা আছে। অন্য নম্বর দিন বা সাইন ইন করুন।'
        case 'SMS_UNAVAILABLE':
        case 'SMS_FAILED':
            return 'এই মুহূর্তে SMS পাঠানো যাচ্ছে না। কিছুক্ষণ পরে আবার চেষ্টা করুন।'
        case 'OTP_MISMATCH':
            return 'কোডটি সঠিক নয়। আবার দেখে দিন।'
        case 'OTP_EXPIRED':
            return 'কোডের মেয়াদ শেষ। নতুন কোড চান।'
        case 'OTP_LOCKED':
            return 'অনেকবার ভুল কোড দেওয়া হয়েছে। নতুন কোড চান।'
        case 'OTP_NOT_FOUND':
        case 'OTP_USED':
            return 'এই কোডটি আর কাজ করবে না। নতুন কোড চান।'
        case 'INVALID_PHONE':
            return 'সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)।'
        case 'SAME_PHONE':
            return 'এটি আপনার বর্তমান নম্বর।'
    }
    const message = err instanceof Error ? err.message : ''
    if (/network request failed|failed to fetch/i.test(message)) {
        return 'ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।'
    }
    // Waiting periods, rate limits, weak password: the API text is already Bangla.
    return message || fallback
}

// --- Signup ---

export function requestSignupOtp(email: string, phone: string) {
    return apiRequest<OtpSent>('/auth/signup/otp', {
        method: 'POST',
        auth: false,
        body: { email, phone },
    })
}

export type SignupBody = {
    email: string
    password: string
    otp: string
    full_name: string
    phone: string
    store_name: string | null
    store_type: string
    address: string | null
    district: string | null
    upazila: string | null
    referral_creator_id: string | null
}

/** Creates the account once the code checks out. Sign in with email + password afterwards. */
export function completeSignup(body: SignupBody) {
    return apiRequest<{ ok: boolean; userId: string }>('/auth/signup', {
        method: 'POST',
        auth: false,
        body,
    })
}

// --- Phone change (signed in) ---

export type PhoneStatus = {
    phone: string | null
    verified: boolean
    /** ISO time from which the number may be changed again; null = now. */
    canChangeAt: string | null
    smsAvailable: boolean
}

export function fetchPhoneStatus() {
    return apiRequest<PhoneStatus>('/profiles/me/phone')
}

export function requestPhoneChangeOtp(phone: string) {
    return apiRequest<OtpSent>('/profiles/me/phone/otp', {
        method: 'POST',
        body: { phone },
    })
}

export function confirmPhoneChange(phone: string, otp: string) {
    return apiRequest<{ profile: unknown }>('/profiles/me/phone', {
        method: 'POST',
        body: { phone, otp },
    })
}

// --- Forgot password ---

export function requestPasswordResetOtp(phone: string) {
  return apiRequest<OtpSent>('/auth/password/otp', { method: 'POST', auth: false, body: { phone } })
}

export function verifyPasswordResetOtp(phone: string, otp: string) {
  return apiRequest<{ ok: boolean }>('/auth/password/verify', { method: 'POST', auth: false, body: { phone, otp } })
}

/** Sets the new password and returns the email to sign in with. */
export function resetPasswordWithOtp(phone: string, otp: string, password: string) {
  return apiRequest<{ email: string }>('/auth/password/reset', {
    method: 'POST',
    auth: false,
    body: { phone, otp, password },
  })
}
