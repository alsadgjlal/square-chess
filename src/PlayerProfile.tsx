import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './lib/supabase'
import Auth from './Auth'
import './profile.css'

type ProfileData = {
  username: string
  display_name: string | null
  avatar_url: string | null
  bio: string | null
}

type Stats = {
  rating: number
  games_played: number
  wins: number
  draws: number
  losses: number
  current_win_streak: number
  best_win_streak: number
}

const emptyStats: Stats = {
  rating: 1200,
  games_played: 0,
  wins: 0,
  draws: 0,
  losses: 0,
  current_win_streak: 0,
  best_win_streak: 0
}

type Tab = 'overview' | 'stats' | 'games'

export default function PlayerProfile({ onBack }: { onBack: () => void }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<ProfileData | null>(null)
  const [stats, setStats] = useState<Stats>(emptyStats)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState(false)
  const [displayName, setDisplayName] = useState('')
  const [bio, setBio] = useState('')
  const [message, setMessage] = useState('')
  const [tab, setTab] = useState<Tab>('overview')

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      if (!data.session) setLoading(false)
    })

    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
    })

    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    async function loadData() {
      if (!session) return

      setLoading(true)

      const [profileResult, statsResult] = await Promise.all([
        supabase.from('profiles')
          .select('username, display_name, avatar_url, bio')
          .eq('id', session.user.id)
          .single(),
        supabase.from('player_stats')
          .select('rating, games_played, wins, draws, losses, current_win_streak, best_win_streak')
          .eq('id', session.user.id)
          .single()
      ])

      if (profileResult.data) {
        setProfile(profileResult.data)
        setDisplayName(profileResult.data.display_name || '')
        setBio(profileResult.data.bio || '')
      } else {
        setMessage('تعذر تحميل بيانات اللاعب.')
      }

      if (statsResult.data) setStats(statsResult.data)
      setLoading(false)
    }

    loadData()
  }, [session])

  async function saveProfile() {
    if (!session) return

    setSaving(true)
    setMessage('')

    const { error } = await supabase
      .from('profiles')
      .update({
        display_name: displayName.trim() || null,
        bio: bio.trim() || null
      })
      .eq('id', session.user.id)

    if (error) {
      setMessage('تعذر حفظ التعديلات: ' + error.message)
    } else {
      setProfile(prev => prev ? {
        ...prev,
        display_name: displayName.trim() || null,
        bio: bio.trim() || null
      } : prev)
      setEditing(false)
      setMessage('تم حفظ ملفك الشخصي بنجاح.')
    }

    setSaving(false)
  }

  async function uploadAvatar(file?: File) {
    if (!file || !session) return

    if (!file.type.startsWith('image/')) {
      setMessage('اختار ملف صورة صالح.')
      return
    }

    if (file.size > 3 * 1024 * 1024) {
      setMessage('حجم الصورة يجب ألا يتجاوز 3 ميجابايت.')
      return
    }

    setSaving(true)
    setMessage('جاري رفع الصورة...')

    const extension = file.name.split('.').pop()?.toLowerCase() || 'jpg'
    const path = `${session.user.id}/avatar.${extension}`

    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(path, file, { upsert: true })

    if (uploadError) {
      setMessage('فشل رفع الصورة: ' + uploadError.message)
      setSaving(false)
      return
    }

    const { data } = supabase.storage.from('avatars').getPublicUrl(path)
    const avatarUrl = `${data.publicUrl}?t=${Date.now()}`

    const { error: updateError } = await supabase
      .from('profiles')
      .update({ avatar_url: avatarUrl })
      .eq('id', session.user.id)

    if (updateError) {
      setMessage('تم رفع الصورة لكن تعذر حفظ رابطها.')
    } else {
      setProfile(prev => prev ? { ...prev, avatar_url: avatarUrl } : prev)
      setMessage('تم تحديث صورتك الشخصية.')
    }

    setSaving(false)
  }

  async function logout() {
    const { error } = await supabase.auth.signOut()
    if (error) setMessage(error.message)
  }

  if (!session) return <Auth onBack={onBack} />

  if (loading) {
    return (
      <main className="app profile-screen">
        <p className="profile-loading">جاري تحميل ملف اللاعب...</p>
      </main>
    )
  }

  if (!profile) {
    return (
      <main className="app profile-screen">
        <button className="back-home" onClick={onBack}>← الرئيسية</button>
        <p className="profile-message">{message || 'تعذر تحميل الملف الشخصي.'}</p>
      </main>
    )
  }

  const winRate = stats.games_played
    ? Math.round((stats.wins / stats.games_played) * 100)
    : 0

  const playerName = profile.display_name || profile.username

  return (
    <main className="app profile-screen chess-profile">
      <header className="cp-topbar">
        <button className="cp-back" onClick={onBack}>‹</button>
        <div className="cp-brand">SQUARE<span>.</span></div>
        <div className="cp-online"><i /> PLAYER</div>
      </header>

      <section className="cp-identity">
        <div className="cp-cover">
          <div className="cp-cover-label">PLAYER PROFILE</div>
        </div>

        <div className="cp-identity-content">
          <div className="cp-avatar-area">
            {profile.avatar_url ? (
              <img src={profile.avatar_url} className="cp-avatar" alt="صورة اللاعب" />
            ) : (
              <div className="cp-avatar cp-avatar-empty">◆</div>
            )}
            <label className="cp-camera" title="تغيير الصورة">
              <input
                type="file"
                accept="image/*"
                hidden
                disabled={saving}
                onChange={e => uploadAvatar(e.target.files?.[0])}
              />
            </label>
          </div>

          <div className="cp-player-name">{playerName}</div>
          <div className="cp-player-handle">@{profile.username}</div>
          <p className="cp-bio">{profile.bio || 'لا توجد نبذة شخصية حتى الآن.'}</p>

          <button className="cp-edit" onClick={() => setEditing(!editing)}>
            ✎ {editing ? 'إغلاق التعديل' : 'تعديل الملف الشخصي'}
          </button>
        </div>
      </section>

      {editing && (
        <section className="cp-edit-panel">
          <h3>تعديل الملف الشخصي</h3>
          <label>الاسم الظاهر</label>
          <input
            value={displayName}
            onChange={e => setDisplayName(e.target.value)}
            maxLength={40}
            placeholder="اكتب اسمك"
          />
          <label>النبذة الشخصية</label>
          <textarea
            value={bio}
            onChange={e => setBio(e.target.value)}
            maxLength={160}
            placeholder="عرف اللاعبين بنفسك..."
            rows={3}
          />
          <button onClick={saveProfile} disabled={saving}>
            {saving ? 'جاري الحفظ...' : 'حفظ التعديلات'}
          </button>
        </section>
      )}

      {message && <p className="cp-message">{message}</p>}

      <section className="cp-rating">
        <div className="cp-rating-heading">
          <span>تقييم الشطرنج</span>
          <span className="cp-rating-type">◇ CLASSICAL</span>
        </div>
        <div className="cp-rating-main">
          <div className="cp-rating-number">{stats.rating}</div>
          <div className="cp-rating-level">
            <span className="cp-level-dot" />
            {stats.rating < 1200 ? 'مبتدئ' : stats.rating < 1600 ? 'متوسط' : stats.rating < 2000 ? 'متقدم' : 'خبير'}
          </div>
        </div>
        <div className="cp-rating-footer">
          <span>التقييم الحالي</span>
          <span>أفضل سلسلة: {stats.best_win_streak} 🏆</span>
        </div>
      </section>

      <nav className="cp-tabs">
        <button className={tab === 'overview' ? 'active' : ''} onClick={() => setTab('overview')}>نظرة عامة</button>
        <button className={tab === 'stats' ? 'active' : ''} onClick={() => setTab('stats')}>الإحصائيات</button>
        <button className={tab === 'games' ? 'active' : ''} onClick={() => setTab('games')}>المباريات</button>
      </nav>

      {tab === 'overview' && (
        <>
          <section className="cp-section">
            <div className="cp-section-heading">
              <h2>أداء اللاعب</h2>
              <span>PLAYER PERFORMANCE</span>
            </div>

            <div className="cp-stat-grid">
              <div className="cp-stat">
                <span className="cp-stat-icon">◆</span>
                <strong>{stats.games_played}</strong>
                <small>المباريات</small>
              </div>
              <div className="cp-stat">
                <span className="cp-stat-icon">🏆</span>
                <strong>{stats.wins}</strong>
                <small>الانتصارات</small>
              </div>
              <div className="cp-stat">
                <span className="cp-stat-icon">＝</span>
                <strong>{stats.draws}</strong>
                <small>التعادلات</small>
              </div>
              <div className="cp-stat">
                <span className="cp-stat-icon">◈</span>
                <strong>{stats.losses}</strong>
                <small>الهزائم</small>
              </div>
            </div>
          </section>

          <section className="cp-section">
            <div className="cp-section-heading">
              <h2>نسبة الفوز</h2>
              <span>{winRate}%</span>
            </div>
            <div className="cp-win-track">
              <div style={{ width: `${winRate}%` }} />
            </div>
            <div className="cp-win-legend">
              <span>انتصارات {stats.wins}</span>
              <span>تعادلات {stats.draws}</span>
              <span>هزائم {stats.losses}</span>
            </div>
          </section>

          <section className="cp-streak">
            <div className="cp-streak-icon">🔥</div>
            <div>
              <strong>{stats.current_win_streak}</strong>
              <span>سلسلة الانتصارات الحالية</span>
            </div>
            <div className="cp-streak-best">
              <strong>{stats.best_win_streak}</strong>
              <span>أفضل سلسلة</span>
            </div>
          </section>
        </>
      )}

      {tab === 'stats' && (
        <section className="cp-section">
          <div className="cp-section-heading">
            <h2>إحصائيات اللاعب</h2>
            <span>ALL TIME</span>
          </div>
          <div className="cp-detail-list">
            <div><span>التقييم</span><strong>{stats.rating}</strong></div>
            <div><span>إجمالي المباريات</span><strong>{stats.games_played}</strong></div>
            <div><span>الانتصارات</span><strong>{stats.wins}</strong></div>
            <div><span>التعادلات</span><strong>{stats.draws}</strong></div>
            <div><span>الهزائم</span><strong>{stats.losses}</strong></div>
            <div><span>نسبة الفوز</span><strong>{winRate}%</strong></div>
            <div><span>السلسلة الحالية</span><strong>{stats.current_win_streak}</strong></div>
            <div><span>أفضل سلسلة</span><strong>{stats.best_win_streak}</strong></div>
          </div>
        </section>
      )}

      {tab === 'games' && (
        <section className="cp-section cp-empty-games">
          <div>◆</div>
          <h2>سجل المباريات</h2>
          <p>ستظهر مبارياتك ونتائجها هنا بعد تفعيل نظام حفظ المباريات.</p>
          <span>COMING SOON</span>
        </section>
      )}

      <section className="cp-achievements">
        <div>
          <span className="cp-achievement-icon">🏅</span>
          <div>
            <strong>الإنجازات والشارات</strong>
            <small>إنجازاتك ستظهر هنا مع تقدمك في اللعب.</small>
          </div>
        </div>
        <span className="cp-coming">قريباً</span>
      </section>

      <button className="cp-logout" onClick={logout}>تسجيل الخروج</button>

      <footer className="cp-footer">SQUARE CHESS · YOUR NEXT MOVE MATTERS</footer>
    </main>
  )
}
