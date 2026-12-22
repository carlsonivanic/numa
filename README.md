<div align="center">

<img src="src/main/resources/static/img/numa.svg" alt="" width="88">

# Numa

**Simple accounting for small businesses in Indonesia.**<br>
Record money, send invoices, follow the tax calendar and see how the business does, without debit and credit.

![Java 25](https://img.shields.io/badge/Java-25-0b5f6b)
![Spring Boot 4.1](https://img.shields.io/badge/Spring_Boot-4.1-0b5f6b)
![React 19](https://img.shields.io/badge/React-19-0b5f6b)
![PostgreSQL 18](https://img.shields.io/badge/PostgreSQL-18-0b5f6b)
![License Apache 2.0](https://img.shields.io/badge/License-Apache_2.0-f0a35e)

[What it does](#what-it-does) · [Quick start](#quick-start) · [How it is built](#how-it-is-built) · [Documentation](#documentation)

<img src="docs/readme/hero.webp" alt="Numa home page on a desktop and the sales list on a phone">

</div>

## What it does

### Quote to paid, on one page

A quote becomes an invoice, and the invoice becomes a payment. The page always shows the one next step, and Numa writes the book entries.

<img src="docs/readme/invoice.webp" alt="Sales list with an accepted quote open in the side panel">

### See where the money goes

Choose a year, a quarter or a month. Click a bar to see the profit and loss behind it.

<img src="docs/readme/insights.webp" alt="Yearly profit chart with income and expenses for each month">

<table>
<tr>
<td width="50%" valign="top">

### Search the way you think

Press <kbd>Ctrl</kbd> <kbd>K</kbd> and type in Indonesian or English. `jurnal` finds the manual journal, and you do not need the exact words.

<img src="docs/readme/search.webp" alt="Quick search with results for the word jurnal">

</td>
<td width="50%" valign="top">

### Documents with your name on them

Quotes, invoices, statements, payslips and reports use your company name and logo, in a compact print layout.

<img src="docs/readme/print.webp" alt="Printed invoice with company letterhead">

</td>
</tr>
</table>

### Everything else

| Area | Included |
|---|---|
| **Money** | Money in, out and transfer, manual journal, bank matching, scheduled entries |
| **Sales and purchases** | Quotes, invoices, bills, customers, vendors, projects, late payments by age |
| **Taxes** | PPN, PPh 21, 23, 4(2), 25 and 26, tax calendar, Coretax export |
| **Team** | Payroll with BPJS and PPh 21, payslips, a "My pay" page for employees |
| **Stock** | Products, FIFO or weighted average cost, production, equipment and depreciation |
| **Reports** | Profit and loss, balance sheet, cash flow, trial balance, as PDF or Excel |
| **Security** | Roles, two-step sign-in, encrypted personal data and documents, audit log |

Starter packs with accounts and entry templates: [IT services](industry-seed/it-service), [online seller](industry-seed/online-seller), [coffee shop](industry-seed/coffee-shop) and [campus](industry-seed/campus).

> The company and all figures in the screenshots are fictional.

## Quick start

You need Docker, Node.js 24 or newer, and pnpm.

**Look at the interface only.** This runs without a server and has sample data for the Home page.

```bash
cd web
pnpm install
VITE_MOCK=1 pnpm dev        # http://localhost:3181, any username and password
```

**Run the full application.**

```bash
cat > dev/.env <<EOF
POSTGRES_PASSWORD=$(openssl rand -hex 24)
APP_ENCRYPTION_KEY=$(openssl rand -base64 32)
DEV_USER=admin
DEV_PASSWORD=choose-a-strong-password
EOF

dev/up.sh                   # builds the image, creates the database, starts the server on :3180
cd web && pnpm install && pnpm dev
```

Open http://localhost:3181 and sign in with `DEV_USER` and `DEV_PASSWORD`. To start with accounts and templates, zip the files of a starter pack and upload the zip at `/settings/import`.

> [!WARNING]
> An import replaces the data that is in the database. Use it on a new instance only.

## How it is built

```mermaid
flowchart LR
    B([Browser or phone]) --> C[Caddy]
    C -->|app pages| W[React app<br>static files]
    C -->|API and tool pages| S[Spring Boot]
    S --> D[(PostgreSQL)]
    S --> F[Encrypted documents]
```

The daily work is a React app. Specialist pages, such as tax export and imports, are server pages in Indonesian. Both use the same sign-in and the same address.

| Folder | Content |
|---|---|
| [`web/`](web) | React 19, TypeScript, Tailwind 4, Vite |
| [`src/`](src) | Spring Boot server, business rules, Flyway migrations, tests |
| [`dev/`](dev) | Local stack |
| [`deploy/`](deploy) | Live instances, backups, Ansible playbooks |
| [`industry-seed/`](industry-seed) | Starter packs |
| [`docs/`](docs) | Manuals and specifications |

### Tests

```bash
cd web && pnpm typecheck && pnpm lint && pnpm test    # web app
./run-tests.sh -Dtest=TotpServiceTest                 # one server test class
./run-tests.sh                                        # all server tests, 60 to 90 minutes
```

Server tests start PostgreSQL in Docker and need Java 25.

## Documentation

| Read this | To |
|---|---|
| [User manual](docs/user-manual) (Indonesian) | Use Numa day to day |
| [Tutorials](docs/tutorials) (Indonesian) | Follow a full example for your type of business |
| [Admin guide](docs/admin-guide) (Indonesian) | Install, configure, update and back up |
| [Live deployment](deploy/numa/README.md) | Redeploy the live instances |
| [Product specification](docs/numa/SPEC.md) and [design](docs/numa/DESIGN.md) | Understand the decisions behind the web app |
| [Architecture](docs/02-architecture.md) and [decision records](docs/adr) | Understand the server |
| [Tax compliance](docs/04-tax-compliance.md) | Check how Indonesian tax rules are handled |
| [API guide](docs/developer-guide/api) | Connect other software |
| [Security policy](SECURITY.md) | Report a problem |

## License

[Apache License 2.0](LICENSE). Numa builds on [aplikasi-akunting](https://github.com/artivisi/aplikasi-akunting), copyright PT ArtiVisi Intermedia.
