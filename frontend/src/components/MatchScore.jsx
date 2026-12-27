import { CheckCircle2, CircleAlert, Target } from 'lucide-react'

export default function MatchScore({ analysis }) {
  if (!analysis) return <div className="empty-state"><Target size={34}/><h3>Analyze this application</h3><p>Run the analyzer to see which job skills are evidenced in your resume.</p></div>
  const { score, matched, missing, required_skills } = analysis
  return <div className="match-content">
    <div className="score-hero"><div className="score-ring" style={{ '--score': (score ?? 0) + '%' }}>
      <div><span>{score === null ? '—' : score + '%'}</span><small>skill alignment</small></div>
    </div><div><div className="eyebrow">RESUME MATCH</div><h2>{score === null ? 'No score available' : score >= 80 ? 'Strong skill alignment' : score >= 50 ? 'Room to improve' : 'Explore the skill gaps'}</h2>
      <p>{analysis.summary}</p><div className="score-counts"><span><strong>{matched.length}</strong> matched</span><span><strong>{missing.length}</strong> missing</span><span><strong>{required_skills.length}</strong> identified</span></div></div></div>
    <div className="skills-grid">
      <section className="panel"><h3 className="skill-title"><CheckCircle2 size={20} className="text-green-700"/> Verified skills <span className="count">{matched.length}</span></h3><p className="muted text-sm">Based on literal resume evidence.</p>
      <div className="skill-list">{matched.length ? matched.map((s, i) => <details className="skill-evidence" key={i}><summary><CheckCircle2 size={16}/>{s.skill}<span>Evidence</span></summary><blockquote>{s.evidence}</blockquote></details>) : <p className="empty-copy">No verified skills found.</p>}</div></section>
      <section className="panel"><h3 className="skill-title"><CircleAlert size={20} className="text-amber-600"/> Missing evidence <span className="count">{missing.length}</span></h3><p className="muted text-sm">Skills to verify or learn, not add without experience.</p><div className="missing-list">{missing.length ? missing.map(s => <span key={s} className="missing-chip"><CircleAlert size={14}/>{s}</span>) : <p className="empty-copy">No missing identified terms.</p>}</div></section>
    </div>
    <p className="footnote">Score = verified skill mentions ÷ identified job skills. This is not an ATS or hiring probability score.</p>
  </div>
}
