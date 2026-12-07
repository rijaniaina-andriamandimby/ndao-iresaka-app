import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { discardAuthUrlError } from '../lib/authUrlError'
import { supabase } from '../lib/supabase'

const AuthContext = createContext(null)
export const useAuth = () => useContext(AuthContext)

// Lit le profil ; s'il n'existe pas encore, le crée via la fonction SQL ensure_profile()
async function fetchProfile(id) {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', id).maybeSingle()
  if (error) return { error }
  if (data) return { data }
  const res = await supabase.rpc('ensure_profile')
  if (res.error) return { error: res.error }
  return { data: res.data }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [profileError, setProfileError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [loading, setLoading] = useState(true)
  const [signingOut, setSigningOut] = useState(false)
  const user = session?.user ?? null

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { if (data.session) discardAuthUrlError(); setSession(data.session); setLoading(false) })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => { if (s) discardAuthUrlError(); setSession(s) })
    return () => sub.subscription.unsubscribe()
  }, [])

  // Chargement du profil (séparé du callback onAuthStateChange pour éviter les blocages)
  useEffect(() => {
    if (!user?.id) { setProfile(null); setProfileError(''); return }
    let cancelled = false
    setProfileError('')
    fetchProfile(user.id).then(({ data, error }) => {
      if (cancelled) return
      if (data) setProfile(data)
      else setProfileError(error?.message
        ? `${error.message} — vérifiez que la migration SQL 1.1 a été exécutée.`
        : 'Profil introuvable.')
    })
    return () => { cancelled = true }
  }, [user?.id, reloadKey])

  // Rafraîchissement silencieux (sans écran de chargement) après une modification
  const refreshProfile = useCallback(async () => {
    if (!user?.id) return
    const { data } = await fetchProfile(user.id)
    if (data) setProfile(data)
  }, [user?.id])

  const value = useMemo(() => ({
    session, user, profile, loading, signingOut, profileError,
    profileLoading: !!user && !profile && !profileError,
    refreshProfile,
    retryProfile: () => { setProfile(null); setProfileError(''); setReloadKey((k) => k + 1) },

    signUp: ({ email, password, username, displayName }) =>
      supabase.auth.signUp({
        email, password,
        options: { data: { username: username.toLowerCase(), display_name: displayName }, emailRedirectTo: window.location.origin },
      }),
    signIn: ({ email, password }) => supabase.auth.signInWithPassword({ email, password }),
    // Google uniquement. prompt=select_account : l'utilisateur choisit son compte Gmail
    // (sinon Google réutilise silencieusement le dernier compte connecté dans le navigateur).
    signInWithOAuth: () =>
      supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin, queryParams: { prompt: 'select_account' } },
      }),
    sendPasswordReset: (email) =>
      supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` }),
    updatePassword: (password) => supabase.auth.updateUser({ password }),

    // Déconnexion avec écran de chargement (durée minimale pour une transition fluide)
    signOut: async () => {
      setSigningOut(true)
      await Promise.all([supabase.auth.signOut(), wait(900)])
      setSigningOut(false)
    },
  }), [session, user, profile, loading, signingOut, profileError, refreshProfile])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
