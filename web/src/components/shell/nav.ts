import {
  ArrowDownLeft, ArrowsLeftRight, ArrowUpRight, Buildings, ChartBar, FileText, GearSix, House, NotePencil, Package, Percent,
  Receipt, Scroll, Storefront, Toolbox, Users, UsersThree, Wallet, type Icon,
} from '@phosphor-icons/react'

export interface NavItem {
  to: string
  label: string
  icon: Icon
  /** Any one of these shows the item. */
  perm: string[]
}

export const SECTIONS: NavItem[] = [
  { to: '/', label: 'Home', icon: House, perm: ['DASHBOARD_VIEW'] },
  { to: '/money', label: 'Transactions', icon: Wallet, perm: ['TRANSACTION_VIEW'] },
  { to: '/sales', label: 'Sales', icon: Receipt, perm: ['INVOICE_VIEW'] },
  { to: '/purchases', label: 'Purchases', icon: Storefront, perm: ['BILL_VIEW'] },
  { to: '/stock', label: 'Stock', icon: Package, perm: ['PRODUCT_VIEW', 'ASSET_VIEW'] },
  { to: '/team', label: 'Team', icon: UsersThree, perm: ['EMPLOYEE_VIEW', 'PAYROLL_VIEW'] },
  { to: '/taxes', label: 'Taxes', icon: Percent, perm: ['TAX_REPORT_VIEW', 'TAX_CALENDAR_VIEW'] },
  { to: '/insights', label: 'Insights', icon: ChartBar, perm: ['REPORT_VIEW'] },
]
export const TOOLS: NavItem = { to: '/preferences/tools', label: 'Tools', icon: Toolbox, perm: [] }
export const SETTINGS: NavItem = { to: '/preferences', label: 'Settings', icon: GearSix, perm: ['SETTINGS_VIEW', 'ACCOUNT_VIEW', 'ALERT_VIEW'] }
/** Only for people who have no company dashboard (role EMPLOYEE). */
export const MY_PAY: NavItem = { to: '/me', label: 'My pay', icon: Wallet, perm: ['OWN_PAYSLIP_VIEW'] }

/** A New action opens `to`; the feature reads `?new=` and shows its FormSheet. */
export const NEW_ACTIONS: (NavItem & { key: string })[] = [
  { key: 'money-in', to: '/money?new=in', label: 'Money in', icon: ArrowDownLeft, perm: ['TRANSACTION_CREATE'] },
  { key: 'money-out', to: '/money?new=out', label: 'Money out', icon: ArrowUpRight, perm: ['TRANSACTION_CREATE'] },
  { key: 'transfer', to: '/money?new=transfer', label: 'Move money', icon: ArrowsLeftRight, perm: ['TRANSACTION_CREATE'] },
  { key: 'journal', to: '/money?new=journal', label: 'Manual journal', icon: NotePencil, perm: ['TRANSACTION_CREATE'] },
  { key: 'quote', to: '/sales?new=quote', label: 'Quote', icon: Scroll, perm: ['INVOICE_CREATE'] },
  { key: 'invoice', to: '/sales?new=invoice', label: 'Invoice', icon: FileText, perm: ['INVOICE_CREATE'] },
  { key: 'bill', to: '/purchases?new=bill', label: 'Bill', icon: Receipt, perm: ['BILL_CREATE'] },
  { key: 'customer', to: '/sales/customers?new=customer', label: 'Customer', icon: Users, perm: ['CLIENT_CREATE'] },
  { key: 'vendor', to: '/purchases/vendors?new=vendor', label: 'Vendor', icon: Buildings, perm: ['VENDOR_CREATE'] },
]
