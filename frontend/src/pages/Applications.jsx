import { useState } from 'react'
import { ArrowUpRight, Briefcase, CheckCircle2, ClipboardList, Clock, FileSearch, Plus, Search, Trash2 } from 'lucide-react'

const STATUSES = ['saved', 'applied', 'interview', 'offer', 'rejected']
const STATUS_COLORS = {saved:'neutral', applied:'blue', interview:'amber', offer:'green', rejected:'red'}

export default function Applications({ applications, resumes, openApplication, updateStatus, remove, removeResume, navigate, busy }) {
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [manage, setManage] = useState(false)
  const [confirm, setConfirm] = useState(null)
  const list = applications.filter(a => (filter === 'all' || a.status === filter) && (a.job_title+' '+a.company).toLowerCase().includes(query.toLowerCase()))
  const stats = [
    ['Total applications', applications.length, ClipboardList],
    ['Applied', applications.filter(a => a.status === 'applied').length, Clock],
    ['Interview stage', applications.filter(a => a.status === 'interview').length, Briefcase],
    ['Offers', applications.filter(a => a.status === 'offer').length, CheckCircle2],
  ]
  return <>
    <div className="page-heading"><div><div className="eyebrow"><ClipboardList size={14}/> APPLICATION TRACKER</div><h1>Keep track of progress.</h1><p>View saved roles, update your status, and revisit application materials.</p></div><button className="button primary" disabled={busy} onClick={() => navigate('workspace')}><Plus size={18}/> New application</button></div>
    <div className="stats-grid">{stats.map(([label, count, Icon]) => <div className="panel stat" key={label}><span className="stat-icon"><Icon size={19}/></span><small>{label}</small><strong>{count}</strong></div>)}</div>
    <div className="panel tracker-panel"><div className="panel-heading"><div><h2>All applications</h2><p>{list.length} of {applications.length} saved roles</p></div><button className="button secondary small" onClick={() => setManage(!manage)}>{manage ? 'Hide resumes' : 'Manage resumes'}</button></div>
      <div className="filter-row"><label className="search-field"><Search size={17}/><input placeholder="Search job or company…" value={query} onChange={e => setQuery(e.target.value)}/></label><select aria-label="Filter status" value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All statuses</option>{STATUSES.map(s => <option key={s} value={s}>{s}</option>)}</select></div>
      {list.length ? <div className="table-scroll"><table><thead><tr><th>Role & company</th><th>Match</th><th>Status</th><th>Saved</th><th>Actions</th></tr></thead><tbody>{list.map(a => <tr key={a.id}>
        <td><button className="role-link" onClick={() => openApplication(a.id)}><span className="company-icon">{a.company.slice(0, 1).toUpperCase()}</span><span><strong>{a.job_title}</strong><small>{a.company}</small></span></button></td>
        <td>{a.analysis?.score != null ? <span className="table-score">{a.analysis.score}%</span> : <span className="muted">—</span>}</td>
        <td><select className={'status-select status-'+STATUS_COLORS[a.status]} aria-label={'Status for '+a.job_title} value={a.status} disabled={busy} onChange={e => updateStatus(a.id, e.target.value)}>{STATUSES.map(s => <option key={s} value={s}>{s}</option>)}</select></td>
        <td className="date-cell">{new Date(a.created_at.endsWith('Z') || a.created_at.includes('+') ? a.created_at : a.created_at+'Z').toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})}</td>
        <td><div className="flex items-center gap-1"><button className="icon-button" aria-label="Open application" title="Open application" onClick={() => openApplication(a.id)}><ArrowUpRight size={18}/></button><button className="icon-button danger" aria-label="Delete application" title="Delete application" disabled={busy} onClick={() => setConfirm({type:'application',id:a.id,label:a.job_title})}><Trash2 size={17}/></button></div></td>
      </tr>)}</tbody></table></div> : <div className="empty-state"><FileSearch size={33}/><h3>{applications.length ? 'No matching applications' : 'No applications yet'}</h3><p>{applications.length ? 'Try a different filter.' : 'Start a new application to build your tracker.'}</p></div>}
    </div>
    {manage && <div className="panel"><div className="panel-heading"><div><h2>Saved resumes</h2><p>Delete an unused resume to remove its stored text and embeddings.</p></div></div>{resumes.length ? resumes.map(r => <div className="resume-row" key={r.id}><div><strong>{r.filename}</strong><small>{r.characters} extracted characters</small></div><button className="button small secondary" disabled={busy || applications.some(a => a.resume_id === r.id)} onClick={() => setConfirm({type:'resume',id:r.id,label:r.filename})}><Trash2 size={15}/> Delete</button></div>) : <p className="muted">No saved resumes.</p>}</div>}
    {confirm && <div className="modal-backdrop" onClick={() => setConfirm(null)}><div className="modal" role="dialog" aria-modal="true" aria-label="Confirm deletion" onClick={e => e.stopPropagation()}><h2>Delete {confirm.type}?</h2><p>{confirm.label} will be removed. {confirm.type === 'application' ? 'Your saved resume remains available separately.' : 'Its extracted text and vectors are deleted.'}</p><div className="form-actions"><button className="button secondary" onClick={() => setConfirm(null)}>Cancel</button><button className="button danger-button" onClick={() => {const item=confirm; setConfirm(null); item.type==='application' ? remove(item.id) : removeResume(item.id)}}>Delete</button></div></div></div>}
  </>
}
