import { memo } from 'react'

const TOKENS =
  /(\/\/.*$|--\s.*$|#\s.*$)|('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`)|\b(import|from|export|function|return|const|let|if|else|async|await|new|type|interface|for|range|func|package|var|throw|ALTER|TABLE|ADD|COLUMN|CREATE|UNIQUE|INDEX|ON|WHERE|IS|NOT|NULL|true|false|nil|null)\b|\b(\d[\d_.]*)\b/g

/** Enough coloring to scan a diff. Not a parser. */
export const Code = memo(function Code({ text }: { text: string }) {
  const out: React.ReactNode[] = []
  let at = 0
  for (const m of text.matchAll(TOKENS)) {
    if (m.index > at) out.push(text.slice(at, m.index))
    const kind = m[1] ? 'com' : m[2] ? 'str' : m[3] ? 'key' : 'num'
    out.push(
      <span key={m.index} className={`t-${kind}`}>
        {m[0]}
      </span>,
    )
    at = m.index + m[0].length
  }
  out.push(text.slice(at))
  return <>{out}</>
})
