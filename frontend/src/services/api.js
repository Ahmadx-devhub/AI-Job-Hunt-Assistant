// Browser-to-FastAPI communication lives in one small module.
const BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '')

async function errorText(response) {
  const info = await response.json().catch(() => ({}))
  if (typeof info.detail === 'string') return info.detail
  if (Array.isArray(info.detail)) return info.detail.map(x => x.msg).join('; ')
  return `Request failed (${response.status}).`
}

async function request(path, method = 'GET', body) {
  const options = { method }
  if (body instanceof FormData) options.body = body
  else if (body !== undefined) {
    options.headers = { 'Content-Type': 'application/json' }
    options.body = JSON.stringify(body)
  }
  const response = await fetch(BASE + path, options)
  if (!response.ok) throw new Error(await errorText(response))
  return response.status === 204 ? null : response.json()
}

export const api = {
  health: () => request('/health'),
  listResumes: () => request('/resume'),
  upload: file => {
    const form = new FormData()
    form.append('file', file)
    return request('/resume/upload', 'POST', form)
  },
  deleteResume: id => request('/resume/' + id, 'DELETE'),
  sample: () => request('/applications/sample', 'POST'),
  create: data => request('/applications', 'POST', data),
  list: () => request('/applications'),
  get: id => request('/applications/' + id),
  update: (id, status) => request('/applications/' + id, 'PATCH', { status }),
  remove: id => request('/applications/' + id, 'DELETE'),
  questions: application_id => request('/interview/generate', 'POST', { application_id }),
  feedback: data => request('/interview/feedback', 'POST', data),
}

// fetch is used instead of EventSource so the SSE action can be a POST.
// A chunk can contain partial events, so buffer until the blank-line delimiter.
export async function streamWorkflow(id, mode, onEvent) {
  const response = await fetch(BASE + `/applications/${id}/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    body: JSON.stringify({ mode }),
  })
  if (!response.ok) throw new Error(await errorText(response))
  if (!response.body) throw new Error('Streaming is not supported by this browser.')
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = '', result = null
  function handle(message) {
    const line = message.split('\n').find(x => x.startsWith('data: '))
    if (!line) return
    const event = JSON.parse(line.slice(6))
    onEvent(event)
    if (event.type === 'error') throw new Error(event.message)
    if (event.type === 'result') result = event.application
  }
  try {
    while (true) {
      const { value, done } = await reader.read()
      buffer += decoder.decode(value || new Uint8Array(), { stream: !done })
      const events = buffer.split('\n\n')
      buffer = events.pop()
      events.forEach(handle)
      if (done) break
    }
    if (buffer.trim()) handle(buffer)
    if (!result) throw new Error('The agent stream ended before results arrived.')
    return result
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}
