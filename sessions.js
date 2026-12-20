// Named sessions and automatic recovery slots share one local origin.
// Fall back to web storage if IndexedDB is unavailable (e.g. restricted profiles).
const prefix = '8tv.demo.session.'
const legacy = '8tv.demo.pose.'
const db = await new Promise((resolve) => {
  try {
    const req = indexedDB.open('8tv-demo-poser', 1)
    req.onupgradeneeded = () => {
      const store = req.result.createObjectStore('sessions', { keyPath: 'id' })
      store.createIndex('modified', 'modified')
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = req.onblocked = () => resolve(null)
  } catch {
    resolve(null)
  }
})
function transact(mode, fn) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('sessions', mode)
    const request = fn(tx.objectStore('sessions'))
    tx.oncomplete = () => resolve(request?.result)
    tx.onabort = () => reject(tx.error || Error('Browser storage unavailable'))
  })
}
const recentFirst = (a, b) => b.modified - a.modified
export async function writeSession(id, name, data) {
  const row = { id, name, data, modified: Date.now() }
  if (db) {
    await transact('readwrite', (store) => {
      const put = store.put(row)
      if (id.startsWith('auto:')) {
        const list = store.index('modified').openKeyCursor(null, 'prev')
        let kept = 1
        list.onsuccess = () => {
          const cursor = list.result
          if (!cursor) return
          const k = cursor.primaryKey
          if (k !== id && k.startsWith('auto:') && ++kept > 5) store.delete(k)
          cursor.continue()
        }
      }
      return put
    })
  } else {
    localStorage.setItem(prefix + id, JSON.stringify(row))
    if (id.startsWith('auto:')) {
      const older = await drafts()
      for (const old of older.slice(5)) localStorage.removeItem(prefix + old.id)
    }
  }
}
export async function drafts() {
  if (db)
    return transact('readonly', (store) => store.getAll(IDBKeyRange.bound('auto:', 'auto;'))).then(
      (rows) => rows.sort(recentFirst),
    )
  return Object.keys(localStorage)
    .filter((k) => k.startsWith(prefix + 'auto:'))
    .map((k) => JSON.parse(localStorage.getItem(k)))
    .sort(recentFirst)
}
export async function named() {
  const rows = db
    ? await transact('readonly', (store) => store.getAll(IDBKeyRange.bound('save:', 'save;')))
    : []
  try {
    const keys = Object.keys(localStorage)
    for (const k of keys.filter((k) => k.startsWith(prefix + 'save:'))) {
      const row = JSON.parse(localStorage.getItem(k))
      if (!rows.some((r) => r.id === row.id)) rows.push(row)
    }
    for (const k of keys.filter((k) => k.startsWith(legacy))) {
      const name = k.slice(legacy.length)
      if (!rows.some((r) => r.name === name))
        rows.push({ id: 'save:' + name, name, data: localStorage.getItem(k), modified: 0 })
    }
  } catch {
    if (!db) throw Error('Storage disabled')
  }
  return rows.sort((a, b) => a.name.localeCompare(b.name))
}
export async function deleteSession(row) {
  if (db) await transact('readwrite', (store) => store.delete(row.id))
  try {
    localStorage.removeItem(prefix + row.id)
    if (row.id.startsWith('save:')) localStorage.removeItem(legacy + row.name)
  } catch {
    if (!db) throw Error('Storage disabled')
  }
}
