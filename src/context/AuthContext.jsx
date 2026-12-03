import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'

const AuthContext = createContext(null)
export const useAuth = () => useContext(AuthContext)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const user = session?.user ?? null

  // Session : lecture initiale + abonnement aux changements
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  const loadProfile = useCallback(async (id) => {
    const { data, error } = await supabase.from('profiles').select('*').eq('id', id).single()
    if (!error) setProfile(data)
  }, [])

  // Profil : chargé séparément (évite les appels Supabase dans le callback onAuthStateChange)
  useEffect(() => {
    if (user?.id) loadProfile(user.id)
    else setProfile(null)
  }, [user?.id, loadProfile])

  const value = useMemo(() => ({
    session, user, profile, loading,
    refreshProfile: () => user && loadProfile(user.id),

    signUp: ({ email, password, username, displayName }) =>
      supabase.auth.signUp({
        email, password,
        options: {
          data: { username: username.toLowerCase(), display_name: displayName },
          emailRedirectTo: window.location.origin,
        },
      }),

    signIn: ({ email, password }) => supabase.auth.signInWithPassword({ email, password }),

    signInWithOAuth: (provider) =>
      supabase.auth.signInWithOAuth({ provider, options: { redirectTo: window.location.origin } }),

    sendPasswordReset: (email) =>
      supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` }),

    updatePassword: (password) => supabase.auth.updateUser({ password }),

    signOut: () => supabase.auth.signOut(),
  }), [session, user, profile, loading, loadProfile])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
