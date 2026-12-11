import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { AvatarPicker } from '../../components/account/AvatarPicker'
import { Field } from '../../components/ui/Field'
import { buttonClass, cardClass } from '../../components/ui/styles'
import { MIN_PASSWORD, validateUsername } from '../../features/account/profile'
import { AccountError, auth, useAuth } from '../../stores/auth'

const linkClass = 'font-semibold text-brand-700 underline'
const noRecovery = "There's no email, so a forgotten password can't be reset. Keep it somewhere safe."

function AuthLayout({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  const { status } = useAuth()
  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
      {intro && <p className="mt-1.5 text-ink-muted">{intro}</p>}
      <div className={`${cardClass} mt-6 p-6`}>
        {status === 'unavailable' ? (
          <p>
            Accounts aren't set up on this copy of ChessWorks yet. You can still{' '}
            <Link to="/bots" className={linkClass}>
              play bots
            </Link>{' '}
            and{' '}
            <Link to="/play/friend" className={linkClass}>
              friends
            </Link>{' '}
            as a guest.
          </p>
        ) : (
          children
        )}
      </div>
    </div>
  )
}

/** Runs a form action with busy state and a plain-words error. */
function useSubmit() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (e) {
      setError(e instanceof AccountError ? e.message : 'Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }
  const alert = error ? (
    <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
      {error}
    </p>
  ) : null
  return { busy, alert, submit }
}

function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="status">
      <h2 className="text-lg font-bold">{title}</h2>
      <div className="mt-2 space-y-2 text-ink-muted">{children}</div>
    </div>
  )
}

export function SignupPage() {
  const { status } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [avatar, setAvatar] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string | null>>({})
  const { busy, alert, submit } = useSubmit()

  if (status === 'signedIn') return <Navigate to="/profile" replace />

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    const found = {
      username: validateUsername(username),
      password: password.length >= MIN_PASSWORD ? null : `Use at least ${MIN_PASSWORD} characters.`,
    }
    setErrors(found)
    if (Object.values(found).some(Boolean)) return
    void submit(() => auth.signUp({ username, password, avatar }))
  }

  return (
    <AuthLayout title="Create your account" intro="Free, and no email needed. Adds a rating, friends, matchmaking and saved games. Guests can keep playing without one.">
      <form onSubmit={onSubmit} noValidate className="space-y-5">
          <Field
            id="username"
            label="Username"
            help="3 to 20 letters, numbers, - or _. Everyone can see it, so don't use your real name."
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            error={errors.username}
            maxLength={20}
            autoComplete="username"
            autoCapitalize="off"
            spellCheck={false}
          />
          <Field
            id="password"
            label="Password"
            help={`At least ${MIN_PASSWORD} characters. ${noRecovery}`}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
            autoComplete="new-password"
          />
          <AvatarPicker name={username} value={avatar} onChange={setAvatar} legend="Avatar (optional)" />
          {alert}
          <button type="submit" disabled={busy} className={`${buttonClass()} w-full`}>
            {busy ? 'Creating account…' : 'Create account'}
          </button>
          <p className="text-center text-sm text-ink-muted">
            Already have an account?{' '}
            <Link to="/login" className={linkClass}>
              Log in
            </Link>
          </p>
        </form>
    </AuthLayout>
  )
}

export function LoginPage() {
  const { status } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const { busy, alert, submit } = useSubmit()

  if (status === 'signedIn') return <Navigate to="/profile" replace />

  return (
    <AuthLayout title="Log in" intro="You don't need an account to play bots or friends.">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void submit(() => auth.signIn(username, password))
        }}
        className="space-y-5"
      >
        <Field
          id="username"
          label="Username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
          autoCapitalize="off"
          spellCheck={false}
          required
        />
        <Field
          id="password"
          label="Password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          required
        />
        {alert}
        <button type="submit" disabled={busy} className={`${buttonClass()} w-full`}>
          {busy ? 'Logging in…' : 'Log in'}
        </button>
        <p className="text-sm">
          <Link to="/signup" className={linkClass}>
            Create an account
          </Link>
        </p>
        <p className="text-sm text-ink-muted">Forgot your password? There's no email to reset it with, but you can make a new account or play as a guest.</p>
        <p className="text-sm text-ink-muted">On a shared or school computer, remember to log out when you're done.</p>
      </form>
    </AuthLayout>
  )
}

export function ChangePasswordPage() {
  const { status } = useAuth()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [done, setDone] = useState(false)
  const { busy, alert, submit } = useSubmit()

  let body: ReactNode
  if (done) {
    body = (
      <Notice title="Password changed">
        <p>
          <Link to="/profile" className={linkClass}>
            Go to your profile
          </Link>
        </p>
      </Notice>
    )
  } else if (status === 'loading') {
    body = <p role="status">One moment…</p>
  } else if (status !== 'signedIn') {
    body = (
      <p>
        <Link to="/login" className={linkClass}>
          Log in
        </Link>{' '}
        first to change your password.
      </p>
    )
  } else {
    body = (
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void submit(async () => {
            if (password.length < MIN_PASSWORD) throw new AccountError(`Use at least ${MIN_PASSWORD} characters.`)
            if (password !== confirm) throw new AccountError("The passwords don't match.")
            await auth.updatePassword(password)
            setDone(true)
          })
        }}
        noValidate
        className="space-y-5"
      >
        <Field id="password" label="New password" help={`At least ${MIN_PASSWORD} characters.`} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
        <Field id="confirm" label="Type it again" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
        {alert}
        <button type="submit" disabled={busy} className={`${buttonClass()} w-full`}>
          {busy ? 'Saving…' : 'Change password'}
        </button>
      </form>
    )
  }
  return <AuthLayout title="Change your password">{body}</AuthLayout>
}

