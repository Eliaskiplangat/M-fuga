import * as XLSX from 'xlsx'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { SEC, stats, ageDays, type Batch, type Entry } from './calc'
import { tr } from './i18n'

const summary = (b: Batch, es: Entry[]) => {
  const s = stats(b, es)
  return [
    ['Batch', b.name], ['Arrival date', b.date], ['Closed on', b.closed_at || 'still open'], ['Age (days)', ageDays(b)], ['Chicks in', b.chicks],
    ['Price per chick', b.price], ['Feeding programme', `${b.phases}-phase`], ['Total deaths', s.dead],
    ['Mortality %', s.mp.toFixed(1)], ['Birds slaughtered', s.slaughtered], ['Birds sold from butchery', s.dressedSold], ['Birds sold live', s.liveSold], ['Still at butchery', s.atButchery], ['Average money per bird sold', Math.round(s.avgBird)], ['Feed bags used', s.bags], ['Bag size (kg)', b.bag_kg || 50],
    ['Chick cost', s.chickC], ['Feed cost', s.feedC], ['Medicine and vaccine cost', s.medC], ['Other costs', s.othC],
    ['Total cost', s.tot], ['Revenue', s.rev], ['Profit / loss', s.profit], ['Cost per surviving bird', Math.round(s.cpb)], ['Latest average weight (kg)', s.avgW || 'none'], ['Feed conversion ratio', s.fcr ? s.fcr.toFixed(2) : 'needs weight and feed data'],
  ] as [string, string | number][]
}
function table(kind: string, es: Entry[]) {
  const c = SEC[kind]
  return es.filter(e => e.kind === kind).sort((a, b) => a.date.localeCompare(b.date)).map(e => {
    const o: Record<string, string | number> = {}
    c.f.forEach(f => { const v = e[f.k]; o[tr(f.l)] = typeof v === 'string' ? tr(v) : v })
    if (kind === 'feed') o[tr('Cost')] = e.qty * e.amount
    o[tr('Recorded by')] = e.by
    return o
  })
}
const fname = (b: Batch) => `broiler-${b.name.replace(/\W+/g, '-')}-${new Date().toISOString().slice(0, 10)}`

export function toExcel(b: Batch, es: Entry[]) {
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summary(b, es).map(([a, v]) => ({ [tr('Item')]: tr(a), [tr('Value')]: typeof v === 'string' ? tr(v) : v }))), tr('Summary'))
  for (const k of Object.keys(SEC)) {
    const rows = table(k, es)
    if (rows.length) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), tr(SEC[k].t).slice(0, 30))
  }
  XLSX.writeFile(wb, fname(b) + '.xlsx')
}

export function toPdf(b: Batch, es: Entry[]) {
  const d = new jsPDF()
  d.setFontSize(16); d.text(tr('Broiler batch report: {name}', { name: b.name }), 14, 16)
  autoTable(d, { startY: 22, head: [[tr('Item'), tr('Value')]], body: summary(b, es).map(([a, v]) => [tr(a), tr(String(v))]) })
  for (const k of Object.keys(SEC)) {
    const rows = table(k, es)
    if (!rows.length) continue
    const y = (d as any).lastAutoTable.finalY
    d.setFontSize(12); d.text(tr(SEC[k].t), 14, y + 10)
    autoTable(d, { startY: y + 13, head: [Object.keys(rows[0])], body: rows.map(r => Object.values(r).map(String)) })
  }
  d.save(fname(b) + '.pdf')
}
