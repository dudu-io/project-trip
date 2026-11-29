// ─────────────────────────────────────────────────────────────
// components/TopBar.jsx — 모든 화면 위에 붙는 상단바 (로고 · 메뉴 · 로그인)
//
// 쓰는 곳: App.jsx
// ─────────────────────────────────────────────────────────────

import balgilLogoMark from '../assets/balgil-logo-mark.webp'

const NAV_ITEMS = [
  { screen: 'home', label: '홈' },
  { screen: 'destinations', label: '목적지' },
  { screen: 'course', label: '여행 코스' },
  { screen: 'mytrips', label: '내 여행' },
  { screen: 'community', label: '커뮤니티' },
]

// onNavigate(screen): 메뉴를 눌렀을 때. 홈·목적지는 슬라이드로, 나머지는 바로 넘어가는 식의
// 전환 방식은 App.jsx 가 정한다.
export default function TopBar({ screen, user, onNavigate, onToggleLogin, onSignOut }) {
  return (
    <nav className="topbar">
      <button className="brand" type="button" onClick={() => onNavigate('home')} aria-label="홈으로 이동">
        <img src={balgilLogoMark} alt="" aria-hidden="true" className="brand-logo" />
        <span>발길따라</span>
      </button>
      <div className="nav-links">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.screen}
            className={screen === item.screen ? 'active' : ''}
            type="button"
            onClick={() => onNavigate(item.screen)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="top-actions">
        {user && <span className="user-email">{user.email || user.name}</span>}
        {user ? (
          <button className="auth-button" type="button" onClick={onSignOut}>로그아웃</button>
        ) : (
          <button className="auth-button" type="button" onClick={onToggleLogin}>
            로그인
          </button>
        )}
      </div>
    </nav>
  )
}
