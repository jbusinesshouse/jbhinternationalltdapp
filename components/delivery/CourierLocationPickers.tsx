import {
  CourierArea,
  CourierCity,
  CourierLocation,
  CourierZone,
  fetchCourierAreas,
  fetchCourierCities,
  fetchCourierZones,
} from '@/lib/courier'
import LoadingBar from '@/components/ui/LoadingBar'
import { Picker } from '@react-native-picker/picker'
import React, { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

/** Pathao city → zone → area pickers. `mode="pickup"` hides areas without pickup. */
export default function CourierLocationPickers({
  value,
  onChange,
  mode = 'delivery',
  requireArea = false,
}: {
  value: CourierLocation
  onChange: (next: CourierLocation) => void
  mode?: 'delivery' | 'pickup'
  requireArea?: boolean
}) {
  const [cities, setCities] = useState<CourierCity[]>([])
  // Lists remember which parent they belong to so stale lists never show.
  const [zonesFor, setZonesFor] = useState<{ cityId: number; list: CourierZone[] } | null>(null)
  const [areasFor, setAreasFor] = useState<{ zoneId: number; list: CourierArea[] } | null>(null)
  // Which list failed to load; cleared by choosing again or retrying.
  const [failed, setFailed] = useState<string | null>(null)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    fetchCourierCities()
      .then((list) => {
        setCities(list)
        setFailed(null)
      })
      .catch(() => setFailed('city'))
  }, [retry])

  useEffect(() => {
    const cityId = value.city_id
    if (!cityId) return
    let cancelled = false
    fetchCourierZones(cityId)
      .then((list) => !cancelled && setZonesFor({ cityId, list }))
      .catch(() => !cancelled && setFailed(`zone:${cityId}`))
    return () => {
      cancelled = true
    }
  }, [value.city_id, retry])

  useEffect(() => {
    const zoneId = value.zone_id
    if (!zoneId) return
    let cancelled = false
    fetchCourierAreas(zoneId)
      .then((rows) => {
        if (cancelled) return
        setAreasFor({
          zoneId,
          list: rows.filter((a) => (mode === 'pickup' ? a.pickup_available : a.home_delivery_available)),
        })
      })
      .catch(() => !cancelled && setFailed(`area:${zoneId}`))
    return () => {
      cancelled = true
    }
  }, [value.zone_id, mode, retry])

  const zones = zonesFor && zonesFor.cityId === value.city_id ? zonesFor.list : []
  const areas = areasFor && areasFor.zoneId === value.zone_id ? areasFor.list : []

  const error =
    failed === 'city' && !cities.length
      ? 'শহরের তালিকা লোড করা যায়নি।'
      : value.city_id && failed === `zone:${value.city_id}`
        ? 'জোনের তালিকা লোড করা যায়নি।'
        : value.zone_id && failed === `area:${value.zone_id}`
          ? 'এরিয়ার তালিকা লোড করা যায়নি।'
          : null
  const citiesLoading = !cities.length && failed !== 'city'
  const zonesLoading =
    !!value.city_id && zonesFor?.cityId !== value.city_id && failed !== `zone:${value.city_id}`
  const areasLoading =
    !!value.zone_id && areasFor?.zoneId !== value.zone_id && failed !== `area:${value.zone_id}`
  const tryAgain = () => {
    setFailed(null)
    setRetry((n) => n + 1)
  }
  const num = (v: unknown) => (v ? Number(v) : null)

  return (
    <View>
      <View style={s.pickerWrap}>
        <Picker
          selectedValue={value.city_id ?? ''}
          onValueChange={(v) => onChange({ city_id: num(v), zone_id: null, area_id: null })}
          style={s.picker}
        >
          <Picker.Item label={citiesLoading ? 'শহর লোড হচ্ছে…' : 'শহর বাছাই করুন *'} value="" color="#9CA3AF" />
          {cities.map((c) => (
            <Picker.Item key={c.city_id} label={c.city_name} value={c.city_id} />
          ))}
        </Picker>
        {citiesLoading && <LoadingBar />}
      </View>
      <View style={s.pickerWrap}>
        <Picker
          selectedValue={value.zone_id ?? ''}
          enabled={!!value.city_id && !zonesLoading}
          onValueChange={(v) => onChange({ ...value, zone_id: num(v), area_id: null })}
          style={s.picker}
        >
          <Picker.Item label={zonesLoading ? 'জোন লোড হচ্ছে…' : 'জোন / থানা বাছাই করুন *'} value="" color="#9CA3AF" />
          {zones.map((z) => (
            <Picker.Item key={z.zone_id} label={z.zone_name} value={z.zone_id} />
          ))}
        </Picker>
        {zonesLoading && <LoadingBar />}
      </View>
      <View style={s.pickerWrap}>
        <Picker
          selectedValue={value.area_id ?? ''}
          enabled={!!value.zone_id && !areasLoading}
          onValueChange={(v) => onChange({ ...value, area_id: num(v) })}
          style={s.picker}
        >
          <Picker.Item
            label={areasLoading ? 'এরিয়া লোড হচ্ছে…' : requireArea ? 'এরিয়া বাছাই করুন *' : 'এরিয়া (ঐচ্ছিক)'}
            value=""
            color="#9CA3AF"
          />
          {areas.map((a) => (
            <Picker.Item key={a.area_id} label={a.area_name} value={a.area_id} />
          ))}
        </Picker>
        {areasLoading && <LoadingBar />}
      </View>
      {error ? (
        <Text style={s.error}>
          {error}{' '}
          <Text style={s.retry} onPress={tryAgain}>আবার চেষ্টা করুন</Text>
        </Text>
      ) : null}
    </View>
  )
}

const s = StyleSheet.create({
  pickerWrap: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    marginBottom: 10,
    overflow: 'hidden',
  },
  picker: { height: 52 },
  retry: { fontWeight: '700', textDecorationLine: 'underline' },
  error: { color: '#B42318', fontSize: 12, marginBottom: 8 },
})
