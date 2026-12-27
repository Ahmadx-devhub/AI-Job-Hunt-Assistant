import { ArrowRight, Briefcase, FileText, FlaskConical, LoaderCircle, Sparkles, Zap } from 'lucide-react'
import ResumeUpload from '../components/ResumeUpload'
import AgentProgress from '../components/AgentProgress'

export default function Dashboard({ resume, savedResumes, onUpload, onSelect, inputs, setInputs, onSample, onRun, busy, uploading, events, running, mode, health, selected }) {
  const update = (key, value) => setInputs(prev => ({ ...prev, [key]: value }))
  const valid = resume && inputs.job_title.trim().length >= 2 && inputs.company.trim() && inputs.job_description.trim().length >= 30
  return <>
    <div className="page-heading"><div><div className="eyebrow"><Sparkles size={14}/> APPLICATION WORKSPACE</div><h1>Make your next move.</h1><p>Compare your resume with a role, write tailored applications, and prepare for interviews.</p></div><button className="button secondary sample-button" disabled={busy} onClick={onSample}><FlaskConical size={17}/> Try sample</button></div>
    {health?.provider === 'demo' && <div className="info-banner"><FlaskConical size={18}/><div><strong>Demo mode is active.</strong> Explore every feature with local rule-based output. Set Groq or OpenAI in backend/.env for real AI generation.</div></div>}
    <div className="workspace-grid">
      <div className="panel workspace-form">
        <ResumeUpload resume={resume} savedResumes={savedResumes} onUpload={onUpload} onSelect={onSelect} busy={busy} uploading={uploading}/>
        <div className="section-divider"/>
        <section>
          <div className="section-title"><span className="step-index">2</span><div><h2>Target job</h2><p>Give the agents the exact role and responsibilities.</p></div></div>
          <div className="form-grid"><label>Job title<input placeholder="e.g. Junior AI Engineer" value={inputs.job_title} onChange={e => update('job_title', e.target.value)} disabled={busy} maxLength={120}/></label><label>Company<input placeholder="e.g. Example Labs" value={inputs.company} onChange={e => update('company', e.target.value)} disabled={busy} maxLength={120}/></label></div>
          <label className="description-label">Job description<textarea placeholder="Paste the full job description, including required skills and responsibilities…" value={inputs.job_description} onChange={e => update('job_description', e.target.value)} disabled={busy} maxLength={20000} rows={8}/><span className="character-count">{inputs.job_description.length.toLocaleString()} / 20,000</span></label>
        </section>
        <div className="form-actions"><button type="button" className="button secondary" onClick={() => onRun('analyze')} disabled={!valid || busy || !health}><FileText size={17}/> Analyze only</button><button type="button" className="button primary" onClick={() => onRun('full')} disabled={!valid || busy || !health}>{running ? <LoaderCircle size={18} className="spin"/> : <Zap size={18}/>} {running ? 'Agents working…' : 'Analyze & tailor'} {!running && <ArrowRight size={17}/>}</button></div>
        {selected && !running && <p className="form-hint">Each new run saves an application. Use Match & drafts to regenerate an existing one.</p>}
      </div>
      <div className="workspace-aside"><AgentProgress events={events} running={running} mode={mode}/>
        <article className="aside-card"><Briefcase size={22}/><h3>One role. One workspace.</h3><p>Your match, tailored drafts, and interview practice are linked to each saved application.</p></article></div>
    </div>
  </>
}
