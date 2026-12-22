import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { observeAuthSession } from '../lib/authSession'
import { authErrorMessage } from '../lib/authErrors'

export function useAuth() {
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [authMode, setAuthMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [authMessage, setAuthMessage] = useState('')
  const [authError, setAuthError] = useState('')
  const [authSubmitting, setAuthSubmitting] = useState(false)
  const [authSessionError, setAuthSessionError] = useState('')
  const sessionObserver = useRef(null)

  useEffect(() => {
    const observer = observeAuthSession(supabase.auth, {
      onSession: session => setUser(session?.user ?? null),
      onLoading: setAuthLoading,
      onError: setAuthSessionError,
      onEvent: (event, session) => {
        if (!session && event === 'SIGNED_OUT') setAuthMode('login')
        if (event === 'PASSWORD_RECOVERY') {
          setAuthMode('reset')
          setAuthMessage('')
          setAuthError('')
        }
      },
    })
    sessionObserver.current = observer

    return () => {
      observer.unsubscribe()
      if (sessionObserver.current === observer) sessionObserver.current = null
    }
  }, [])

  async function handleAuth(e) {
    e.preventDefault()

    setAuthMessage('')
    setAuthError('')

    const cleanEmail = email.trim()

    if (!cleanEmail || !password) {
      setAuthError('Please enter your email and password.')
      return
    }

    if (password.length < 6) {
      setAuthError('Password must contain at least 6 characters.')
      return
    }

    setAuthSubmitting(true)

    try {
      if (authMode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
        })

        if (error) throw error

        if (data.session) {
          setAuthMessage('Account created successfully!')
        } else {
          setAuthMessage(
            'Account created! Please check your email and confirm your account before logging in.'
          )
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        })

        if (error) throw error
      }
    } catch (error) {
      setAuthError(authErrorMessage(error))
    } finally {
      setAuthSubmitting(false)
    }
  }

  // --------------------------------------------------
  // Forgot Password
  // --------------------------------------------------

  async function handleForgotPassword(e) {
    e.preventDefault()

    setAuthMessage('')
    setAuthError('')

    const cleanEmail = email.trim()

    if (!cleanEmail) {
      setAuthError('Please enter your email address.')
      return
    }

    setAuthSubmitting(true)

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(
        cleanEmail,
        {
          redirectTo: import.meta.env.VITE_PASSWORD_RESET_REDIRECT_URL ||
            (window.location.protocol === 'file:' ? undefined : new URL(import.meta.env.BASE_URL, window.location.href).href),
        }
      )

      if (error) throw error

      setAuthMessage(
        'Password reset link sent! Please check your email.'
      )
    } catch (error) {
      setAuthError(authErrorMessage(error))
    } finally {
      setAuthSubmitting(false)
    }
  }
    // --------------------------------------------------
  // Reset Password
  // --------------------------------------------------

  async function handleResetPassword(e) {
    e.preventDefault()

    setAuthMessage('')
    setAuthError('')

    if (newPassword.length < 6) {
      setAuthError('Password must contain at least 6 characters.')
      return
    }

    setAuthSubmitting(true)

    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      })

      if (error) throw error

      const { error: signOutError } = await supabase.auth.signOut()
      if (signOutError) throw signOutError

      setNewPassword('')
      setPassword('')
      setAuthMode('login')

      setAuthMessage(
        'Password updated successfully! Please login with your new password.'
      )
    } catch (error) {
      setAuthError(authErrorMessage(error))
    } finally {
      setAuthSubmitting(false)
    }
  }

  // --------------------------------------------------
  // Logout
  // --------------------------------------------------

  async function handleLogout() {
    setAuthError('')

    const { error } = await supabase.auth.signOut()

    if (error) {
      setAuthError(error.message)
    }
  }


  return { user, authLoading, authSessionError, retryAuthSession: () => sessionObserver.current?.retry(), authMode, setAuthMode, email, setEmail, password, setPassword, newPassword, setNewPassword, authMessage, setAuthMessage, authError, setAuthError, authSubmitting, handleAuth, handleForgotPassword, handleResetPassword, handleLogout }
}
