import { Field, MoneyInput } from '@/components/kit'
import { fieldStyles } from '@/components/ui/input'
import { RISK, TEMPLATE_NAME } from './pay-data'

export function TemplateWarning() {
  return (
    <div className="mb-4 rounded-lg bg-warn-soft px-4 py-3">
      <p className="font-semibold">Payroll cannot go to the books yet</p>
      <p className="mt-1">
        The entry template “{TEMPLATE_NAME}” is missing. Load the starting data of your kind of business, or make a template with that name.
      </p>
      <p className="mt-1 flex flex-wrap gap-x-4 font-medium text-primary">
        <a href="/import">Load starting data</a>
        <a href="/templates">Open templates</a>
      </p>
    </div>
  )
}

/** The two numbers the server needs to calculate a month. */
export function PayInputs({
  base,
  onBase,
  risk,
  onRisk,
  error,
}: {
  base: number | null
  onBase: (v: number | null) => void
  risk: number
  onRisk: (v: number) => void
  error?: string
}) {
  return (
    <>
      <Field label="Base salary for people without one" error={error} hint="Numa uses the salary parts of each person. This amount is only for people who have no base salary part.">
        {(id) => <MoneyInput id={id} value={base} onChange={onBase} aria-invalid={!!error} />}
      </Field>
      <Field label="Work accident risk (BPJS)">
        {(id) => (
          <select id={id} value={risk} onChange={(e) => onRisk(Number(e.target.value))} className={fieldStyles}>
            {RISK.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        )}
      </Field>
    </>
  )
}
