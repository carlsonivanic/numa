// Yearly tax pages (server Tools).
(function () {
    'use strict'
    // Tax profile: the "PKP since" field only shows for a PKP company
    const since = document.getElementById('pkp-since-field')
    if (since) {
        since.closest('form').addEventListener('change', e => {
            if (e.target.name === 'isPkp') since.hidden = e.target.value !== 'true'
        })
    }
})()
