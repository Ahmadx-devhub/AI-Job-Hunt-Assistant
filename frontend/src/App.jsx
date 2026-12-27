import { useEffect, useState } from 'react'
import { AlertCircle, CheckCircle2, LoaderCircle, X } from 'lucide-react'
import Navbar, { Topbar } from './components/Navbar'
import Dashboard from './pages/Dashboard'
import ResumeAnalysis from './pages/ResumeAnalysis'
import Interview from './pages/Interview'
import Applications from './pages/Applications'
import { api, streamWorkflow } from './services/api'

const EMPTY = { job_title: '', company: '', job_description: '' }
const titles = { workspace: 'New application', results: 'Match & drafts', interview: 'Interview practice', applications: 'Application tracker' }

export default function App() {
  const [page, setPage] = useState('workspace')
  const [health, setHealth] = useState(null)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [applications, setApplications] = useState([])
  const [resumes, setResumes] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [resume, setResume] = useState(null)
  const [inputs, setInputs] = useState(EMPTY)
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [running, setRunning] = useState(false)
  const [mode, setMode] = useState('full')
  const [events, setEvents] = useState([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const selected = applications.find(a => a.id === selectedId)
  const navigate = p => { setPage(p); setMobileOpen(false); window.scrollTo(0,0) }
  async function refresh() {
    try {
      const status = await api.health()
      setHealth(status)
      const [apps, files] = await Promise.all([api.list(), api.listResumes()])
      setApplications(apps); setResumes(files); setError('')
    } catch (e) { setHealth(null); setError('Cannot connect to FastAPI. Start the backend on port 8000, then retry.') }
  }
  useEffect(() => { refresh() }, [])
  useEffect(() => { if (!notice) return; const t = setTimeout(() => setNotice(''), 4500); return () => clearTimeout(t) }, [notice])
  function saveLocal(app) {
    setApplications(prev => [app, ...prev.filter(a => a.id !== app.id)])
    setSelectedId(app.id)
  }
  async function upload(file) {
    if (!file.name.toLowerCase().endsWith('.pdf') || file.size > 5 * 1024 * 1024) {
      setError('Select a PDF that is 5 MB or smaller.'); return
    }
    setBusy(true); setUploading(true); setError('')
    try {
      const result = await api.upload(file)
      setResume(result); setResumes(prev => [result, ...prev]); setNotice('Resume uploaded and indexed.')
    } catch (e) { setError(e.message) }
    finally { setBusy(false); setUploading(false) }
  }
  async function sample() {
    setBusy(true); setError('')
    try {
      const result = await api.sample()
      setResume(result.resume); setResumes(prev => [result.resume, ...prev])
      setInputs({job_title: result.job_title, company: result.company, job_description: result.job_description})
      setNotice('Fictional sample loaded. Run the agents to see the results.')
    } catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  async function run(id, runMode) {
    setRunning(true); setMode(runMode); setEvents([])
    try {
      const result = await streamWorkflow(id, runMode, event => {
        if (event.type === 'progress') setEvents(prev => [...prev, event])
      })
      saveLocal(result); navigate('results'); setNotice(result.review?.approved === false ? 'Analysis complete; draft needs manual review.' : 'Application results saved.')
    } finally { setRunning(false) }
  }
  async function createAndRun(runMode) {
    if (!resume || busy) return
    setBusy(true); setError('')
    try {
      const app = await api.create({resume_id: resume.id, ...inputs})
      saveLocal(app)
      await run(app.id, runMode)
    } catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  async function runExisting(id, runMode) {
    if (busy) return
    setBusy(true); setError('')
    try { await run(id, runMode) }
    catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  async function updateStatus(id, status) {
    setBusy(true); setError('')
    try {
      const app = await api.update(id,status)
      setApplications(prev => prev.map(a => a.id === id ? app : a))
      setNotice('Application status updated.')
    } catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  async function remove(id) {
    setBusy(true); setError('')
    try { await api.remove(id); setApplications(prev => prev.filter(a => a.id !== id)); if (selectedId === id) setSelectedId(''); setNotice('Application deleted.') }
    catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  async function removeResume(id) {
    setBusy(true); setError('')
    try { await api.deleteResume(id); setResumes(prev => prev.filter(r => r.id !== id)); if (resume?.id === id) setResume(null); setNotice('Resume deleted.') }
    catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  return <div className="app-shell">
    <Navbar page={page} navigate={navigate} mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} health={health} count={applications.length}/>
    <main className="main-area"><Topbar title={titles[page]} health={health} onMenu={() => setMobileOpen(true)}/>
      <div className="page-content">
        {error && <div className="error-banner" role="alert"><AlertCircle size={20}/><div className="flex-1">{error}{!health && <button className="text-button ml-2" onClick={refresh}>Retry connection</button>}</div><button className="icon-button" aria-label="Dismiss error" onClick={() => setError('')}><X size={16}/></button></div>}
        {page === 'workspace' && <Dashboard resume={resume} savedResumes={resumes} onUpload={upload} onSelect={setResume} inputs={inputs} setInputs={setInputs} onSample={sample} onRun={createAndRun} busy={busy} uploading={uploading} events={events} running={running} mode={mode} health={health} selected={selected}/>}
        {page === 'results' && <ResumeAnalysis key={selectedId} selected={selected} navigate={navigate} onRunExisting={runExisting} running={running} events={events} mode={mode} busy={busy}/>}
        {page === 'interview' && <Interview selected={selected} applications={applications} selectApplication={setSelectedId} navigate={navigate} health={health}/>}
        {page === 'applications' && <Applications applications={applications} resumes={resumes} openApplication={id => {setSelectedId(id); navigate('results')}} updateStatus={updateStatus} remove={remove} removeResume={removeResume} navigate={navigate} busy={busy}/>}
      </div>
      <footer className="footer"><span>Huntwise · Your career, your experience.</span><span>Local learning project</span></footer>
    </main>
    {notice && <div className="toast" role="status"><CheckCircle2 size={20}/>{notice}<button className="icon-button" aria-label="Dismiss notification" onClick={() => setNotice('')}><X size={16}/></button></div>}
    {running && page !== 'workspace' && page !== 'results' && <div className="running-toast" role="status"><LoaderCircle size={18} className="spin"/> Agents are working…</div>}
  </div>
}
