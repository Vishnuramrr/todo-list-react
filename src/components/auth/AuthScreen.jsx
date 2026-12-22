import { useEffect, useState } from 'react'
import { useLanguage } from '../ui/LanguageProvider'
import Icon from '../ui/Icon'
import './AuthScreen.css'

export default function AuthScreen({ auth, darkMode, setDarkMode, languageControl }) {
  const { t } = useLanguage()
  const [showPassword, setShowPassword] = useState(false)
  const { user, authLoading, authMode, setAuthMode, email, setEmail, password, setPassword, newPassword, setNewPassword,
    authMessage, setAuthMessage, authError, setAuthError, authSubmitting, handleAuth, handleForgotPassword, handleResetPassword } = auth
  useEffect(() => setShowPassword(false), [authMode])
  if (authLoading) return <div className="auth-loading" role="status">{t('Checking login session...')}</div>
  // Recovery errors must remain visible even if an earlier session is retained.
  const recovering = Boolean(auth.authSessionError)
  if (user && authMode !== 'reset' && !recovering) return null
  const forgot = authMode === 'forgot', reset = authMode === 'reset', signup = authMode === 'signup'
  const heading = recovering ? 'Session check needs attention' : forgot ? 'Forgot Password' : reset ? 'Set New Password' : signup ? 'Create your account' : 'Welcome to your space'
  const subtitle = forgot ? 'Enter your email to receive a password reset link.' : reset ? 'Enter your new password.' : signup ? 'One space for your next small win.' : 'Welcome back! Please login.'
  const changeMode = mode => { setAuthMode(mode); setAuthMessage(''); setAuthError('') }
  return <main className={`app ms-auth-page${darkMode ? ' dark' : ''}`}>
    <div className="ms-auth-shell">
      <aside className="ms-auth-story" aria-label={t('MySpace.')}>
        <div className="ms-auth-brand"><span className="ms-auth-brand-icon"><Icon name="spark" size={26}/></span><span>MySpace<span className="ms-auth-brand-dot">.</span></span></div>
        <div className="ms-auth-story-copy"><span className="ms-auth-eyebrow">{t('Your Life. Your Space. Your Progress.')}</span><h2>{t('Your day, a little more organized.')}</h2><p>{t('Tasks, habits and a little breathing room.')}</p></div>
        <div className="ms-auth-art" aria-hidden="true">
          <div className="ms-auth-orbit"/>
          <div className="ms-auth-mini-card"><div className="ms-auth-mini-header"><span className="ms-auth-mini-icon"><Icon name="tasks" size={19}/></span><strong>{t('My Tasks')}</strong><span className="ms-auth-mini-dots">•••</span></div>
            <div className="ms-auth-mini-row"><span className="ms-auth-mini-check"><Icon name="check" size={12}/></span><span className="ms-auth-placeholder done"/></div>
            <div className="ms-auth-mini-row"><span className="ms-auth-mini-check"><Icon name="check" size={12}/></span><span className="ms-auth-placeholder done short"/></div>
            <div className="ms-auth-mini-row"><span className="ms-auth-mini-check empty"/><span className="ms-auth-placeholder"/></div>
            <div className="ms-auth-mini-progress"><span/></div>
          </div>
          <span className="ms-auth-float ms-auth-float-calendar"><Icon name="calendar" size={24}/></span>
          <span className="ms-auth-float ms-auth-float-spark"><Icon name="spark" size={26}/></span>
          <span className="ms-auth-float ms-auth-float-check"><Icon name="check" size={24}/></span>
        </div>
        <div className="ms-auth-story-footer"><span><Icon name="tasks" size={15}/>{t('My Tasks')}</span><span><Icon name="calendar" size={15}/>{t('Smart Calendar')}</span><span><Icon name="clock" size={15}/>{t('Focus Room')}</span></div>
      </aside>
      <section className="auth-card" aria-labelledby="ms-auth-heading" aria-label={recovering ? t('Session recovery') : undefined}>
        <div className="ms-auth-utilities"><div className="ms-auth-language-choice">{languageControl}</div><button className="theme-button" type="button" onClick={() => setDarkMode(value => !value)} title={darkMode ? t('Light Mode') : t('Dark Mode')} aria-label={darkMode ? t('Light Mode') : t('Dark Mode')}><Icon name={darkMode ? 'sun' : 'moon'} size={18}/><span className="sr-only">{darkMode ? t('Light Mode') : t('Dark Mode')}</span></button></div>
        <div className="ms-auth-form-heading"><span className="ms-auth-welcome-icon"><Icon name={recovering ? 'alert' : forgot || reset ? 'logout' : 'spark'} size={25}/></span><h1 id="ms-auth-heading">{t(heading)}</h1>{!recovering && <p className="subtitle">{t(subtitle)}</p>}</div>
        {recovering ? <><p className="auth-error" role="alert">{t(auth.authSessionError)}</p><button type="button" className="add-button" onClick={auth.retryAuthSession}>{t('Retry session check')}</button></> : <>
          <form className="auth-form" onSubmit={forgot ? handleForgotPassword : reset ? handleResetPassword : handleAuth}>
            {!reset && <label className="ms-auth-field"><span>{t('Email address')}</span><input type="email" aria-label={t('Email address')} placeholder="you@example.com" value={email} onChange={event => setEmail(event.target.value)} autoComplete="email" autoCapitalize="none" spellCheck={false} required/></label>}
            {!forgot && <label className="ms-auth-field"><span>{t('Password')}</span><span className="ms-auth-password"><input type={showPassword ? 'text' : 'password'} aria-label={t('Password')} placeholder={reset ? t('New password (minimum 6 characters)') : t('Password (minimum 6 characters)')} value={reset ? newPassword : password} onChange={event => reset ? setNewPassword(event.target.value) : setPassword(event.target.value)} autoComplete={signup || reset ? 'new-password' : 'current-password'} minLength={6} required/><button type="button" className="ms-auth-password-toggle" aria-label={t(showPassword ? 'Hide password' : 'Show password')} aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)}>{t(showPassword ? 'Hide password' : 'Show password')}</button></span></label>}
            {!forgot && !reset && !signup && <div className="ms-auth-forgot"><button type="button" disabled={authSubmitting} onClick={() => changeMode('forgot')}>{t('Forgot Password?')}</button></div>}
            <button className="add-button ms-auth-submit" type="submit" disabled={authSubmitting}>{t(authSubmitting ? forgot ? 'Sending...' : reset ? 'Updating...' : 'Please wait...' : forgot ? 'Send Reset Link' : reset ? 'Update Password' : signup ? 'Sign Up' : 'Login')}<Icon name="arrow" size={18}/></button>
          </form>
          {authMessage && <p className="auth-success" role="status">{t(authMessage)}</p>}
          {authError && <p className="auth-error" role="alert">{t(authError)}</p>}
          {!reset && <p className="auth-switch">{forgot ? '' : t(signup ? 'Already have an account?' : "Don't have an account?")}{' '}<button type="button" disabled={authSubmitting} onClick={() => changeMode(forgot || signup ? 'login' : 'signup')}>{t(forgot ? 'Back to Login' : signup ? 'Login' : 'Sign Up')}</button></p>}
        </>}
        <p className="ms-auth-signoff">{t('Your Life. Your Space. Your Progress.')}</p>
      </section>
    </div>
  </main>
}
