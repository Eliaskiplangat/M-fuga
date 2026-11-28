export type Batch = { id: string; name: string; date: string; chicks: number; price: number; phases: number }
export type Entry = { id: string; batch_id: string; kind: string; date: string; label: string; qty: number; amount: number; note: string; by: string }
export type Field = { k: 'date' | 'label' | 'qty' | 'amount' | 'note'; l: string; t: 'date' | 'number' | 'text' | 'phase' | 'cat' }

export const KINDS = ['feed', 'mort', 'med', 'cost', 'sale'] as const
export const phasesOf = (b: Batch) => (b.phases === 3 ? ['Starter', 'Grower', 'Finisher'] : ['Starter', 'Finisher'])
export const CATS = ['Water', 'Electricity', 'Labour', 'Litter / bedding', 'Fuel / transport', 'Heating (charcoal/gas)', 'Rent / other']
export const money = (n: number) => 'KSh ' + Math.round(n).toLocaleString()
export const ageDays = (b: Batch) => Math.max(0, Math.floor((Date.now() - new Date(b.date).getTime()) / 864e5))

// How each record type maps onto the shared "entries" table
export const SEC: Record<string, { t: string; req: 'label' | 'qty' | 'amount'; f: Field[]; row: (e: Entry) => [string, string, string] }> = {
  feed: { t: 'Feed', req: 'qty', f: [
    { k: 'date', l: 'Date', t: 'date' }, { k: 'label', l: 'Feed type', t: 'phase' },
    { k: 'qty', l: 'Bags', t: 'number' }, { k: 'amount', l: 'Price per bag', t: 'number' }],
    row: e => [`${e.label} feed`, `${e.qty} bags at ${money(e.amount)}`, money(e.qty * e.amount)] },
  mort: { t: 'Mortality', req: 'qty', f: [
    { k: 'date', l: 'Date', t: 'date' }, { k: 'qty', l: 'Birds died', t: 'number' }, { k: 'note', l: 'Cause / note', t: 'text' }],
    row: e => [`${e.qty} died`, e.note, ''] },
  med: { t: 'Medication', req: 'label', f: [
    { k: 'date', l: 'Date', t: 'date' }, { k: 'label', l: 'Medicine / vaccine', t: 'text' },
    { k: 'amount', l: 'Cost', t: 'number' }, { k: 'note', l: 'Note', t: 'text' }],
    row: e => [e.label, e.note, money(e.amount)] },
  cost: { t: 'Other costs', req: 'amount', f: [
    { k: 'date', l: 'Date', t: 'date' }, { k: 'label', l: 'Category', t: 'cat' },
    { k: 'amount', l: 'Amount', t: 'number' }, { k: 'note', l: 'Note', t: 'text' }],
    row: e => [e.label, e.note, money(e.amount)] },
  sale: { t: 'Sales', req: 'amount', f: [
    { k: 'date', l: 'Date', t: 'date' }, { k: 'qty', l: 'Birds sold', t: 'number' },
    { k: 'amount', l: 'Total received', t: 'number' }, { k: 'note', l: 'Buyer / note', t: 'text' }],
    row: e => [`${e.qty} birds`, e.note, money(e.amount)] },
}

export function stats(b: Batch, es: Entry[]) {
  const of = (k: string) => es.filter(e => e.kind === k)
  const sum = (a: Entry[], f: (e: Entry) => number) => a.reduce((t, e) => t + f(e), 0)
  const dead = sum(of('mort'), e => e.qty), sold = sum(of('sale'), e => e.qty)
  const feedC = sum(of('feed'), e => e.qty * e.amount), chickC = b.chicks * b.price
  const medC = sum(of('med'), e => e.amount), othC = sum(of('cost'), e => e.amount)
  const tot = chickC + feedC + medC + othC, rev = sum(of('sale'), e => e.amount), surv = b.chicks - dead
  return { dead, sold, feedC, chickC, medC, othC, tot, rev, bags: sum(of('feed'), e => e.qty),
    alive: surv - sold, mp: b.chicks ? (dead / b.chicks) * 100 : 0, profit: rev - tot, cpb: surv > 0 ? tot / surv : 0 }
}
