import { useState } from 'react'
import { ArrowLeft, ArrowRight, Check, ClipboardCopy, Download, FileText, LoaderCircle, RefreshCw, ShieldAlert, ShieldCheck, Target } from 'lucide-react'
import MatchScore from '../components/MatchScore'
import AgentProgress from '../components/AgentProgress'

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState(false)
  async function copy() {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500) }
    catch { setError(true); setTimeout(() => setError(false), 1800) }
  }
  return <button className="button small secondary" onClick={copy}>{copied ? <Check size={15}/> : <ClipboardCopy size={15}/>} {copied ? 'Copied' : error ? 'Copy unavailable' : 'Copy'}</button>
}
function download(text, name) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
  const a = document.createElement('a'); a.href = url; a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

export default function ResumeAnalysis({ selected, navigate, onRunExisting, running, events, mode, busy }) {
  const [tab, setTab] = useState('match')
  if (!selected) return <div className="panel empty-state large"><Target size={42}/><h2>No application selected</h2><p>Create a new application or open one from the tracker to view results.</p><button className="button primary" onClick={() => navigate('workspace')}>New application <ArrowRight size={17}/></button><button className="button secondary" onClick={() => navigate('applications')}>Open tracker</button></div>
  const { analysis, draft, review } = selected
  return <>
    <div className="page-heading"><div><button className="text-button" onClick={() => navigate('applications')}><ArrowLeft size={16}/> Application tracker</button><h1>{selected.job_title}</h1><p>{selected.company} <span className="dot-separator"/> Match analysis & tailored documents</p></div>
      <button className="button primary" disabled={busy} onClick={() => onRunExisting(selected.id, 'full')}>{running ? <LoaderCircle className="spin" size={17}/> : <RefreshCw size={17}/>} {running ? 'Working…' : draft ? 'Regenerate drafts' : 'Generate drafts'}</button></div>
    {running && <div className="mb-5"><AgentProgress events={events} running={running} mode={mode}/></div>}
    {review && <div className={`info-banner ${review.approved ? 'success-banner' : 'warning-banner'}`}>{review.approved ? <ShieldCheck size={20}/> : <ShieldAlert size={20}/>}<div><strong>{review.approved ? 'Reviewer approved the draft' : 'Draft withheld for manual review'}</strong> · {review.revisions} revision{review.revisions === 1 ? '' : 's'}{!review.approved && <ul className="list-disc pl-5 mt-2">{review.issues.map((x, i) => <li key={i}>{x}</li>)}</ul>}</div></div>}
    <div className="tabs" role="tablist">{[['match','Match overview'], ['bullets','Resume bullets'], ['letter','Cover letter']].map(([key, label]) => <button role="tab" aria-selected={tab === key} className={tab === key ? 'tab active-tab' : 'tab'} key={key} onClick={() => setTab(key)}>{label}</button>)}</div>
    {tab === 'match' ? <MatchScore analysis={analysis}/> : !draft ? <div className="panel empty-state"><FileText size={32}/><h3>No approved draft yet</h3><p>Run the full workflow to generate grounded content.</p><button className="button primary" disabled={busy} onClick={() => onRunExisting(selected.id, 'full')}>Generate draft</button></div> : tab === 'bullets' ?
      <div className="panel"><div className="panel-heading"><div><h2>Tailored resume bullets</h2><p>Compare original resume evidence with each suggested rewrite.</p></div><CopyButton text={draft.bullets.map(b => '- '+b.rewritten).join('\n')}/></div>{draft.bullets.map((bullet, i) => <article className="bullet-pair" key={i}><div><span className="label-caps">ORIGINAL</span><p>{bullet.original}</p></div><div className="rewritten"><div className="flex items-center justify-between gap-2"><span className="label-caps">TAILORED</span><CopyButton text={bullet.rewritten}/></div><p>{bullet.rewritten}</p></div></article>)}</div> :
      <div className="panel"><div className="panel-heading"><div><h2>Cover letter</h2><p>A starting draft — review it before applying.</p></div><div className="flex gap-2 flex-wrap"><CopyButton text={draft.cover_letter}/><button className="button small secondary" onClick={() => download(draft.cover_letter, 'cover-letter.txt')}><Download size={16}/> Download</button></div></div><pre className="letter-text">{draft.cover_letter}</pre><details className="resume-preview"><summary>Resume evidence used in this letter</summary>{draft.cover_letter_evidence.map((e, i) => <blockquote key={i}>{e}</blockquote>)}</details></div>}
    {!running && <div className="next-action"><div><h3>Ready to practice your interview?</h3><p>Get role-specific questions and feedback.</p></div><button className="button secondary" onClick={() => navigate('interview')}>Interview practice <ArrowRight size={17}/></button></div>}
  </>
}
