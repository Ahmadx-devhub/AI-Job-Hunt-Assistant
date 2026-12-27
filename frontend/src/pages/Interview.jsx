import { useState } from 'react'
import { ArrowLeft, ArrowRight, Brain, CheckCircle2, LoaderCircle, MessageCircle, Sparkles } from 'lucide-react'
import { api } from '../services/api'

export default function Interview({ selected, applications, selectApplication, navigate, health }) {
  const [questions, setQuestions] = useState([])
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState({})
  const [feedbacks, setFeedbacks] = useState({})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const question = questions[index]
  const answer = answers[index] || ''
  const feedback = feedbacks[index]
  const reset = () => { setQuestions([]); setIndex(0); setAnswers({}); setFeedbacks({}); setError('') }
  async function generate() {
    setLoading(true); reset()
    try { setQuestions((await api.questions(selected.id)).questions) }
    catch (e) { setError(e.message) }
    finally { setLoading(false) }
  }
  async function submit() {
    setLoading(true); setError('')
    try {
      const result = await api.feedback({ application_id: selected.id, question, answer })
      setFeedbacks(prev => ({ ...prev, [index]: result }))
    } catch (e) { setError(e.message) }
    finally { setLoading(false) }
  }
  return <>
    <div className="page-heading"><div><div className="eyebrow"><MessageCircle size={14}/> INTERVIEW COACH</div><h1>Practice with purpose.</h1><p>Answer role-specific questions and get constructive coaching.</p></div></div>
    <div className="panel interview-setup"><label>Choose an application<select value={selected?.id || ''} onChange={e => { reset(); selectApplication(e.target.value) }} disabled={loading}><option value="">Select a saved application</option>{applications.map(a => <option value={a.id} key={a.id}>{a.job_title} · {a.company}</option>)}</select></label><button className="button primary" onClick={generate} disabled={!selected || loading}>{loading && !questions.length ? <LoaderCircle size={17} className="spin"/> : <Sparkles size={17}/>} {questions.length ? 'New questions' : 'Generate questions'}</button></div>
    {health?.provider === 'demo' && <div className="info-banner">Demo feedback scores answer length and structure, not technical correctness. Configure an LLM provider for real coaching.</div>}
    {error && <div className="error-banner" role="alert">{error}</div>}
    {!question ? <div className="panel empty-state large"><div className="feature-icon"><Brain size={32}/></div><h2>{loading ? 'Preparing your questions…' : 'Your practice session starts here'}</h2><p>{selected ? 'Generate questions based on the selected application.' : 'Choose or create an application first.'}</p>{!applications.length && <button className="button primary" onClick={() => navigate('workspace')}>New application</button>}</div> :
      <div className="interview-grid"><div className="panel"><div className="question-nav"><span className="eyebrow">QUESTION {index + 1} OF {questions.length}</span><span className="muted text-sm">{Object.keys(feedbacks).length} reviewed</span></div><div className="progress-track"><div style={{ width: (index + 1) / questions.length * 100 + '%' }}/></div><h2 className="question-text">{question}</h2><label>Your answer<textarea rows={8} placeholder="Explain your approach with an example from your experience…" value={answer} disabled={loading} maxLength={5000} onChange={e => {setAnswers(prev => ({ ...prev, [index]: e.target.value })); setFeedbacks(prev => { const next = {...prev}; delete next[index]; return next })}}/></label><button className="button primary w-full justify-center mt-4" disabled={answer.trim().length < 5 || loading} onClick={submit}>{loading ? <LoaderCircle size={17} className="spin"/> : <Sparkles size={17}/>} Get feedback</button><div className="question-controls"><button className="button secondary small" disabled={index === 0 || loading} onClick={() => setIndex(i => i - 1)}><ArrowLeft size={16}/> Previous</button><button className="button secondary small" disabled={index === questions.length - 1 || loading} onClick={() => setIndex(i => i + 1)}>Next <ArrowRight size={16}/></button></div></div>
      <div className="panel feedback-panel">{feedback ? <><div className="flex justify-between items-center gap-3"><h2>Answer feedback</h2><span className="feedback-score">{feedback.score}<small>/100</small></span></div><div className="progress-track"><div style={{width: feedback.score + '%'}}/></div><h3><CheckCircle2 size={17}/> Strengths</h3><ul>{feedback.strengths.map((s, i) => <li key={i}>{s}</li>)}</ul><h3>Areas to improve</h3><ul>{feedback.improvements.map((s, i) => <li key={i}>{s}</li>)}</ul><div className="guidance"><strong>Answer guidance</strong><p>{feedback.sample_answer_guidance}</p></div></> : <div className="empty-state"><MessageCircle size={34}/><h3>Feedback appears here</h3><p>Submit your answer to get a score and suggestions.</p></div>}</div></div>}
  </>
}
