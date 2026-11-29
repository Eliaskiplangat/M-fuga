import { tr } from './i18n'

export type Batch = { id: string; name: string; date: string; chicks: number; price: number; phases: number; bag_kg: number; closed_at?: string | null }
export type Entry = { id: string; batch_id: string; kind: string; date: string; label: string; qty: number; amount: number; note: string; by: string; pending?: boolean }
export type Field = { k: 'date' | 'label' | 'qty' | 'amount' | 'note'; l: string; t: 'date' | 'number' | 'text' | 'phase' | 'cat' | 'vacc' | 'sold' }

export const KINDS = ['feed', 'mort', 'weight', 'vacc', 'med', 'cost', 'slaughter', 'sale'] as const
export const phasesOf = (b: Batch) => (b.phases === 3 ? ['Starter', 'Grower', 'Finisher'] : ['Starter', 'Finisher'])
export const CATS = ['Water', 'Electricity', 'Labour', 'Litter / bedding', 'Fuel / transport', 'Heating (charcoal/gas)', 'Slaughter / processing', 'Rent / other']

// Sales are either dressed birds sold from the butchery, or live birds sold straight from the farm.
// Older entries with no label count as live sales.
export const SOLD_AS = ['Dressed (from butchery)', 'Live']
export const isDressed = (e: Entry) => e.label.startsWith('Dressed')

// Common broiler vaccination programme. Always confirm the schedule with your vet or local vaccine supplier.
export const VACC = [
  { day: 7, name: 'Newcastle + IB (HB1 / Lasota)' },
  { day: 14, name: 'Gumboro (IBD) first dose' },
  { day: 21, name: 'Gumboro (IBD) booster' },
  { day: 28, name: 'Newcastle (Lasota) booster' },
]
// Approximate target weights in kg by day (typical Ross 308 / Cobb 500 range; check your breed's guide)
export const GUIDE: [number, number][] = [[0, 0.04], [7, 0.19], [14, 0.48], [21, 0.95], [28, 1.55], [35, 2.25], [42, 2.95]]

export const money = (n: number) => 'KSh ' + Math.round(n).toLocaleString()
// A closed batch stops ageing on the day it was closed
export const ageDays = (b: Batch) => Math.max(0, Math.floor(((b.closed_at ? new Date(b.closed_at).getTime() : Date.now()) - new Date(b.date).getTime()) / 864e5))

export const SEC: Record<string, { t: string; req: 'label' | 'qty' | 'amount'; f: Field[]; row: (e: Entry) => [string, string, string] }> = {
  feed: { t: 'Feed', req: 'qty', f: [
    { k: 'date', l: 'Date', t: 'date' }, { k: 'label', l: 'Feed type', t: 'phase' },
    { k: 'qty', l: 'Bags', t: 'number' }, { k: 'amount', l: 'Price per bag', t: 'number' }],
    row: e => [tr('{type} feed', { type: tr(e.label) }), tr('{n} bags at {price}', { n: e.qty, price: money(e.amount) }), money(e.qty * e.amount)] },
  mort: { t: 'Deaths', req: 'qty', f: [
    { k: 'date', l: 'Date', t: 'date' }, { k: 'qty', l: 'Birds died', t: 'number' }, { k: 'note', l: 'Cause / note', t: 'text' }],
    row: e => [tr('{n} died', { n: e.qty }), e.note, ''] },
  weight: { t: 'Weight', req: 'qty', f: [
    { k: 'date', l: 'Date', t: 'date' }, { k: 'qty', l: 'Average weight (kg)', t: 'number' },
    { k: 'amount', l: 'Birds weighed', t: 'number' }, { k: 'note', l: 'Note', t: 'text' }],
    row: e => [tr('{n} kg average', { n: e.qty }), tr('{n} birds weighed', { n: e.amount || 0 }) + (e.note ? ', ' + e.note : ''), ''] },
  vacc: { t: 'Vaccines', req: 'label', f: [
    { k: 'date', l: 'Date given', t: 'date' }, { k: 'label', l: 'Vaccine', t: 'vacc' },
    { k: 'amount', l: 'Cost (optional)', t: 'number' }, { k: 'note', l: 'Note', t: 'text' }],
    row: e => [tr(e.label), e.note, e.amount ? money(e.amount) : ''] },
  med: { t: 'Medicines', req: 'label', f: [
    { k: 'date', l: 'Date', t: 'date' }, { k: 'label', l: 'Medicine', t: 'text' },
    { k: 'amount', l: 'Cost', t: 'number' }, { k: 'note', l: 'Note', t: 'text' }],
    row: e => [e.label, e.note, money(e.amount)] },
  cost: { t: 'Costs', req: 'amount', f: [
    { k: 'date', l: 'Date', t: 'date' }, { k: 'label', l: 'Category', t: 'cat' },
    { k: 'amount', l: 'Amount', t: 'number' }, { k: 'note', l: 'Note', t: 'text' }],
    row: e => [tr(e.label), e.note, money(e.amount)] },
  slaughter: { t: 'Butchery', req: 'qty', f: [
    { k: 'date', l: 'Date slaughtered', t: 'date' }, { k: 'qty', l: 'Birds slaughtered', t: 'number' },
    { k: 'note', l: 'Butchery / note', t: 'text' }],
    row: e => [tr('{n} slaughtered', { n: e.qty }), e.note, ''] },
  sale: { t: 'Sales', req: 'amount', f: [
    { k: 'date', l: 'Date', t: 'date' }, { k: 'label', l: 'Sold as', t: 'sold' },
    { k: 'qty', l: 'Birds sold', t: 'number' }, { k: 'amount', l: 'Money received', t: 'number' },
    { k: 'note', l: 'Buyer / note', t: 'text' }],
    row: e => [tr('{n} birds, {kind}', { n: e.qty, kind: isDressed(e) ? tr('dressed') : tr('live') }), e.note, money(e.amount)] },
}

export function stats(b: Batch, es: Entry[]) {
  const of = (k: string) => es.filter(e => e.kind === k)
  const sum = (a: Entry[], f: (e: Entry) => number) => a.reduce((t, e) => t + f(e), 0)
  const dead = sum(of('mort'), e => e.qty), slaughtered = sum(of('slaughter'), e => e.qty)
  const sales = of('sale')
  const dressedSold = sum(sales.filter(isDressed), e => e.qty), liveSold = sum(sales.filter(e => !isDressed(e)), e => e.qty)
  const sold = dressedSold + liveSold
  const bags = sum(of('feed'), e => e.qty), feedC = sum(of('feed'), e => e.qty * e.amount), chickC = b.chicks * b.price
  const medC = sum(of('med'), e => e.amount) + sum(of('vacc'), e => e.amount), othC = sum(of('cost'), e => e.amount)
  const tot = chickC + feedC + medC + othC, rev = sum(of('sale'), e => e.amount), surv = b.chicks - dead
  // Feed conversion ratio = feed eaten (kg) / weight gained (kg), estimated from the latest weighing
  const w = [...of('weight')].sort((p, q) => q.date.localeCompare(p.date))[0]
  const feedKg = bags * (b.bag_kg || 50)
  const gain = w ? w.qty * surv - 0.04 * b.chicks : 0
  return { dead, sold, slaughtered, dressedSold, liveSold, atButchery: slaughtered - dressedSold, bags, feedKg, feedC, chickC, medC, othC, tot, rev, avgW: w?.qty ?? 0,
    fcr: gain > 0 && feedKg > 0 ? feedKg / gain : 0,
    alive: surv - slaughtered - liveSold, avgBird: sold > 0 ? rev / sold : 0, mp: b.chicks ? (dead / b.chicks) * 100 : 0, profit: rev - tot, cpb: surv > 0 ? tot / surv : 0 }
}

export type Reminder = { name: string; day: number; diff: number; status: 'overdue' | 'today' | 'soon' }
export function reminders(b: Batch, es: Entry[]): Reminder[] {
  if (b.closed_at) return []
  const age = ageDays(b)
  const done = new Set(es.filter(e => e.kind === 'vacc').map(e => e.label))
  return VACC.filter(v => !done.has(v.name) && v.day - age <= 3).map(v => ({
    name: v.name, day: v.day, diff: v.day - age,
    status: v.day < age ? 'overdue' : v.day === age ? 'today' : 'soon',
  }))
}
