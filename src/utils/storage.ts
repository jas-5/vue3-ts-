const PREFIX = 'goods-admin:'

export function getStorage<T>(key: string): T | null {
  const raw = localStorage.getItem(PREFIX + key)
  if (!raw) return null
  try {
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

export function setStorage(key: string, value: unknown) {
  localStorage.setItem(PREFIX + key, JSON.stringify(value))
}

export function removeStorage(key: string) {
  localStorage.removeItem(PREFIX + key)
}
