import { useSyncExternalStore } from 'react'

const storageKey = 'airadmin:laundry:excluded-apartments'
const changeEvent = 'airadmin:laundry-exclusions-changed'
const emptySnapshot = '{}'
let temporarySnapshot: string | undefined

function subscribe(onChange: () => void) {
  window.addEventListener('storage', onChange)
  window.addEventListener(changeEvent, onChange)
  return () => {
    window.removeEventListener('storage', onChange)
    window.removeEventListener(changeEvent, onChange)
  }
}

function getSnapshot(): string {
  if (temporarySnapshot !== undefined) return temporarySnapshot
  try {
    return window.localStorage.getItem(storageKey) ?? emptySnapshot
  } catch {
    return emptySnapshot
  }
}

function parseExclusions(snapshot: string): Record<string, string[]> {
  try {
    const value: unknown = JSON.parse(snapshot)
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return Object.fromEntries(Object.entries(value).filter(([, ids]) =>
        Array.isArray(ids) && ids.every(id => typeof id === 'string')))
    }
  } catch {
    // Una preferencia local dañada equivale a no tener exclusiones.
  }
  return {}
}

export function useLaundryExclusions() {
  return parseExclusions(useSyncExternalStore(subscribe, getSnapshot, () => emptySnapshot))
}

export function setApartmentIncluded(periodKey: string, propertyId: string, included: boolean) {
  const exclusions = parseExclusions(getSnapshot())
  const ids = new Set(exclusions[periodKey] ?? [])
  if (included) ids.delete(propertyId)
  else ids.add(propertyId)

  if (ids.size > 0) exclusions[periodKey] = [...ids]
  else delete exclusions[periodKey]

  const snapshot = JSON.stringify(exclusions)
  try {
    window.localStorage.setItem(storageKey, snapshot)
    temporarySnapshot = undefined
  } catch {
    temporarySnapshot = snapshot
  }
  window.dispatchEvent(new Event(changeEvent))
}
