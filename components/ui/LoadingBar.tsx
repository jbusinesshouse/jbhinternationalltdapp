import React, { useEffect, useState } from 'react'
import { Animated, Easing, View } from 'react-native'

/** Indeterminate progress bar for a list that is still loading. */
export default function LoadingBar() {
    const [progress] = useState(() => new Animated.Value(0))
    const [width, setWidth] = useState(0)

    useEffect(() => {
        const loop = Animated.loop(
            Animated.timing(progress, {
                toValue: 1,
                duration: 1100,
                easing: Easing.inOut(Easing.ease),
                useNativeDriver: true,
            })
        )
        loop.start()
        return () => loop.stop()
    }, [progress])

    return (
        <View
            accessibilityRole="progressbar"
            onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
            style={{ height: 3, overflow: 'hidden', backgroundColor: '#fde6d3' }}
        >
            <Animated.View
                style={{
                    height: 3,
                    width: width / 3,
                    backgroundColor: '#f5832b',
                    transform: [
                        { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [-width / 3, width] }) },
                    ],
                }}
            />
        </View>
    )
}
