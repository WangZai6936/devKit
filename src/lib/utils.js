import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs) {
  return twMerge(clsx(inputs))
}

export function escHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function debounce(fn, ms) {
  let t
  const wrapped = (...args) => {
    clearTimeout(t)
    t = setTimeout(() => fn(...args), ms)
  }
  wrapped.cancel = () => clearTimeout(t)
  return wrapped
}

export function copy(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(text).catch(() => _copyFallback(text))
  }
  _copyFallback(text)
  return Promise.resolve()
}

function _copyFallback(text) {
  const ta = document.createElement('textarea')
  ta.value = text
  ta.style.cssText = 'position:fixed;opacity:0'
  document.body.appendChild(ta)
  ta.select()
  try { document.execCommand('copy') } catch (e) {}
  document.body.removeChild(ta)
}

export function download(filename, text) {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  document.body.appendChild(a)
  a.click()
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove() }, 500)
}

export function highlightSQL(src) {
  let s = escHtml(src)
  const tokens = []
  s = s.replace(/-- [^\n]*/g, (m) => { tokens.push(m); return '\x02C' + (tokens.length - 1) + '\x03'; })
  s = s.replace(/&#39;(?:[^&]|&(?!#39;)|&#39;&#39;)*&#39;/g, (m) => { tokens.push(m); return '\x02S' + (tokens.length - 1) + '\x03'; })
  s = s.replace(/\b(CREATE|TABLE|DROP|IF|EXISTS|INSERT|INTO|VALUES|UPDATE|SET|WHERE|DELETE|FROM|NOT|NULL|BEGIN|TRANSACTION|COMMIT|ROLLBACK|START|EXECUTE|IMMEDIATE|EXCEPTION|WHEN|OTHERS|THEN|RAISE|OBJECT_ID|TRUE|FALSE)\b/g,
    '<span class="sql-kw">$1</span>')
  s = s.replace(/(?<![\w>\x02])(-?\d+(?:\.\d+)?)(?![\w<\x03])/g, '<span class="sql-num">$1</span>')
  s = s.replace(/\x02C(\d+)\x03/g, (_, i) => '<span class="sql-cmt">' + tokens[Number(i)] + '</span>')
  s = s.replace(/\x02S(\d+)\x03/g, (_, i) => '<span class="sql-str">' + tokens[Number(i)] + '</span>')
  return s
}
