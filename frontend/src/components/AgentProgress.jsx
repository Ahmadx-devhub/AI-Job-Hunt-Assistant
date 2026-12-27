import { Brain, Check, Circle, FilePenLine, LoaderCircle, Search, ShieldCheck, Sparkles } from 'lucide-react'

const steps = [
  ['retrieval', 'Evidence retrieval', 'Find relevant resume sections', Search],
  ['analyzer', 'Analyzer', 'Compare skills and requirements', Brain],
  ['writer', 'Writer', 'Tailor bullets and cover letter', FilePenLine],
  ['reviewer', 'Reviewer', 'Verify the draft against your resume', ShieldCheck],
]

export default function AgentProgress({ events, running, mode }) {
  const currentEvent = events.at(-1)
  const lastByNode = Object.fromEntries(events.filter(e => e.node).map(e => [e.node, e]))
  return <div className="panel progress-panel">
    <div className="flex items-center justify-between gap-3 mb-2"><div className="flex items-center gap-2"><span className="green-icon"><Sparkles size={17}/></span><h2>Agent workflow</h2></div><span className={`pill ${running ? 'pill-running' : 'pill-neutral'}`}>{running ? 'Running' : events.length ? 'Run activity' : 'Ready'}</span></div>
    <p className="muted text-sm mb-6">Follow each step of your LangGraph pipeline.</p>
    <div className="step-list">
      {steps.map(([id, label, description, Icon], index) => {
        const event = lastByNode[id]
        const active = running && event && !event.done && id === currentEvent?.node
        const complete = event?.done && event?.approved !== false
        const skipped = mode === 'analyze' && index > 1 && events.length > 0
        return <div className={`progress-step ${active ? 'step-active' : ''} ${complete ? 'step-complete' : ''}`} key={id}>
          <div className="step-visual"><span className="step-icon"><Icon size={20}/></span>{index < steps.length - 1 && <span className="step-line"/>}</div>
          <div className="flex-1 min-w-0"><strong>{label}</strong><p>{skipped ? 'Skipped for analysis only' : event?.message || description}</p></div>
          <span className="step-status">{active ? <LoaderCircle size={17} className="spin"/> : complete ? <Check size={18}/> : <Circle size={13}/>}</span>
        </div>
      })}
    </div>
    {events.length > 0 && <details className="event-log" open={running || undefined}><summary>Activity log ({events.length})</summary><div className="logs">{events.map((e, i) => <div key={i}><span className="log-dot"/><span>{e.message}</span>{e.revisions > 0 && <small>rev {e.revisions}</small>}</div>)}</div></details>}
    <div className="privacy-note"><ShieldCheck size={19}/><div><strong>Resume-grounded by design</strong><p>Drafts are checked against your resume. Rejected drafts are withheld after two revisions.</p></div></div>
  </div>
}
