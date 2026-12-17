function summarize(data, zone, today) {
  const areas = data.areas.filter(a => zone === '*' || a.zone === zone)
  const codes = new Set(areas.map(a => a.code))
  const cycles = data.cycles.filter(c => codes.has(c.area))
  const month = today.slice(0,7)
  const active = cycles.filter(c => c.active)
  const inMonth = date => date?.slice(0,7) === month
  const planned = cycles.filter(c => inMonth(c.date) && c.grams != null)
  const actual = cycles.flatMap(c => c.harvests).filter(h => inMonth(h.date) && h.date <= today)
  const sum = (rows,key) => rows.reduce((s,r) => s+r[key],0)
  const weeks = Array.from({length:5},(_,i) => {
    const during = r => Math.floor((Number(r.date.slice(-2))-1)/7) === i
    return [sum(planned.filter(during),'grams'),sum(actual.filter(during),'grams')]
  })
  return {
    areas:areas.length, plants:sum(active,'remaining'), active:active.length,
    planned:sum(planned,'grams'), actual:sum(actual,'grams'),
    open:data.issues.filter(i => codes.has(i.area) && !i.closed).length,
    incomplete:active.filter(c => !c.date || c.grams == null).length,
    queue:active.filter(c => c.date && c.grams != null).sort((a,b) =>
      a.date.localeCompare(b.date) || a.id.localeCompare(b.id)).map(c=>c.id),
    weeks
  }
}
if (typeof module !== 'undefined') module.exports = summarize
