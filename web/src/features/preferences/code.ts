/** The code after the last child of a group: "6.1.09" gives "6.1.10"; a group with no child gives "6.1.01". */
export function nextCode(parent: string, siblings: string[]) {
  const numbered = siblings
    .map((code) => /^(.*?)(\d+)$/.exec(code))
    .filter((m): m is RegExpExecArray => !!m)
    .sort((a, b) => Number(b[2]) - Number(a[2]))
  const taken = new Set(siblings)
  if (!numbered.length) {
    let n = 1
    while (taken.has(`${parent}.${String(n).padStart(2, '0')}`)) n++
    return `${parent}.${String(n).padStart(2, '0')}`
  }
  const [, prefix, last] = numbered[0]
  return `${prefix}${String(Number(last) + 1).padStart(last.length, '0')}`
}
