import { ArrowUpRight, BriefcaseBusiness, ClipboardList, FileSearch, LayoutGrid, Menu, MessageCircle, Sparkles, X } from 'lucide-react'

const links = [
  ['workspace', 'New application', LayoutGrid],
  ['results', 'Match & drafts', FileSearch],
  ['interview', 'Interview practice', MessageCircle],
  ['applications', 'Application tracker', ClipboardList],
]

export default function Navbar({ page, navigate, mobileOpen, setMobileOpen, health, count }) {
  return <>
    {mobileOpen && <button className="mobile-overlay" aria-label="Close menu" onClick={() => setMobileOpen(false)} />}
    <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
      <button className="brand" onClick={() => navigate('workspace')}>
        <span className="brand-icon"><BriefcaseBusiness size={21} strokeWidth={2.5}/><span /></span>
        <span><strong>huntwise<span className="brand-dot">.</span></strong><small>AI career workspace</small></span>
      </button>
      <button className="mobile-close icon-button" aria-label="Close menu" onClick={() => setMobileOpen(false)}><X /></button>
      <div className="nav-caption">WORKSPACE</div>
      <nav>
        {links.map(([id, label, Icon]) => <button key={id} onClick={() => navigate(id)} className={`nav-link ${page === id ? 'active' : ''}`}>
          <Icon size={19}/><span>{label}</span>{id === 'applications' && count > 0 && <span className="nav-count">{count}</span>}
        </button>)}
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-note"><Sparkles size={19}/><strong>Built around your experience.</strong><p>Tailored applications, checked against your resume.</p></div>
        <a className="nav-link docs-link" href={(import.meta.env.VITE_API_URL || "http://127.0.0.1:8000").replace(/\/$/, "") + "/docs"} target="_blank" rel="noreferrer"><span>API documentation</span><ArrowUpRight size={16}/></a>
        <div className="local-account"><div className="avatar">H</div><div><strong>Local workspace</strong><small>{health?.provider === 'demo' ? 'Demo mode' : health ? health.provider + ' mode' : 'Backend offline'}</small></div></div>
      </div>
    </aside>
  </>
}

export function Topbar({ title, health, onMenu }) {
  return <header className="topbar"><div className="flex items-center gap-3"><button className="icon-button menu-toggle" aria-label="Open menu" onClick={onMenu}><Menu size={21}/></button><span className="topbar-title">{title}</span></div>
    <div className="health"><span className={`status-dot ${health ? 'online' : 'offline'}`}/><span>{health ? (health.provider === 'demo' ? 'Demo mode' : health.provider.toUpperCase() + ' mode') : 'Backend offline'}</span></div>
  </header>
}
