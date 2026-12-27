import { useRef, useState } from 'react'
import { CheckCircle2, FileText, LoaderCircle, UploadCloud, X } from 'lucide-react'

export default function ResumeUpload({ resume, savedResumes, onUpload, onSelect, busy, uploading }) {
  const input = useRef(null)
  const [drag, setDrag] = useState(false)
  function selectFile(file) { if (file && !busy) onUpload(file) }
  return <section>
    <div className="section-title"><span className="step-index">1</span><div><h2>Your resume</h2><p>Upload a text-based PDF to extract your skills.</p></div></div>
    <input ref={input} type="file" accept=".pdf,application/pdf" className="sr-only"
      onChange={event => {selectFile(event.target.files[0]); event.target.value = ''}} disabled={busy}/>
    {resume ? <div className="file-selected"><div className="file-icon"><FileText size={24}/></div><div className="min-w-0 flex-1"><strong className="truncate block">{resume.filename}</strong><small><CheckCircle2 size={14}/> {resume.characters.toLocaleString()} characters extracted</small></div>
      <button type="button" className="icon-button" aria-label="Remove selected resume" onClick={() => onSelect(null)} disabled={busy}><X size={18}/></button></div>
      : <button type="button" className={`dropzone ${drag ? 'drag-active' : ''}`} disabled={busy}
        onClick={() => input.current.click()}
        onDragOver={e => {e.preventDefault(); setDrag(true)}}
        onDragLeave={() => setDrag(false)}
        onDrop={e => {e.preventDefault(); setDrag(false); selectFile(e.dataTransfer.files[0])}}>
        {uploading ? <LoaderCircle className="spin" size={27}/> : <span className="upload-icon"><UploadCloud size={24}/></span>}
        <strong>{uploading ? 'Extracting and indexing…' : 'Click to upload or drag and drop'}</strong>
        <span>PDF only · Max 5 MB</span>
      </button>}
    {savedResumes.length > 0 && <label className="select-label"><span>Or use a saved resume</span><select disabled={busy} value={resume?.id || ''} onChange={e => onSelect(savedResumes.find(r => r.id === e.target.value) || null)}>
      <option value="">Choose a resume</option>{savedResumes.map(r => <option key={r.id} value={r.id}>{r.filename}</option>)}</select></label>}
    {resume && <details className="resume-preview"><summary>Preview extracted text</summary><pre>{resume.preview}{resume.characters > resume.preview.length ? '…' : ''}</pre></details>}
  </section>
}
