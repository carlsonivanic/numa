// Small helpers of the server kit (docs/numa/tools/KIT.md). Pages still work when this file fails.
(function () {
    'use strict'
    const root = document.documentElement
    const each = (scope, selector, fn) => {
        if (scope.matches && scope.matches(selector)) fn(scope)
        scope.querySelectorAll(selector).forEach(fn)
    }

    // ---- Period control: one select that fills the date fields ----
    function initPeriod(box) {
        const select = box.querySelector('[data-period-select]')
        const dates = [...box.querySelectorAll('[data-period-custom] input[type="date"]')]
        const asOf = dates.length === 1
        const filled = dates.some(d => d.value)
        const match = [...select.options].find(o => o.dataset.end &&
            (asOf ? o.dataset.end === dates[0].value : o.dataset.start === dates[0].value && o.dataset.end === dates[1].value))
        const none = select.querySelector('option[value=""]')
        if (match) select.value = match.value
        else if (filled) select.value = 'custom'
        else select.value = ''
        if (match || filled) none.remove()
        box.querySelector('[data-period-custom]').toggleAttribute('data-open', select.value === 'custom')
    }

    function choosePeriod(select) {
        const box = select.closest('[data-period]')
        const custom = box.querySelector('[data-period-custom]')
        const option = select.selectedOptions[0]
        custom.toggleAttribute('data-open', select.value === 'custom')
        if (!option.dataset.end) return
        const dates = [...custom.querySelectorAll('input[type="date"]')]
        if (dates.length === 1) dates[0].value = option.dataset.end
        else {
            dates[0].value = option.dataset.start
            dates[1].value = option.dataset.end
        }
        select.form.requestSubmit()
    }

    // ---- Money input: shows 1.234.567, submits 1234567 ----
    const plain = text => {
        const negative = /^\s*[-−]/.test(text)
        const parts = text.replace(/[^\d,]/g, '').split(',')
        const whole = parts[0].replace(/^0+(?=\d)/, '')
        const fraction = parts.length > 1 ? '.' + parts[1] : ''
        return whole || fraction ? (negative ? '-' : '') + (whole || '0') + fraction : ''
    }
    const shown = value => {
        if (!value) return ''
        const [whole, fraction] = value.split('.')
        return whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (fraction !== undefined ? ',' + fraction : '')
    }
    function initMoney(input) {
        if (input.dataset.moneyReady || !input.name) return
        input.dataset.moneyReady = '1'
        const hidden = document.createElement('input')
        hidden.type = 'hidden'
        hidden.name = input.name
        hidden.value = input.value.replace(/\.0+$/, '')
        input.removeAttribute('name')
        input.type = 'text'
        input.inputMode = 'decimal'
        input.value = shown(hidden.value)
        input.after(hidden)
        input.addEventListener('input', () => {
            const before = input.value.slice(0, input.selectionStart).replace(/[^\d,-]/g, '').length
            hidden.value = plain(input.value)
            input.value = shown(hidden.value)
            let at = 0
            for (let seen = 0; at < input.value.length && seen < before; at++) {
                if (/[\d,-]/.test(input.value[at])) seen++
            }
            input.setSelectionRange(at, at)
        })
        // Rewriting the value while typing can stop the browser's own change event: send it on blur if it did not come.
        let sent = hidden.value
        input.addEventListener('change', () => { sent = hidden.value })
        input.addEventListener('blur', () => {
            if (sent !== hidden.value) input.dispatchEvent(new Event('change', { bubbles: true }))
        })
    }

    // ---- Edge fade of tabs and wide tables ----
    function fade(el) {
        const measure = () => el.toggleAttribute('data-more', el.scrollWidth - el.clientWidth - el.scrollLeft > 4)
        el.addEventListener('scroll', measure, { passive: true })
        new ResizeObserver(measure).observe(el)
        const active = el.querySelector('[aria-current="page"]')
        if (active && el.classList.contains('n-tabs')) {
            el.scrollLeft = Math.max(0, active.offsetLeft - el.offsetLeft + active.offsetWidth - el.clientWidth)
        }
    }

    function init(scope) {
        each(scope, '[data-period]', initPeriod)
        each(scope, 'input[data-money]', initMoney)
        each(scope, '.n-tabs, .n-scroll', fade)
    }
    init(document)
    document.addEventListener('htmx:load', e => e.detail.elt !== document.body && init(e.detail.elt))

    // ---- Changes apply at once ----
    document.addEventListener('change', e => {
        const el = e.target
        if (el.matches('[data-period-select]')) choosePeriod(el)
        else if (el.matches('[data-autosubmit]') && el.form) el.form.requestSubmit()
    })

    // ---- Menus, stepper, sidebar, print ----
    const openMenus = () => document.querySelectorAll('details.n-menu[open]')
    document.addEventListener('click', e => {
        openMenus().forEach(menu => {
            if (!menu.contains(e.target) || e.target.closest('.n-menu-item')) menu.open = false
        })
        const step = e.target.closest('[data-step]')
        if (step) {
            const select = step.closest('.n-stepper').querySelector('select')
            const next = select.selectedIndex + Number(step.dataset.step)
            if (next >= 0 && next < select.options.length) {
                select.selectedIndex = next
                select.dispatchEvent(new Event('change', { bubbles: true }))
            }
        }
        if (e.target.closest('[data-sidebar-toggle]')) {
            const collapsed = root.dataset.sidebar !== 'collapsed'
            if (collapsed) root.dataset.sidebar = 'collapsed'
            else delete root.dataset.sidebar
            localStorage.setItem('numa-sidebar', collapsed ? 'collapsed' : 'open')
        }
        if (e.target.closest('[data-print]')) window.print()
    })
    document.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return
        openMenus().forEach(menu => {
            menu.open = false
            menu.querySelector('summary').focus()
        })
    })

    // ---- Phone bar shows the title after the large one scrolls away ----
    const bar = document.querySelector('[data-mobilebar]')
    const header = document.querySelector('.n-header h1')
    if (bar && header) {
        new IntersectionObserver(([entry]) => bar.toggleAttribute('data-collapsed', !entry.isIntersecting),
            { rootMargin: '-48px 0px 0px 0px' }).observe(header)
    }

    // ---- Confirm: data-confirm="Title" data-confirm-text="What happens" data-confirm-label="Delete" ----
    const dialog = document.getElementById('n-confirm')
    let proceed = null
    function ask(source, then) {
        proceed = then
        dialog.querySelector('[data-confirm-title]').textContent = source.dataset.confirm
        dialog.querySelector('[data-confirm-body]').textContent = source.dataset.confirmText || ''
        const ok = dialog.querySelector('[data-confirm-ok]')
        ok.textContent = source.dataset.confirmLabel || 'Confirm'
        ok.className = 'n-btn ' + (source.dataset.confirmTone === 'primary' ? 'n-btn-primary' : 'n-btn-danger')
        dialog.returnValue = ''
        dialog.showModal()
    }
    if (dialog) {
        dialog.addEventListener('close', () => {
            const then = proceed
            proceed = null
            if (dialog.returnValue === 'ok' && then) then()
        })
        // htmx elements ask here only. The other handlers skip them.
        const HTMX = '[hx-post], [hx-get], [hx-put], [hx-delete], [hx-patch]'
        document.addEventListener('htmx:confirm', e => {
            const elt = e.detail.elt
            if (!elt.dataset.confirm) return
            e.preventDefault()
            ask(elt, () => e.detail.issueRequest(true))
        })
        // Normal forms. Capture phase: it stops submit-once and Alpine before the answer.
        document.addEventListener('submit', e => {
            const form = e.target
            if (form.matches(HTMX)) return
            const source = e.submitter && e.submitter.dataset.confirm ? e.submitter : form.dataset.confirm ? form : null
            if (!source) return
            if (form.dataset.confirmed) {
                delete form.dataset.confirmed
                return
            }
            e.preventDefault()
            e.stopPropagation()
            const submitter = e.submitter
            ask(source, () => {
                form.dataset.confirmed = '1'
                form.requestSubmit(submitter)
            })
        }, true)
        // Buttons with their own script. Capture phase: the script runs after the answer.
        document.addEventListener('click', e => {
            const button = e.target.closest('button[type=button][data-confirm]')
            if (!button || button.matches(HTMX)) return
            if (button.dataset.confirmed) {
                delete button.dataset.confirmed
                return
            }
            e.preventDefault()
            e.stopPropagation()
            ask(button, () => {
                button.dataset.confirmed = '1'
                button.click()
            })
        }, true)
        document.addEventListener('click', e => {
            const link = e.target.closest('a[data-confirm]')
            if (!link) return
            e.preventDefault()
            ask(link, () => window.location.assign(link.href))
        })
    }
})()
