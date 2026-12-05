import { styles } from '@/styles/confirmModal'
import React, { useState } from 'react'
import {
    ActivityIndicator,
    Modal,
    Pressable,
    Text,
    TextInput,
    View,
} from 'react-native'

const OTHER = 'অন্য কারণ'

const REASONS: Record<'buyer' | 'seller', string[]> = {
    buyer: ['ভুল করে অর্ডার করেছি', 'আর প্রয়োজন নেই', 'ডেলিভারি দেরি হচ্ছে', OTHER],
    seller: ['স্টক নেই', 'ক্রেতার সাথে যোগাযোগ করা যাচ্ছে না', 'ক্রেতা পার্সেল নেননি', OTHER],
}

type Props = {
    visible: boolean
    role: 'buyer' | 'seller'
    submitting?: boolean
    onConfirm: (reason?: string) => void
    onClose: () => void
}

/** Cancel an order directly, with an optional reason (shown to the other party). */
const CancelOrderModal = ({ visible, role, submitting = false, onConfirm, onClose }: Props) => {
    const [selected, setSelected] = useState<string | null>(null)
    const [note, setNote] = useState('')

    const reset = () => {
        setSelected(null)
        setNote('')
    }

    const buildReason = () => {
        const extra = note.trim()
        if (selected && selected !== OTHER) {
            return extra ? `${selected} — ${extra}` : selected
        }
        return extra || undefined
    }

    const dismiss = () => {
        if (submitting) return
        reset()
        onClose()
    }

    const submit = () => {
        const reason = buildReason()
        reset()
        onConfirm(reason)
    }

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={dismiss}>
            <View style={styles.overlay}>
                <View style={styles.card}>
                    <Text style={styles.title}>অর্ডার বাতিল করবেন?</Text>
                    <Text style={[styles.description, { marginBottom: 12 }]}>
                        {role === 'buyer'
                            ? 'অর্ডারটি সাথে সাথে বাতিল হবে এবং সেলারকে জানানো হবে।'
                            : 'অর্ডারটি সাথে সাথে বাতিল হবে এবং ক্রেতাকে জানানো হবে।'}
                    </Text>

                    <Text style={label}>কারণ (ঐচ্ছিক)</Text>
                    <View style={chipWrap}>
                        {REASONS[role].map((r) => {
                            const active = selected === r
                            return (
                                <Pressable
                                    key={r}
                                    onPress={() => setSelected(active ? null : r)}
                                    style={[chip, active && chipActive]}
                                    disabled={submitting}
                                >
                                    <Text style={[chipText, active && chipTextActive]}>{r}</Text>
                                </Pressable>
                            )
                        })}
                    </View>

                    <TextInput
                        value={note}
                        onChangeText={setNote}
                        placeholder="বিস্তারিত লিখুন (ঐচ্ছিক)"
                        maxLength={200}
                        multiline
                        editable={!submitting}
                        style={input}
                    />

                    <View style={styles.actions}>
                        <Pressable onPress={dismiss} style={styles.cancelBtn} disabled={submitting}>
                            <Text style={styles.cancelText}>ফিরে যান</Text>
                        </Pressable>
                        <Pressable
                            onPress={submit}
                            style={[styles.confirmBtn, styles.dangerBtn, submitting && { opacity: 0.7 }]}
                            disabled={submitting}
                        >
                            {submitting ? (
                                <ActivityIndicator color="#fff" size="small" />
                            ) : (
                                <Text style={[styles.confirmText, styles.dangerText]}>বাতিল করুন</Text>
                            )}
                        </Pressable>
                    </View>
                </View>
            </View>
        </Modal>
    )
}

export default CancelOrderModal

const label = { fontSize: 13, fontWeight: '600', color: '#333', marginBottom: 8 } as const
const chipWrap = { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 } as const
const chip = {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 16,
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: '#fff',
} as const
const chipActive = { borderColor: '#ff4d4f', backgroundColor: '#fff1f0' } as const
const chipText = { fontSize: 13, color: '#444' } as const
const chipTextActive = { color: '#cf1322', fontWeight: '600' } as const
const input = {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 10,
    minHeight: 60,
    textAlignVertical: 'top',
    fontSize: 14,
    marginBottom: 16,
} as const
