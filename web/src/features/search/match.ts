// Word matching for Cmd+K and Tools. Runs in the browser on a short list of pages, so results show while typing.
// Records (invoices, customers ...) are matched on the server: see SearchSynonyms and SearchScorer.

export interface Matchable {
  title: string
  /** Other names people type, English and Indonesian: "book entry, jurnal umum". */
  words?: string
  /** One sentence about the page. Counts half. */
  text?: string
  /** Opens a form for something new. */
  create?: boolean
}

/** Words that mean the same. A word can be in more than one row. */
const SAME = [
  'transaction transaksi', 'journal jurnal', 'entry ayat pencatatan entri', 'money uang duit dana', 'cash kas tunai', 'bank rekening atm',
  'expense biaya beban pengeluaran cost spending belanja', 'income pendapatan pemasukan penghasilan revenue omzet omset earning',
  'pay bayar payment pembayaran paid dibayar', 'receive terima penerimaan diterima', 'transfer pindah mutasi move',
  'invoice faktur tagihan nota', 'bill tagihan faktur', 'quote penawaran quotation estimate estimasi', 'sale penjualan jual sell selling jualan',
  'purchase pembelian beli buy', 'customer pelanggan klien client pembeli konsumen', 'vendor pemasok supplier penyuplai',
  'debt hutang utang payable loan pinjaman', 'receivable piutang', 'late telat terlambat overdue tunggakan', 'due tempo',
  'tax pajak', 'vat ppn', 'withholding pemotongan potong bupot', 'report laporan statement', 'profit laba untung keuntungan', 'loss rugi kerugian',
  'balance saldo neraca', 'ledger besar', 'stock stok persediaan inventory gudang', 'product produk barang item sku',
  'equipment aset asset peralatan inventaris harta aktiva', 'depreciation penyusutan depresiasi', 'recipe resep bom', 'production produksi manufaktur',
  'employee karyawan pegawai staff staf people orang', 'payroll gaji penggajian salary wage upah gajian payslip slip', 'account akun coa',
  'category kategori', 'month bulan period periode', 'year tahun annual tahunan yearly', 'close tutup closing penutupan lock kunci',
  'user pengguna', 'role peran akses access permission izin', 'password sandi pin', 'login masuk signin', 'logout keluar signout',
  'setting settings pengaturan setelan preferences konfigurasi', 'company perusahaan usaha bisnis business', 'alert peringatan notification notifikasi pengingat reminder',
  'tag label', 'project proyek', 'contract kontrak perjanjian', 'proof bukti evidence receipt struk kuitansi kwitansi nota', 'file dokumen document berkas lampiran',
  'recurring berulang rutin langganan subscription', 'schedule jadwal scheduled terjadwal', 'matching rekonsiliasi reconciliation reconcile cocokkan pencocokan',
  'import impor unggah upload', 'export ekspor unduh download', 'history riwayat log', 'device perangkat', 'calculator kalkulator hitung', 'calendar kalender',
  'capital modal equity ekuitas', 'owner pemilik shareholder saham', 'draft draf konsep', 'home beranda dashboard dasbor', 'manual', 'template cetakan', 'help bantuan',
].map((row) => row.split(' '))

const SYNONYMS = new Map<string, Set<string>>()
for (const row of SAME) for (const w of row) SYNONYMS.set(w, new Set([...(SYNONYMS.get(w) ?? []), ...row]))
const KNOWN = [...SYNONYMS.keys()]

/** "Add ...": says that the user wants a form, not what it is about. */
const CREATE = new Set('add new create make record input insert write tambah tambahkan menambah buat bikin membuat catat mencatat baru masukkan isi tulis'.split(' '))
/** Words with no information about the page. */
const NOISE = new Set(
  ('how do does can could i we my me to the a an is are of for from on at and or with where what which when why want need please see show view find search look open go get check change edit menu page button feature ' +
    'cara gimana bagaimana dimana di mana apa saya aku kami kita mau ingin pengen bisa boleh tolong lihat liat melihat cari mencari buka ke dari yang untuk utk buat dan atau dengan ada kok ini itu nya dong ya sih cek ubah ganti halaman tombol fitur').split(' '),
)

const plainWords = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)

/** Typing mistakes allowed for a word of this length. */
const slack = (length: number) => (length < 4 ? 0 : length < 8 ? 1 : 2)

/** Edits between two words; two swapped letters count as one. */
export function distance(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i ? (j ? 0 : i) : j)))
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  return d[a.length][b.length]
}
const isTypo = (a: string, b: string) => {
  const max = slack(Math.min(a.length, b.length))
  return max > 0 && Math.abs(a.length - b.length) <= max && distance(a, b) <= max
}

interface Token {
  word: string
  /** The last word may be half typed. */
  last: boolean
  same: Set<string>
  /** Meanings of the word this one looks like, for "transksi". */
  guess: Set<string>
}
export interface Query {
  tokens: Token[]
  /** All words, and the words without the noise. */
  phrases: string[]
  create: boolean
}

export function parse(text: string): Query {
  const all = plainWords(text)
  const create = all.some((w) => CREATE.has(w))
  const useful = all.filter((w) => !NOISE.has(w) && !CREATE.has(w))
  // Only noise: "new" lists every form, anything else is matched as typed.
  const kept = useful.length || create ? useful : all
  const none = new Set<string>()
  return {
    create,
    phrases: [...new Set([all.join(' '), kept.join(' ')])].filter(Boolean),
    tokens: kept.map((word) => {
      // "pajaknya", "invoices"
      const base = [word, word.replace(/(nya|ku|mu|s)$/, '')].find((w) => SYNONYMS.has(w))
      const near = base ? undefined : KNOWN.find((k) => isTypo(word, k))
      return { word, last: word === all.at(-1), same: base ? SYNONYMS.get(base)! : none, guess: near ? SYNONYMS.get(near)! : none }
    }),
  }
}

function quality({ word, last, same, guess }: Token, target: string) {
  if (word === target) return 1
  const single = target.replace(/s$/, '')
  if (target.startsWith(word) && (last || word.length > 2)) return 0.9
  if (same.has(target) || same.has(single)) return 0.85
  if (target.length >= 4 && word.startsWith(target) && word.length - target.length <= 3) return 0.85
  if (word.length >= 4 && target.includes(word)) return 0.7
  if (guess.has(target) || guess.has(single) || isTypo(word, target)) return 0.65
  if (last && word.length >= 5 && target.length > word.length && distance(word, target.slice(0, word.length)) <= 1) return 0.6
  return 0
}

/** 0 = no match. 1 and more = a name of the item. */
export function score(query: Query, item: Matchable): number {
  if (!query.tokens.length) return query.create && item.create ? 0.8 : 0
  const names = [item.title, ...(item.words ?? '').split(',')].map((n) => plainWords(n).join(' ')).filter(Boolean)
  const fields: [string[], number][] = [
    [plainWords(item.title), 1],
    [names.slice(1).flatMap((n) => n.split(' ')), 0.92],
    [plainWords(item.text ?? ''), 0.5],
  ]
  let sum = 0
  let missed = 0
  for (const token of query.tokens) {
    const best = Math.max(0, ...fields.flatMap(([words, weight]) => words.map((w) => weight * quality(token, w))))
    sum += best
    if (!best) missed++
  }
  if (!sum || missed > query.tokens.length / 2) return 0
  let total = (sum / query.tokens.length) * 0.6 ** missed
  if (query.phrases.some((p) => names.includes(p))) total += 0.3
  else if (query.phrases.some((p) => p.length > 2 && names.some((n) => n.startsWith(p)))) total += 0.1
  if (query.create === !!item.create) total += 0.12
  return total
}

export const GOOD = 0.45

/** Best first. When nothing is good, the three closest: better than "no match". */
export function rank<T extends Matchable>(text: string, items: T[], limit = 8): T[] {
  const query = parse(text)
  const scored = items
    .map((item) => ({ item, points: score(query, item) }))
    .filter((s) => s.points > 0.2)
    .sort((a, b) => b.points - a.points)
  const good = scored.filter((s) => s.points >= GOOD)
  if (!good.length) return scored.slice(0, 3).map((s) => s.item)
  // A clear winner hides the weak tail.
  return good
    .filter((s) => s.points >= good[0].points * 0.55)
    .slice(0, limit)
    .map((s) => s.item)
}
