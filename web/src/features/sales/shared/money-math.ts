/** Totals of document lines, rounded per line like the server does. */
export function totals(lines: { quantity: number; unitPrice: number; taxRate: number }[]) {
  let subtotal = 0
  let tax = 0
  for (const line of lines) {
    const amount = Math.round(line.quantity * line.unitPrice)
    subtotal += amount
    tax += Math.round((amount * line.taxRate) / 100)
  }
  return { subtotal, tax, total: subtotal + tax }
}

/** "1,5" and "1.5" are one and a half. Returns NaN for anything else. */
export function parseQuantity(text: string) {
  const clean = text.trim().replace(',', '.')
  return /^\d+(\.\d{1,2})?$/.test(clean) ? Number(clean) : NaN
}

/** One sentence that says what a payment does. */
export function paymentSentence(p: {
  kind: 'invoice' | 'bill'
  amount: number
  withheld: number
  balance: number
  account?: string
  inBooks: boolean
  money: (n: number) => string
}) {
  const { amount, withheld, balance, account, money } = p
  const left = balance - amount
  const state = left <= 0 ? `The ${p.kind} is then paid.` : `${money(left)} is still open.`
  if (p.inBooks) return `Numa marks ${money(amount)} as paid and makes no book entry. ${state}`
  const where = account ?? 'the account you choose'
  const cash = amount - withheld
  const move = p.kind === 'invoice' ? `${money(cash)} goes into ${where}.` : `${money(cash)} goes out of ${where}.`
  const tax = withheld > 0 ? ` ${money(withheld)} is kept as tax withheld.` : ''
  return `${move}${tax} ${state}`
}
