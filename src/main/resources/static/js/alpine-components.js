/**
 * Alpine.js CSP-compatible component definitions.
 *
 * All x-data objects must be registered here to avoid using Function() constructor
 * which requires 'unsafe-eval' in Content Security Policy.
 *
 * Usage in templates:
 *   OLD: <div x-data="{ open: false }">
 *   NEW: <div x-data="toggleState">
 */

// Initialize Alpine.js components in HTMX-swapped content that Alpine's
// MutationObserver has not initialized. initTree skips initialized elements, so
// components already bound keep their state: destroying and re-creating them here
// reset input typed between the swap and htmx:afterSettle.
// See: https://github.com/alpinejs/alpine/discussions/4478
document.addEventListener('htmx:afterSettle', (event) => {
    if (globalThis.Alpine && event.detail.target) {
        Alpine.initTree(event.detail.target)
    }
});

// Register Alpine components
// Must register before Alpine processes the DOM
function registerAlpineComponents() {
    if (globalThis._alpineComponentsRegistered) return
    globalThis._alpineComponentsRegistered = true

    registerBasicStates()
    registerNavigationStates()
    registerFormComponents()
    registerCommandPalette()
}

// Shared line-item state for document forms (invoice, quotation): product combobox,
// live line amounts and totals. Pages register it with
// Alpine.data('xxxForm', () => lineItemsState(existingLines)) in an inline script.
function lineItemsState(existingLines) {
    const blankLine = () => ({
        productId: '', productLabel: '', productResults: [], pickerOpen: false,
        description: '', quantity: 1, unitPrice: 0, taxRate: '', amount: 0
    })
    return {
        lines: (existingLines || []).map(function (l) {
            return {
                productId: l.productId || '',
                productLabel: l.productLabel || '',
                productResults: [],
                pickerOpen: false,
                description: l.description || '',
                quantity: l.quantity || 1,
                unitPrice: l.unitPrice || 0,
                taxRate: l.taxRate || '',
                amount: l.amount || 0
            }
        }),
        addLine: function () {
            this.lines.push(blankLine())
        },
        searchProducts: function (line) {
            const q = encodeURIComponent(line.productLabel || '')
            fetch('/products/search?q=' + q, { headers: { 'Accept': 'application/json' } })
                .then(function (r) { return r.ok ? r.json() : [] })
                .then(function (data) { line.productResults = data })
        },
        selectProduct: function (line, p) {
            line.productId = p.id
            line.productLabel = (p.code ? p.code + ' - ' : '') + p.name
            if (!line.description) {
                line.description = p.name
            }
            if ((!line.unitPrice || Number.parseFloat(line.unitPrice) === 0) && p.sellingPrice) {
                line.unitPrice = p.sellingPrice
                this.calcLine(line)
            }
            line.productResults = []
            line.pickerOpen = false
        },
        removeLine: function (index) {
            this.lines.splice(index, 1)
        },
        calcLine: function (line) {
            const qty = Number.parseFloat(line.quantity) || 0
            const price = Number.parseFloat(line.unitPrice) || 0
            line.amount = qty * price
        },
        subtotal: function () {
            return this.lines.reduce(function (sum, l) { return sum + (Number.parseFloat(l.amount) || 0) }, 0)
        },
        totalTax: function () {
            return this.lines.reduce(function (sum, l) {
                const rate = Number.parseFloat(l.taxRate) || 0
                return sum + ((Number.parseFloat(l.amount) || 0) * rate / 100)
            }, 0)
        },
        grandTotal: function () {
            return this.subtotal() + this.totalTax()
        },
        formatRp: function (val) {
            return 'Rp ' + Math.round(val).toLocaleString('id-ID')
        }
    }
}

// Shared shape for the CSP-safe search comboboxes (account/client/vendor pickers).
// Each <div x-data="..."> carries data-initial-id and data-initial-label set by
// Thymeleaf; the server search endpoint returns at most 10 {id, code, name} rows.
function searchPicker(endpoint) {
    return () => ({
        open: false,
        results: [],
        label: '',
        selectedId: '',
        // Sequence of the latest search; responses of earlier searches are dropped so the
        // unfiltered focus search cannot overwrite the results of the query typed after it.
        searchSeq: 0,
        init() {
            this.label = this.$el.dataset.initialLabel || ''
            this.selectedId = this.$el.dataset.initialId || ''
        },
        focusPicker() {
            this.open = true
            if (this.results.length === 0) this.search()
        },
        search() {
            const seq = ++this.searchSeq
            const q = encodeURIComponent(this.label || '')
            fetch(endpoint + '?q=' + q, { headers: { 'Accept': 'application/json' } })
                .then(r => {
                    if (!r.ok) {
                        throw new Error('HTTP ' + r.status)
                    }
                    return r.json()
                })
                .then(data => { if (seq === this.searchSeq) this.results = data })
                .catch(err => {
                    if (seq === this.searchSeq) this.results = []
                    console.error('Search ' + endpoint + ' failed:', err)
                })
        },
        select(item) {
            this.searchSeq++
            this.selectedId = item.id
            this.label = item.code + ' - ' + item.name
            this.results = []
            this.open = false
        },
        // For filters that live-refresh via hx-trigger="picker:selected" on the x-data root.
        // Dispatched after the hidden input re-renders so hx-include sends the new id.
        selectAndNotify(item) {
            // Resolve the root before select() re-renders the result list and detaches the clicked button.
            const root = this.$root
            this.select(item)
            this.$nextTick(() => root.dispatchEvent(new CustomEvent('picker:selected', { bubbles: true })))
        }
    })
}

function registerBasicStates() {
    // Simple toggle state (open/closed)
    Alpine.data('toggleState', () => ({
        open: false,
        toggle() {
            this.open = !this.open
        },
        close() {
            this.open = false
        }
    }))

    // CSP-safe combobox for picking a Chart of Accounts entry. Each <div x-data="accountPicker">
    // carries data-initial-id and data-initial-label set by Thymeleaf. Server search via
    // GET /accounts/search?q=... returns at most 10 results.
    Alpine.data('accountPicker', searchPicker('/accounts/search'))

    // CSP-safe combobox for picking a Client. Same shape as accountPicker, hits
    // GET /clients/search?q=... which returns at most 10 results. Used by invoice
    // forms where the client list is unbounded in production.
    Alpine.data('clientPicker', searchPicker('/clients/search'))

    // CSP-safe combobox for picking a Vendor. Same shape as clientPicker, hits
    // GET /vendors/search?q=... which returns at most 10 results. Used by bill
    // forms where the vendor list is unbounded in production.
    Alpine.data('vendorPicker', searchPicker('/vendors/search'))

    // Toggle state with hasQuery flag (for search filters)
    Alpine.data('searchFilterState', () => ({
        open: false,
        hasQuery: false,
        toggle() {
            this.open = !this.open
        },
        openDropdown() {
            this.open = true
        },
        closeDropdown() {
            this.open = false
        },
        updateHasQuery(event) {
            this.hasQuery = event.target.value.length > 0
        }
    }))

    // Sidebar state
    Alpine.data('sidebarState', () => ({
        sidebarOpen: false,
        toggleSidebar() {
            this.sidebarOpen = !this.sidebarOpen
        },
        openSidebar() {
            this.sidebarOpen = true
        },
        closeSidebar() {
            this.sidebarOpen = false
        }
    }))

    // Expandable section
    Alpine.data('expandableState', () => ({
        expanded: false,
        toggleExpanded() {
            this.expanded = !this.expanded
        }
    }))

    // Show/hide state
    Alpine.data('showState', () => ({
        show: false,
        toggleShow() {
            this.show = !this.show
        },
        closeShow() {
            this.show = false
        }
    }))

    // ID type selector
    Alpine.data('idTypeSelector', () => ({
        idType: '',
        initFromElement(el) {
            this.idType = el.value || ''
        },
        updateFromEvent(event) {
            this.idType = event.target.value
        }
    }))

    // Void transaction form
    Alpine.data('voidForm', () => ({
        voidReason: '',
        confirmVoid: false
    }))

    // Percentage toggle for salary components
    Alpine.data('percentageToggle', () => ({
        isPercentage: false,
        init() {
            // Initialize from data attribute
            const initial = this.$el.dataset.initialPercentage
            this.isPercentage = initial === 'true'
        },
        setFixed() {
            this.isPercentage = false
        },
        setPercentage() {
            this.isPercentage = true
        }
    }))
}

// Sidebar section state persisted in localStorage under the given key.
// Non-persistent open/close toggle with a configurable initial state.
function plainToggle(openByDefault) {
    return () => ({
        open: openByDefault,
        toggle() {
            this.open = !this.open
        }
    })
}

function persistedNav(openByDefault, storageKey) {
    return () => ({
        open: Alpine.$persist(openByDefault).as(storageKey),
        toggle() {
            this.open = !this.open
        }
    })
}

function registerNavigationStates() {
    // Persistent navigation state for accounting section
    Alpine.data('navAkuntansi', persistedNav(true, 'nav-akuntansi'))

    // Persistent navigation state for reports section
    Alpine.data('navLaporan', persistedNav(false, 'nav-laporan'))

    // Persistent navigation state for projects section
    Alpine.data('navProyek', persistedNav(false, 'nav-proyek'))

    // Persistent navigation state for inventory section
    Alpine.data('navInventori', persistedNav(false, 'nav-inventori'))

    // Persistent navigation state for payroll section
    Alpine.data('navPayroll', persistedNav(false, 'nav-payroll'))

    // Persistent navigation state for master data section
    Alpine.data('navMaster', persistedNav(false, 'nav-master'))

    // Open by default navigation section
    Alpine.data('navOpenDefault', plainToggle(true))

    // Closed by default navigation section
    Alpine.data('navClosedDefault', plainToggle(false))
}

// Blank line factory for the free-form journal entry form (journalEntryForm below).
// Pure: captures no component state.
// Today's date in the user's local timezone as YYYY-MM-DD. toISOString() gives the UTC date,
// which is the previous day before 07:00 in Asia/Jakarta.
function localIsoDate(date) {
    return date.getFullYear() + '-'
        + String(date.getMonth() + 1).padStart(2, '0') + '-'
        + String(date.getDate()).padStart(2, '0');
}

function blankJournalLine() {
    return {
        label: '',
        selectedId: '',
        results: [],
        searchSeq: 0,
        pickerOpen: false,
        debit: 0,
        credit: 0,
        debitText: '0',
        creditText: '0'
    }
}

function registerFormComponents() {
    // Indonesian number formatter for thousand separators (uses . as separator)
    const idNumberFormat = new Intl.NumberFormat('id-ID')

    // Transaction form state
    Alpine.data('transactionForm', () => ({
        init() {
            this.amount = Number.parseInt(this.$el.dataset.amount, 10) || 0
            this.description = this.$el.dataset.description || ''
            // Initialize the display input with formatted value
            const displayInput = this.$el.querySelector('#amount')
            if (displayInput && this.amount > 0) {
                displayInput.value = new Intl.NumberFormat('id-ID').format(this.amount)
            }
            // Initialize description input
            const descInput = this.$el.querySelector('#description')
            if (descInput && this.description) {
                descInput.value = this.description
            }
        },
        amount: 0,
        description: '',
        submitting: false,

        // CSP-compatible getters (operators not supported in CSP build)
        get notSubmitting() {
            return !this.submitting
        },

        getSubmitButtonText() {
            if (this.submitting) {
                return 'Menyimpan...'
            }
            return 'Simpan Draft'
        },

        getSubmitPostButtonText() {
            if (this.submitting) {
                return 'Memproses...'
            }
            return 'Simpan & Posting'
        },

        // Getter - accessed as property in :value="formattedAmount"
        get formattedAmount() {
            return this.amount > 0 ? new Intl.NumberFormat('id-ID').format(this.amount) : ''
        },

        // Method - called as event handler @input="updateAmount"
        updateAmount(e) {
            // Parse the raw numeric value
            this.amount = Number.parseInt(e.target.value.replaceAll(/\D/g, '')) || 0
            // Re-format the display
            e.target.value = this.amount > 0 ? new Intl.NumberFormat('id-ID').format(this.amount) : ''
            // Sync hidden input immediately (before HTMX reads it)
            const hiddenInput = document.getElementById('amountHidden')
            if (hiddenInput) {
                hiddenInput.value = this.amount
            }
            // Trigger HTMX preview update
            this.$dispatch('amount-changed')
        },

        // Method - for description input
        updateDescription(e) {
            this.description = e.target.value
        },

        // Method - dispatch var changed event for HTMX preview
        dispatchVarChanged() {
            this.$dispatch('var-changed')
        },

        // Method - dispatch account changed event for HTMX preview
        dispatchAccountChanged() {
            this.$dispatch('account-changed')
        }
    }))

    // Quick transaction form state
    Alpine.data('quickTransactionForm', () => ({
        amount: 0,
        submitting: false,

        // Getter - accessed as property
        get formattedAmount() {
            if (!this.amount) return ''
            return idNumberFormat.format(this.amount)
        },

        // Getter - button text based on submitting state
        get submitButtonText() {
            return this.submitting ? 'Menyimpan...' : 'Simpan Draft'
        },

        // Method - called as event handler @input="updateAmount"
        updateAmount(e) {
            this.amount = Number.parseInt(e.target.value.replaceAll(/\D/g, '')) || 0
            e.target.value = this.amount ? idNumberFormat.format(this.amount) : ''
        },

        // Method - for variable inputs in DETAILED templates
        updateVariable(e) {
            const input = e.target
            const rawValue = input.value.replaceAll(/\D/g, '')
            const hiddenInput = input.nextElementSibling
            if (hiddenInput?.classList.contains('var-value')) {
                hiddenInput.value = rawValue
            }
            input.value = rawValue ? idNumberFormat.format(Number.parseInt(rawValue, 10)) : ''
        },

        // Method - close the modal dialog
        closeModal() {
            const dialog = document.getElementById('quick-transaction-modal')
            if (dialog) dialog.close()
        },

        // Helper - collect account mappings from form data
        collectAccountMappings(formData) {
            const mappings = {}
            for (const [key, value] of formData.entries()) {
                const match = key.match(/accountMapping\[([^\]]+)\]/)
                if (match && value) {
                    mappings[match[1]] = value
                }
            }
            return mappings
        },

        // Helper - collect variable values for DETAILED templates
        collectVariables(formData) {
            const variables = {}
            for (const [key, value] of formData.entries()) {
                if (key.startsWith('var_') && value) {
                    const cleanValue = value.replaceAll(/\D/g, '')
                    if (cleanValue) {
                        variables[key.substring(4)] = Number.parseInt(cleanValue, 10)
                    }
                }
            }
            return variables
        },

        // Helper - build headers with CSRF token
        buildHeaders() {
            const csrfToken = document.querySelector('meta[name="_csrf"]')?.content
            const csrfHeader = document.querySelector('meta[name="_csrf_header"]')?.content
            const headers = { 'Content-Type': 'application/json' }
            if (csrfToken && csrfHeader) {
                headers[csrfHeader] = csrfToken
            }
            return headers
        },

        // Method - submit the quick transaction form
        async submitForm(e) {
            if (e?.preventDefault) e.preventDefault()
            if (this.submitting) return

            this.submitting = true
            const form = document.getElementById('quick-transaction-form')

            try {
                const formData = new FormData(form)
                const variables = this.collectVariables(formData)
                const data = {
                    templateId: formData.get('templateId'),
                    amount: Number.parseInt(formData.get('amount'), 10) || 0,
                    description: formData.get('description'),
                    transactionDate: formData.get('transactionDate'),
                    referenceNumber: formData.get('referenceNumber') || '',
                    notes: formData.get('notes') || '',
                    accountMappings: this.collectAccountMappings(formData),
                    ...(Object.keys(variables).length > 0 && { variables })
                }

                const response = await fetch('/transactions/api', {
                    method: 'POST',
                    headers: this.buildHeaders(),
                    body: JSON.stringify(data)
                })

                if (response.ok) {
                    const result = await response.json()
                    document.getElementById('quick-transaction-modal')?.close()
                    globalThis.location.href = '/transactions/' + result.id
                } else {
                    const errorText = await response.text()
                    alert('Gagal menyimpan: ' + errorText)
                }
            } catch (err) {
                alert('Gagal menyimpan: ' + err.message)
            } finally {
                this.submitting = false
            }
        },

        // Method - dispatch account changed event
        dispatchAccountChanged() {
            this.$dispatch('account-changed')
        }
    }))

    // Free-form journal entry form. State-driven via Alpine reactive lines
    // (x-for in template). Each line has its own accountPicker-style combobox
    // backed by GET /accounts/search; no full COA dump in the page.
    Alpine.data('journalEntryForm', () => ({
        transactionDate: localIsoDate(new Date()),
        description: '',
        category: '',
        submitting: false,
        errorMessage: '',
        lines: [blankJournalLine(), blankJournalLine()],

        get totalDebit() {
            return this.lines.reduce((s, l) => s + (Number.parseInt(l.debit, 10) || 0), 0)
        },
        get totalCredit() {
            return this.lines.reduce((s, l) => s + (Number.parseInt(l.credit, 10) || 0), 0)
        },
        get isBalanced() {
            return this.totalDebit === this.totalCredit && this.totalDebit > 0
        },
        get hasAmounts() {
            return this.totalDebit > 0 || this.totalCredit > 0
        },
        get showDifference() {
            return this.hasAmounts && !this.isBalanced
        },
        get balanceClass() {
            return this.isBalanced ? 'text-gray-900' : 'text-red-600'
        },
        get formattedTotalDebit() {
            return new Intl.NumberFormat('id-ID').format(this.totalDebit)
        },
        get formattedTotalCredit() {
            return new Intl.NumberFormat('id-ID').format(this.totalCredit)
        },
        get formattedDifference() {
            return new Intl.NumberFormat('id-ID').format(Math.abs(this.totalDebit - this.totalCredit))
        },
        get saveButtonText() {
            return this.submitting ? 'Menyimpan...' : 'Simpan Draft'
        },
        get postButtonText() {
            return this.submitting ? 'Menyimpan...' : 'Simpan & Posting'
        },

        // Combobox callbacks (per-line picker state)
        searchAccounts(line) {
            const seq = ++line.searchSeq
            const q = encodeURIComponent(line.label || '')
            fetch('/accounts/search?q=' + q, { headers: { 'Accept': 'application/json' } })
                .then(r => {
                    if (!r.ok) {
                        throw new Error('HTTP ' + r.status)
                    }
                    return r.json()
                })
                .then(data => { if (seq === line.searchSeq) line.results = data })
                .catch(err => {
                    if (seq === line.searchSeq) line.results = []
                    console.error('Search /accounts/search failed:', err)
                })
        },
        focusLine(line) {
            line.pickerOpen = true
            if (!line.results || line.results.length === 0) this.searchAccounts(line)
        },
        selectAccount(line, a) {
            line.searchSeq++
            line.selectedId = a.id
            line.label = a.code + ' - ' + a.name
            line.results = []
            line.pickerOpen = false
        },

        // Amount handlers. We bind :value (one-way) and read $event.target.value
        // on input, since x-model on inputs inside x-for + late-init data tends
        // to lose sync with the typed text. The numeric side updates live so
        // totals stay accurate; reformat on blur to avoid fighting the cursor.
        // A row is debit-XOR-credit, so entering one zeroes the other.
        handleDebitInput(line, event) {
            line.debitText = event.target.value
            const raw = Number.parseInt(line.debitText.replaceAll(/\D/g, ''), 10) || 0
            line.debit = raw
            if (raw > 0) {
                line.credit = 0
                line.creditText = '0'
            }
        },
        handleCreditInput(line, event) {
            line.creditText = event.target.value
            const raw = Number.parseInt(line.creditText.replaceAll(/\D/g, ''), 10) || 0
            line.credit = raw
            if (raw > 0) {
                line.debit = 0
                line.debitText = '0'
            }
        },
        onAmountFocus(e) {
            if (e.target.value === '0') e.target.value = ''
        },
        onDebitBlur(line) {
            line.debitText = line.debit > 0
                ? new Intl.NumberFormat('id-ID').format(line.debit)
                : '0'
        },
        onCreditBlur(line) {
            line.creditText = line.credit > 0
                ? new Intl.NumberFormat('id-ID').format(line.credit)
                : '0'
        },

        addLine() {
            this.lines.push(blankJournalLine())
        },
        removeLine(idx) {
            if (this.lines.length > 2) this.lines.splice(idx, 1)
        },

        collectLines() {
            return this.lines.map(l => ({
                accountId: l.selectedId,
                debit: Number.parseInt(l.debit, 10) || 0,
                credit: Number.parseInt(l.credit, 10) || 0
            }))
        },

        validate() {
            this.errorMessage = ''
            if (!this.transactionDate) {
                this.errorMessage = 'Tanggal transaksi wajib diisi'
                return false
            }
            if (!this.description.trim()) {
                this.errorMessage = 'Deskripsi wajib diisi'
                return false
            }
            const lines = this.collectLines()
            for (let i = 0; i < lines.length; i++) {
                if (!lines[i].accountId) {
                    this.errorMessage = 'Baris ' + (i + 1) + ': pilih akun'
                    return false
                }
                if (lines[i].debit === 0 && lines[i].credit === 0) {
                    this.errorMessage = 'Baris ' + (i + 1) + ': isi debit atau kredit'
                    return false
                }
            }
            if (!this.isBalanced) {
                this.errorMessage = 'Jurnal tidak seimbang. Total debit harus sama dengan total kredit.'
                return false
            }
            return true
        },

        buildHeaders() {
            const csrfToken = document.querySelector('meta[name="_csrf"]')?.content
            const csrfHeader = document.querySelector('meta[name="_csrf_header"]')?.content
            const headers = { 'Content-Type': 'application/json' }
            if (csrfToken && csrfHeader) {
                headers[csrfHeader] = csrfToken
            }
            return headers
        },

        buildPayload() {
            return {
                transactionDate: this.transactionDate,
                description: this.description.trim(),
                category: this.category || null,
                lines: this.collectLines()
            }
        },

        async saveDraft() {
            if (!this.validate()) return
            this.submitting = true
            try {
                const response = await fetch('/transactions/journal-entry', {
                    method: 'POST',
                    headers: this.buildHeaders(),
                    body: JSON.stringify(this.buildPayload())
                })
                if (!response.ok) {
                    const err = await response.json()
                    throw new Error(err.message || err.error || 'Gagal menyimpan jurnal')
                }
                const result = await response.json()
                globalThis.location.href = '/transactions/' + result.transactionId
            } catch (e) {
                this.errorMessage = e.message
            } finally {
                this.submitting = false
            }
        },

        async saveAndPost() {
            if (!this.validate()) return
            this.submitting = true
            try {
                const createResponse = await fetch('/transactions/journal-entry', {
                    method: 'POST',
                    headers: this.buildHeaders(),
                    body: JSON.stringify(this.buildPayload())
                })
                if (!createResponse.ok) {
                    const err = await createResponse.json()
                    throw new Error(err.message || err.error || 'Gagal menyimpan jurnal')
                }
                const draft = await createResponse.json()

                const postHeaders = this.buildHeaders()
                delete postHeaders['Content-Type']
                const postResponse = await fetch('/transactions/api/' + draft.transactionId + '/post', {
                    method: 'POST',
                    headers: postHeaders
                })
                if (!postResponse.ok) {
                    const err = await postResponse.json()
                    throw new Error(err.message || err.error || 'Gagal posting jurnal')
                }
                globalThis.location.href = '/transactions/' + draft.transactionId
            } catch (e) {
                this.errorMessage = e.message
            } finally {
                this.submitting = false
            }
        }
    }))

    // Tax detail form - conditional sections based on tax type
    Alpine.data('taxDetailForm', () => ({
        taxType: '',
        idType: 'TIN',
        init() {
            this.taxType = this.$el.dataset.taxType || ''
            this.idType = this.$el.dataset.idType || 'TIN'
            // Sync the select elements with Alpine state
            const taxTypeSelect = this.$el.querySelector('[data-testid="tax-type-select"]')
            if (taxTypeSelect && this.taxType) {
                taxTypeSelect.value = this.taxType
            }
            const idTypeSelect = this.$el.querySelector('[data-testid="counterparty-id-type"]')
            if (idTypeSelect && this.idType) {
                idTypeSelect.value = this.idType
            }
        },
        get isPpn() {
            return this.taxType === 'PPN_KELUARAN' || this.taxType === 'PPN_MASUKAN'
        },
        get isPph() {
            return this.taxType === 'PPH_21' || this.taxType === 'PPH_23' || this.taxType === 'PPH_42'
        },
        get hasType() {
            return this.taxType !== ''
        },
        get isTin() {
            return this.idType === 'TIN'
        },
        get isNik() {
            return this.idType === 'NIK'
        }
    }))

    // Account form - auto-suggest permanent based on account type
    Alpine.data('accountForm', () => ({
        isNewAccount: false,
        init() {
            // Read from data attribute set by Thymeleaf
            this.isNewAccount = this.$el.dataset.newAccount === 'true'
        },
        suggestPermanent(accountType) {
            if (!this.isNewAccount) return
            const permanentTypes = ['ASSET', 'LIABILITY', 'EQUITY']
            const permanentCheckbox = document.getElementById('permanent')
            if (permanentCheckbox) {
                permanentCheckbox.checked = permanentTypes.includes(accountType)
            }
        }
    }))

    // Selected-file list for the multi-file document upload form. Registered here
    // rather than in an inline <script> because the document-list fragment is swapped
    // into both transactions/detail.html and transactions/form.html: a page-local
    // listener only existed on the detail page, so the list stayed empty while
    // editing. The label is rendered here because the CSP build cannot evaluate
    // operators such as string concatenation inside x-text.
    Alpine.data('documentFilePicker', () => ({
        files: [],
        onFilesChanged(event) {
            const selected = event.target?.files || []
            this.files = Array.from(selected).map((file, index) => ({
                key: index + ':' + file.name + ':' + file.size + ':' + file.lastModified,
                label: (index + 1) + '. ' + file.name + ' (' + Math.round(file.size / 1024) + ' KB)'
            }))
        }
    }))
}

// Global command palette (Cmd/Ctrl+K). Markup: one modal in layouts/main.html; server: GET /search/palette.
// Highlighting is done by splitting titles into {text, hit} segments rendered with x-text, never x-html.
function registerCommandPalette() {
    const RECENT_KEY = 'balaka-search-recent'
    const RECENT_MAX = 8
    const DEBOUNCE_MS = 120
    // Heroicons outline path per result type.
    const ICONS = {
        PAGE: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
        ACTION: 'M13 10V3L4 14h7v7l9-11h-7z',
        ACCOUNT: 'M7 20l4-16m2 16l4-16M6 9h14M4 15h14',
        TRANSACTION: 'M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4',
        INVOICE: 'M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z',
        BILL: 'M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z',
        CLIENT: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z',
        VENDOR: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4',
        PRODUCT: 'M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4',
        EMPLOYEE: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z',
        ASSET: 'M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z',
        PROJECT: 'M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z',
        TEMPLATE: 'M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z'
    }

    function readRecents() {
        try {
            const list = JSON.parse(localStorage.getItem(RECENT_KEY)) || []
            // Only same-origin paths: localStorage is user-editable and the url is opened on Enter.
            return Array.isArray(list)
                ? list.filter(r => r && typeof r.url === 'string' && r.url.startsWith('/') && !r.url.startsWith('//'))
                : []
        } catch (e) {
            return []
        }
    }

    function escapeRegExp(text) {
        return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    }

    // Split a title into [{text, hit}] so matched tokens can be bolded with x-text only.
    function segmentsOf(title, matched) {
        const tokens = (matched || []).filter(t => t).sort((a, b) => b.length - a.length).map(escapeRegExp)
        if (tokens.length === 0) return [{ text: title, hit: false }]
        const parts = title.split(new RegExp('(' + tokens.join('|') + ')', 'i'))
        return parts.filter(p => p !== '').map(p => ({ text: p, hit: new RegExp('^(' + tokens.join('|') + ')$', 'i').test(p) }))
    }

    Alpine.data('commandPalette', () => {
        let previousFocus = null
        let timer = null
        let actions = []
        let pendingGo = null
        return {
            open: false,
            query: '',
            loading: false,
            failed: false,
            sections: [],
            active: 0,
            seq: 0,
            init() {
                // Triggers live outside this component (top bar), so they are found by attribute.
                document.addEventListener('click', e => {
                    if (e.target.closest && e.target.closest('[data-palette-trigger]')) this.show()
                })
                const mac = /Mac|iPhone|iPad/.test(navigator.platform || '')
                document.querySelectorAll('[data-palette-hint]').forEach(el => { el.textContent = mac ? '⌘K' : 'Ctrl K' })
            },
            get flat() {
                return this.sections.flatMap(s => s.items)
            },
            get hasResults() {
                return this.sections.length > 0
            },
            get isBlank() {
                return this.query.trim() === ''
            },
            get showEmpty() {
                return !this.isBlank && !this.loading && !this.failed && this.sections.length === 0
            },
            get activeId() {
                return this.flat.length > 0 ? 'palette-opt-' + this.active : ''
            },
            get emptyText() {
                return 'Tidak ada hasil untuk “' + this.query.trim() + '”'
            },
            iconPath(type) {
                return ICONS[type] || ICONS.PAGE
            },
            show() {
                if (this.open) return
                previousFocus = document.activeElement
                this.open = true
                this.query = ''
                this.failed = false
                this.showIdle()
                this.fetchActions()
                this.$nextTick(() => this.$refs.input.focus())
            },
            close() {
                if (!this.open) return
                this.open = false
                this.seq++
                clearTimeout(timer)
                pendingGo = null
                this.loading = false
                if (previousFocus && previousFocus.focus) previousFocus.focus()
                previousFocus = null
            },
            toggle() {
                if (this.open) this.close()
                else this.show()
            },
            onKey(e) {
                const key = e.key
                if ((e.ctrlKey || e.metaKey) && !e.altKey && key.toLowerCase() === 'k') {
                    e.preventDefault()
                    this.toggle()
                    return
                }
                if (!this.open) {
                    const t = e.target
                    const typing = t && (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.isContentEditable)
                    if (key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && !e.isComposing) {
                        e.preventDefault()
                        this.show()
                    }
                    return
                }
                if (key === 'Escape') {
                    e.preventDefault()
                    this.close()
                } else if (key === 'ArrowDown' || key === 'ArrowUp') {
                    e.preventDefault()
                    const n = this.flat.length
                    if (n > 0) {
                        this.active = (this.active + (key === 'ArrowDown' ? 1 : n - 1)) % n
                        this.scrollActive()
                    }
                } else if (key === 'Enter') {
                    e.preventDefault()
                    if (this.loading) {
                        // Results on screen are stale: open the first hit of the pending search instead.
                        pendingGo = { newTab: e.ctrlKey || e.metaKey }
                        return
                    }
                    const item = this.flat[this.active]
                    if (item) this.go(item, e.ctrlKey || e.metaKey)
                } else if (key === 'Tab') {
                    // Keep focus in the input while the dialog is open.
                    e.preventDefault()
                }
            },
            setActive(idx) {
                this.active = idx
            },
            scrollActive() {
                this.$nextTick(() => {
                    const el = document.getElementById('palette-opt-' + this.active)
                    if (el) el.scrollIntoView({ block: 'nearest' })
                })
            },
            onInput() {
                clearTimeout(timer)
                if (this.isBlank) {
                    this.seq++
                    pendingGo = null
                    this.loading = false
                    this.failed = false
                    this.showIdle()
                    return
                }
                this.loading = true
                timer = setTimeout(() => this.search(), DEBOUNCE_MS)
            },
            search() {
                const seq = ++this.seq
                const q = this.query.trim()
                this.fetchGroups(q)
                    .then(groups => {
                        if (seq !== this.seq) return
                        this.failed = false
                        this.loading = false
                        this.setSections(groups.map(g => ({ key: g.type, label: g.label, items: g.items })), true)
                        if (pendingGo && this.flat.length > 0) {
                            const go = pendingGo
                            pendingGo = null
                            this.go(this.flat[0], go.newTab)
                        }
                    })
                    .catch(err => {
                        if (seq !== this.seq) return
                        this.loading = false
                        this.failed = true
                        pendingGo = null
                        this.setSections([], true)
                        console.error('Search failed:', err)
                    })
            },
            fetchGroups(q) {
                return fetch('/search/palette?q=' + encodeURIComponent(q), { headers: { 'Accept': 'application/json' } })
                    .then(r => {
                        if (!r.ok) throw new Error('HTTP ' + r.status)
                        return r.json()
                    })
                    .then(data => data.groups || [])
            },
            fetchActions() {
                this.fetchGroups('')
                    .then(groups => {
                        actions = groups.flatMap(g => g.items)
                        if (this.open && this.isBlank) this.showIdle()
                    })
                    .catch(err => console.error('Search quick actions failed:', err))
            },
            // Empty query: recents + quick actions.
            showIdle() {
                const sections = []
                const recents = readRecents()
                if (recents.length > 0) sections.push({ key: 'recent', label: 'Terakhir dibuka', items: recents })
                if (actions.length > 0) sections.push({ key: 'actions', label: 'Aksi cepat', items: actions })
                this.setSections(sections, false)
            },
            setSections(sections, highlight) {
                let idx = 0
                const matchedOf = i => (highlight ? i.matched : [])
                this.sections = sections.filter(s => s.items.length > 0).map(s => ({
                    key: s.key,
                    label: s.label,
                    items: s.items.map(i => ({
                        type: i.type,
                        id: i.id,
                        title: i.title,
                        subtitle: i.subtitle || '',
                        url: i.url,
                        segments: segmentsOf(i.title, matchedOf(i)),
                        idx: idx++
                    }))
                }))
                this.active = 0
            },
            remember(item) {
                if (item.type === 'ACTION') return
                const entry = { type: item.type, id: item.id, title: item.title, subtitle: item.subtitle, url: item.url }
                const list = readRecents().filter(r => !(r.type === entry.type && r.id === entry.id))
                list.unshift(entry)
                try {
                    localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, RECENT_MAX)))
                } catch (e) {
                    console.error('Cannot store recent search items:', e)
                }
            },
            go(item, newTab) {
                this.remember(item)
                if (newTab) {
                    window.open(item.url, '_blank', 'noopener')
                    this.close()
                } else {
                    window.location.assign(item.url)
                }
            },
            onItemClick(e, item) {
                e.preventDefault()
                this.go(item, e.ctrlKey || e.metaKey)
            }
        }
    })
}

// Hybrid approach: register immediately if Alpine exists,
// and also listen for alpine:init for deferred script loading
if (globalThis.Alpine) {
    registerAlpineComponents()
} else {
    document.addEventListener('alpine:init', registerAlpineComponents)
}
