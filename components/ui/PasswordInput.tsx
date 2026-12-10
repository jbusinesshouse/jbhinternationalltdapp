import Feather from '@expo/vector-icons/Feather'
import React, { useState } from 'react'
import { Pressable, StyleSheet, TextInput, type TextInputProps, View } from 'react-native'

/** Password box with an eye button to show or hide what was typed. */
export default function PasswordInput({ style, ...props }: Omit<TextInputProps, 'secureTextEntry'>) {
    const [visible, setVisible] = useState(false)
    // The bottom margin belongs to the wrapper, so the eye stays centred in the box.
    const { marginBottom, ...inputStyle } = StyleSheet.flatten(style) ?? {}

    return (
        <View style={{ marginBottom }}>
            <TextInput
                placeholderTextColor="#9CA3AF"
                autoCapitalize="none"
                autoCorrect={false}
                {...props}
                secureTextEntry={!visible}
                style={[inputStyle, s.input]}
            />
            <Pressable
                onPress={() => setVisible((v) => !v)}
                style={s.eye}
                accessibilityRole="button"
                accessibilityLabel={visible ? 'Hide password' : 'Show password'}
            >
                <Feather name={visible ? 'eye-off' : 'eye'} size={20} color="#6b7280" />
            </Pressable>
        </View>
    )
}

const s = StyleSheet.create({
    input: { paddingRight: 48 },
    eye: {
        position: 'absolute',
        right: 0,
        top: 0,
        bottom: 0,
        width: 48,
        alignItems: 'center',
        justifyContent: 'center',
    },
})
