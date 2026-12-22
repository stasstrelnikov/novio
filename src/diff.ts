import type { FileDiff } from './data/types'

export interface DiffLine {
  kind: 'hunk' | 'ctx' | 'add' | 'del'
  text: string
  oldNo?: number
  newNo?: number
}

const cache = new WeakMap<FileDiff, DiffLine[]>()

export function parse(file: FileDiff): DiffLine[] {
  const known = cache.get(file)
  if (known) return known
  let oldNo = 0
  let newNo = 0
  const lines = file.patch.split('\n').map((raw): DiffLine => {
    const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@ ?(.*)$/.exec(raw)
    if (hunk) {
      oldNo = Number(hunk[1])
      newNo = Number(hunk[2])
      return { kind: 'hunk', text: raw }
    }
    const text = raw.slice(1)
    if (raw[0] === '+') return { kind: 'add', text, newNo: newNo++ }
    if (raw[0] === '-') return { kind: 'del', text, oldNo: oldNo++ }
    return { kind: 'ctx', text, oldNo: oldNo++, newNo: newNo++ }
  })
  cache.set(file, lines)
  return lines
}

export function count(files: FileDiff[]) {
  let add = 0
  let del = 0
  for (const line of files.flatMap(parse)) {
    if (line.kind === 'add') add++
    if (line.kind === 'del') del++
  }
  return { add, del }
}
