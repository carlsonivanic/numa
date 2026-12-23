// System pages: copy buttons (data-copy) and closing the audit log filters after Apply.
(function () {
    'use strict'
    document.addEventListener('click', e => {
        const button = e.target.closest('[data-copy]')
        if (!button) return
        navigator.clipboard.writeText(button.dataset.copy).then(() => {
            button.textContent = 'Copied'
            setTimeout(() => { button.textContent = 'Copy' }, 2000)
        })
    })
    document.addEventListener('htmx:beforeRequest', e => {
        if (e.detail.elt.id === 'filter-form') e.detail.elt.querySelectorAll('details[open]').forEach(menu => { menu.open = false })
    })
})()
