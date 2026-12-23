// Hidden amounts, the same choice as web/src/lib/privacy.ts. Not deferred: it covers amounts before the first paint.
(function () {
    'use strict'
    const KEY = 'numa-amounts'
    const AWAY_MS = 60000
    const DOTS = '•••••'
    // "Rp 5", 1.234.567, 1,234,567.00. Not dates, tax numbers, account codes or numbers below 1000.
    const AMOUNT = /(Rp\.?\s*)[-−]?\d[\d.,]*|(?<![\d.,])\d{1,3}(?:(?:\.\d{3})+(?:,\d+)?|(?:,\d{3})+(?:\.\d+)?)(?![\d]|[.,-]\d)/g
    const mask = text => text.replace(AMOUNT, (_, rp) => (rp || '') + DOTS)
    const root = document.documentElement
    const originals = new Map()
    const read = () => { try { return sessionStorage.getItem(KEY) !== 'shown' } catch { return true } }
    let hidden = read()

    function cover(node) {
        if (node.nodeType === Node.TEXT_NODE) {
            const parent = node.parentElement
            // An option without a value submits its text.
            if (!parent || parent.closest('script, style, textarea, option:not([value])')) return
            const masked = mask(node.data)
            if (masked !== node.data) {
                originals.set(node, node.data)
                node.data = masked
            }
        } else if (node.nodeType === Node.ELEMENT_NODE) {
            const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
            while (walker.nextNode()) cover(walker.currentNode)
        }
    }
    const observer = new MutationObserver(records => {
        if (hidden) records.forEach(r => r.type === 'characterData' ? cover(r.target) : r.addedNodes.forEach(cover))
        labels()
    })
    const watch = () => observer.observe(root, { childList: true, characterData: true, subtree: true })

    function labels() {
        document.querySelectorAll('[data-amounts-toggle]').forEach(button => {
            const label = hidden ? 'Show amounts' : 'Hide amounts'
            if (button.title === label) return
            button.title = label
            button.setAttribute('aria-label', label)
            button.querySelector('use').setAttribute('href', '/img/icons.svg#' + (hidden ? 'eye-slash' : 'eye'))
        })
    }
    function set(next) {
        hidden = next
        try { sessionStorage.setItem(KEY, next ? 'hidden' : 'shown') } catch { /* storage off */ }
        observer.disconnect()
        if (hidden) cover(root)
        else {
            originals.forEach((text, node) => { if (node.data === mask(text)) node.data = text })
            originals.clear()
        }
        labels()
        watch()
    }
    watch()

    document.addEventListener('click', e => { if (e.target.closest('[data-amounts-toggle]')) set(!hidden) })
    let left = 0
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) left = Date.now()
        else if (left && Date.now() - left > AWAY_MS && !hidden) set(true)
    })
    window.addEventListener('pageshow', e => { if (e.persisted && read() !== hidden) set(read()) })
})()
