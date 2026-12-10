import { useState } from 'react'
import { auth, messageOf } from '../../shared/services/api'
import { LoadingScreen } from '../../shared/components/LoadingScreen'

export function AuthScreen() {
  const [register, setRegister] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  return <>
    {busy && <LoadingScreen fullPage label={register ? 'Creando cuenta.' : 'Iniciando sesión.'} />}
    <main className="auth-screen" hidden={busy}>
    <section className="cloud-card auth-card">
      <div className="brand-name">Cielo Gris</div>
      <h1>{register ? 'Crear cuenta' : 'Iniciar sesión'}</h1>
      <form onSubmit={async (event) => {
        event.preventDefault()
        setBusy(true)
        setMessage('')
        const fields = new FormData(event.currentTarget)
        const credentials = { email: String(fields.get('email')).trim(), password: String(fields.get('password')) }
        try {
          const result = register
            ? await auth!.auth.signUp({ ...credentials, options: { emailRedirectTo: location.origin } })
            : await auth!.auth.signInWithPassword(credentials)
          if (result.error) throw result.error
          if (register && !result.data.session) setMessage('Revisá tu correo para confirmar la cuenta.')
        } catch (error) {
          const code = error && typeof error === 'object' && 'code' in error ? error.code : ''
          setMessage(code === 'invalid_credentials' ? 'El correo o la contraseña no coinciden.'
            : code === 'email_not_confirmed' ? 'Confirmá el correo antes de iniciar sesión.'
              : code === 'over_email_send_rate_limit' ? 'Se alcanzó el límite de correos. Probá más tarde.'
                : code === 'signup_disabled' ? 'El registro está cerrado.'
                  : messageOf(error))
        } finally { setBusy(false) }
      }}>
        <label className="field"><span>Correo electrónico</span><input name="email" type="email" autoComplete="email" required /></label>
        <label className="field"><span>Contraseña</span><input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 8 : undefined} required /></label>
        {message && <p role="status" className="form-feedback">{message}</p>}
        <div className="popup-actions">
          <button className="button" type="button" disabled={busy} onClick={() => { setRegister(!register); setMessage('') }}>
            {register ? 'Ya tengo cuenta' : 'Registrarme'}
          </button>
          <button className="button primary" type="submit" disabled={busy}>{busy ? 'Procesando…' : register ? 'Crear cuenta' : 'Entrar'}</button>
        </div>
      </form>
    </section>
    </main>
  </>
}
