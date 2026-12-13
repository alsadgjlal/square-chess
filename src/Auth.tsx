
import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './lib/supabase'
import './auth.css'

export default function Auth({ onBack }: { onBack: () => void }) {
  const [session, setSession] = useState<Session | null>(null)
  const [username, setUsername] = useState('')
  const [profileName, setProfileName] = useState('')
  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    async function loadProfile() {
      if (!session) {
        setProfileName('')
        return
      }

      const { data } = await supabase
        .from('profiles')
        .select('username')
        .eq('id', session.user.id)
        .single()

      if (data) setProfileName(data.username)
    }

    loadProfile()
  }, [session])

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)
    setMessage('')

    try {
      if (mode === 'signup') {
        const cleanUsername = username.trim().toLowerCase()

        if (!/^[a-z0-9_]{3,20}$/.test(cleanUsername)) {
          throw new Error('اسم المستخدم يجب أن يكون من 3 إلى 20 حرفاً إنجليزياً أو رقماً أو _')
        }

        const { data: existing } = await supabase
          .from('profiles')
          .select('id')
          .eq('username', cleanUsername)
          .maybeSingle()

        if (existing) throw new Error('اسم المستخدم مستخدم بالفعل، اختر اسماً آخر.')

        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { username: cleanUsername }
          }
        })

        if (error) throw error

        setMessage(
          data.session
            ? 'تم إنشاء حسابك بنجاح!'
            : 'راجع بريدك الإلكتروني واضغط رابط التأكيد لتفعيل حسابك.'
        )
      } else if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
        setMessage('تم تسجيل الدخول بنجاح.')
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email)
        if (error) throw error
        setMessage('أرسلنا رابط استعادة كلمة المرور إلى بريدك.')
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'حصل خطأ، حاول مرة تانية.')
    } finally {
      setLoading(false)
    }
  }

  async function logout() {
    const { error } = await supabase.auth.signOut()
    setMessage(error ? error.message : 'تم تسجيل الخروج.')
  }

  return (
    <main className="app auth-screen">
      <header className="game-header">
        <button className="back-home" onClick={onBack}>← الرئيسية</button>
        <div>
          <div className="logo">SQUARE<span>.</span></div>
          <div className="tagline">PLAY. THINK. WIN.</div>
        </div>
      </header>

      <section className="auth-card">
        {session ? (
          <>
            <div className="auth-icon">♙</div>
            <h2>حسابك في SQUARE</h2>
            <p className="auth-subtitle">أهلاً بيك في مجتمع SQUARE</p>
            <div className="auth-email">@{profileName || '...'}</div>
            <button className="auth-submit" onClick={logout}>تسجيل الخروج</button>
          </>
        ) : (
          <>
            <div className="auth-icon">♙</div>
            <h2>
              {mode === 'signup' ? 'إنشاء حساب جديد' :
               mode === 'reset' ? 'استعادة كلمة المرور' : 'تسجيل الدخول'}
            </h2>
            <p className="auth-subtitle">حسابك، لعبك، وانتصاراتك في مكان واحد</p>

            <form onSubmit={submit}>
              {mode === 'signup' && (
                <>
                  <label>اسم المستخدم</label>
                  <input
                    type="text"
                    value={username}
                    onChange={e => setUsername(e.target.value)}
                    placeholder="مثلاً: square_player"
                    minLength={3}
                    maxLength={20}
                    pattern="[a-zA-Z0-9_]{3,20}"
                    title="3 إلى 20 حرفاً إنجليزياً أو رقماً أو _"
                    required
                    dir="ltr"
                  />
                </>
              )}

              <label>البريد الإلكتروني</label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="name@example.com"
                required
                dir="ltr"
              />

              {mode !== 'reset' && (
                <>
                  <label>كلمة المرور</label>
                  <input
                    type="password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="8 أحرف على الأقل"
                    minLength={8}
                    required
                    dir="ltr"
                  />
                </>
              )}

              <button className="auth-submit" type="submit" disabled={loading}>
                {loading ? 'لحظة من فضلك...' :
                 mode === 'signup' ? 'إنشاء الحساب' :
                 mode === 'reset' ? 'إرسال رابط الاستعادة' : 'دخول'}
              </button>
            </form>

            {message && <p className="auth-message">{message}</p>}

            <div className="auth-links">
              {mode === 'login' && (
                <>
                  <button onClick={() => { setMode('signup'); setMessage('') }}>إنشاء حساب جديد</button>
                  <button onClick={() => { setMode('reset'); setMessage('') }}>نسيت كلمة المرور؟</button>
                </>
              )}
              {mode !== 'login' && (
                <button onClick={() => { setMode('login'); setMessage('') }}>العودة لتسجيل الدخول</button>
              )}
            </div>

            <div className="auth-coming">تسجيل الدخول عبر Google وFacebook — قريباً</div>
          </>
        )}
      </section>

      <footer>SQUARE CHESS · YOUR NEXT MOVE MATTERS</footer>
    </main>
  )
}

