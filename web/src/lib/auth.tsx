import type { Session } from '@supabase/supabase-js'
import { useQuery } from '@tanstack/react-query'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { tickOutbox } from './list'
import { forgetCachedData } from './queryClient'
import { appUrl, supabase } from './supabase'

type AuthState =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'signed-in'; session: Session }

const AuthContext = createContext<AuthState>({ status: 'loading' })

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' })

  useEffect(() => {
    // Fires once with the stored session on subscribe, then on every change.
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setState(session ? { status: 'signed-in', session } : { status: 'signed-out' })
      // Nothing one account loaded, or left unsent, may reach the next one.
      if (event === 'SIGNED_OUT') {
        forgetCachedData()
        tickOutbox.clear()
      }
    })
    return () => data.subscription.unsubscribe()
  }, [])

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  return useContext(AuthContext)
}

/** Whether the signed-in account is on the allow-list. */
export function useIsMember(userId: string | undefined) {
  return useQuery({
    queryKey: ['is-member', userId],
    enabled: userId !== undefined,
    // The answer kept on the phone opens the app at once; it is still asked
    // again every time, so a change to the allow-list shows without a wait.
    staleTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('is_member')
      if (error) throw error
      return data
    },
  })
}

export async function signInWithGoogle(): Promise<void> {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: appUrl() },
  })
  if (error) throw error
}

export async function signInWithPassword(email: string, password: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw error
}

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut()
  if (error) throw error
}
