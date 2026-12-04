import { useEffect, useState } from 'react'
import { supabase } from './supabase'

const BUCKET = 'chat-files'
const cache = new Map()      // path -> { url, exp }
const pending = new Map()    // dédoublonne les requêtes en cours

// URL signée (bucket privé), mise en cache 1 h
export function getSignedUrl(path) {
  const hit = cache.get(path)
  if (hit && hit.exp > Date.now() + 60_000) return Promise.resolve(hit.url)
  if (pending.has(path)) return pending.get(path)
  const p = supabase.storage.from(BUCKET).createSignedUrl(path, 3600).then(({ data, error }) => {
    pending.delete(path)
    if (error) throw error
    cache.set(path, { url: data.signedUrl, exp: Date.now() + 3600_000 })
    return data.signedUrl
  }, (e) => { pending.delete(path); throw e })
  pending.set(path, p)
  return p
}

export function useSignedUrl(path) {
  const [url, setUrl] = useState(() => cache.get(path)?.url ?? null)
  const [error, setError] = useState(false)
  useEffect(() => {
    let on = true
    setError(false)
    getSignedUrl(path).then((u) => on && setUrl(u)).catch(() => on && setError(true))
    return () => { on = false }
  }, [path])
  return { url, error }
}

// Téléchargement avec le nom d'origine
export async function downloadFile(path, name) {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60, { download: name })
  if (error) throw new Error(error.message)
  const a = document.createElement('a')
  a.href = data.signedUrl; a.download = name
  document.body.appendChild(a); a.click(); a.remove()
}

export const storageBucket = () => supabase.storage.from(BUCKET)
