// Turns long <select> elements into a type-to-search combobox. The native select stays in the
// form (behind the combobox, invisible) so submission, th:field, x-model, required validation,
// onchange auto-submit and tests keep working; picking an option sets select.value and fires
// change. Applies to selects with at least MIN_OPTIONS real options, or marked data-searchable.
// Opt out with data-no-search. CSP-safe: no inline styles, classes only.
(function () {
    'use strict';

    const MIN_OPTIONS = 8;

    function realOptions(select) {
        return Array.from(select.options).filter(function (o) { return o.value !== ''; });
    }

    function shouldEnhance(select) {
        if (select.multiple || select.dataset.ssEnhanced || 'noSearch' in select.dataset) {
            return false;
        }
        return 'searchable' in select.dataset || realOptions(select).length >= MIN_OPTIONS;
    }

    function normalize(text) {
        return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    }

    function matches(option, tokens) {
        const text = normalize(option.text + ' ' + (option.parentElement.label || ''));
        return tokens.every(function (t) { return text.includes(t); });
    }

    function enhance(select) {
        select.dataset.ssEnhanced = 'true';

        // Width/flex classes size the wrapper; the rest style the visible input.
        const sizing = /^([a-z0-9]+:)?(w-|min-w-|max-w-|flex-|grow|shrink|col-span|basis-)/;
        const classes = Array.from(select.classList);
        const wrapper = document.createElement('div');
        wrapper.className = ['relative'].concat(classes.filter(function (c) { return sizing.test(c); })).join(' ');
        select.parentNode.insertBefore(wrapper, select);
        wrapper.appendChild(select);

        const listId = (select.id || select.name || 'ss') + '-ss-list-' + Math.random().toString(36).slice(2, 8);
        const input = document.createElement('input');
        input.type = 'text';
        input.autocomplete = 'off';
        input.spellcheck = false;
        input.className = classes.filter(function (c) { return !sizing.test(c); }).join(' ') + ' w-full pr-9 relative z-10 bg-white cursor-pointer';
        input.setAttribute('role', 'combobox');
        input.setAttribute('aria-autocomplete', 'list');
        input.setAttribute('aria-expanded', 'false');
        input.setAttribute('aria-controls', listId);
        const label = select.id && document.querySelector('label[for="' + CSS.escape(select.id) + '"]');
        if (label) {
            if (!label.id) {
                label.id = listId + '-label';
            }
            input.setAttribute('aria-labelledby', label.id);
        }
        if (select.dataset.testid) {
            input.dataset.testid = select.dataset.testid + '-search';
        }

        const chevron = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        chevron.setAttribute('viewBox', '0 0 20 20');
        chevron.setAttribute('fill', 'currentColor');
        chevron.setAttribute('aria-hidden', 'true');
        chevron.setAttribute('class', 'pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 z-10');
        chevron.innerHTML = '<path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clip-rule="evenodd"/>';

        const list = document.createElement('ul');
        list.id = listId;
        list.setAttribute('role', 'listbox');
        list.className = 'hidden absolute z-30 mt-1 w-full max-h-72 overflow-auto bg-white border border-gray-200 rounded-lg shadow-lg py-1 text-sm';

        // The select sits under the input: invisible, unclickable, but the browser can still
        // anchor its "please select" validation bubble there.
        select.classList.add('absolute', 'inset-0', 'opacity-0', 'pointer-events-none');
        select.tabIndex = -1;
        select.setAttribute('aria-hidden', 'true');
        wrapper.append(input, chevron, list);

        let shown = [];
        let active = -1;

        function placeholderText() {
            const empty = Array.from(select.options).find(function (o) { return o.value === ''; });
            return empty ? empty.text : 'Cari...';
        }

        function syncFromSelect() {
            const opt = select.options[select.selectedIndex];
            input.value = opt && opt.value !== '' ? opt.text : '';
            input.placeholder = placeholderText();
            input.disabled = select.disabled;
            input.required = false;
        }

        function render(query) {
            const tokens = normalize(query).split(/\s+/).filter(Boolean);
            shown = realOptions(select).filter(function (o) { return !o.disabled && matches(o, tokens); });
            list.replaceChildren();
            if (shown.length === 0) {
                const li = document.createElement('li');
                li.className = 'px-3 py-2 text-gray-500';
                li.textContent = 'Tidak ada hasil';
                list.appendChild(li);
            }
            let lastGroup = null;
            shown.forEach(function (o, i) {
                const group = o.parentElement.tagName === 'OPTGROUP' ? o.parentElement.label : null;
                if (group && group !== lastGroup) {
                    const gh = document.createElement('li');
                    gh.className = 'px-3 pt-2 pb-1 text-xs font-semibold uppercase text-gray-400';
                    gh.textContent = group;
                    list.appendChild(gh);
                }
                lastGroup = group;
                const li = document.createElement('li');
                li.id = listId + '-' + i;
                li.setAttribute('role', 'option');
                li.dataset.index = String(i);
                li.setAttribute('aria-selected', String(o.value === select.value));
                li.className = 'px-3 py-2 cursor-pointer text-gray-900' + (o.value === select.value ? ' font-semibold text-primary-700' : '');
                li.textContent = o.text;
                list.appendChild(li);
            });
            const current = shown.findIndex(function (o) { return o.value === select.value; });
            setActive(tokens.length ? 0 : Math.max(current, 0));
        }

        function setActive(i) {
            const prev = list.querySelector('[data-index="' + active + '"]');
            if (prev) {
                prev.classList.remove('bg-primary-50');
            }
            active = shown.length ? Math.min(Math.max(i, 0), shown.length - 1) : -1;
            const next = list.querySelector('[data-index="' + active + '"]');
            if (next) {
                next.classList.add('bg-primary-50');
                next.scrollIntoView({ block: 'nearest' });
                input.setAttribute('aria-activedescendant', next.id);
            } else {
                input.removeAttribute('aria-activedescendant');
            }
        }

        function isOpen() {
            return !list.classList.contains('hidden');
        }

        function open() {
            if (isOpen() || input.disabled) {
                return;
            }
            render('');
            list.classList.remove('hidden');
            input.setAttribute('aria-expanded', 'true');
            input.select();
        }

        function close() {
            list.classList.add('hidden');
            input.setAttribute('aria-expanded', 'false');
            input.removeAttribute('aria-activedescendant');
            syncFromSelect();
        }

        function pick(i) {
            const opt = shown[i];
            if (!opt) {
                return;
            }
            const changed = select.value !== opt.value;
            select.value = opt.value;
            close();
            if (changed) {
                select.dispatchEvent(new Event('input', { bubbles: true }));
                select.dispatchEvent(new Event('change', { bubbles: true }));
            }
        }

        input.addEventListener('focus', open);
        input.addEventListener('click', open);
        input.addEventListener('blur', close);
        input.addEventListener('input', function () {
            if (!isOpen()) {
                list.classList.remove('hidden');
                input.setAttribute('aria-expanded', 'true');
            }
            render(input.value);
        });
        input.addEventListener('keydown', function (e) {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                if (!isOpen()) {
                    open();
                } else {
                    setActive(active + (e.key === 'ArrowDown' ? 1 : -1));
                }
            } else if (e.key === 'Enter') {
                if (isOpen()) {
                    e.preventDefault();
                    pick(active);
                }
            } else if (e.key === 'Escape' && isOpen()) {
                e.preventDefault();
                e.stopPropagation();
                close();
            }
        });
        // mousedown, not click: keep focus in the input so blur does not close the list first.
        list.addEventListener('mousedown', function (e) {
            e.preventDefault();
            const li = e.target.closest('[data-index]');
            if (li) {
                pick(Number(li.dataset.index));
            }
        });
        list.addEventListener('mousemove', function (e) {
            const li = e.target.closest('[data-index]');
            if (li && Number(li.dataset.index) !== active) {
                setActive(Number(li.dataset.index));
            }
        });
        // A <label for> click or validation focuses the hidden select: hand focus to the input.
        select.addEventListener('focus', function () { input.focus(); });
        select.addEventListener('change', syncFromSelect);
        if (select.form) {
            select.form.addEventListener('reset', function () { setTimeout(syncFromSelect); });
        }
        // Options or disabled state changed by Alpine/HTMX: refresh the shown label.
        new MutationObserver(syncFromSelect).observe(select, {
            childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'selected']
        });

        syncFromSelect();
    }

    function scan(root) {
        if (root.tagName === 'SELECT') {
            if (shouldEnhance(root)) {
                enhance(root);
            }
            return;
        }
        if (root.querySelectorAll) {
            root.querySelectorAll('select').forEach(function (s) {
                if (shouldEnhance(s)) {
                    enhance(s);
                }
            });
        }
    }

    function start() {
        scan(document.body);
        // Picks up selects added later (HTMX swaps, Alpine x-for/x-if) and selects whose
        // options arrive after load.
        new MutationObserver(function (records) {
            records.forEach(function (r) {
                r.addedNodes.forEach(function (n) {
                    if (n.nodeType !== 1) {
                        return;
                    }
                    scan(n.tagName === 'OPTION' ? n.closest('select') || n : n);
                });
            });
        }).observe(document.body, { childList: true, subtree: true });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    } else {
        start();
    }
})();
