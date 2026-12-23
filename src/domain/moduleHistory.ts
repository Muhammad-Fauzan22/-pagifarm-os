export type HistoryRow = {file:string;source:string;row:number;values:(string|number|boolean|null)[]};
export type HistoryDataset = {module:string;code:string;title:string;columns:string[];rows:HistoryRow[];description:string;metrics:number[];dateColumn:number};
export function historyRows(d:HistoryDataset, start:string,end:string,query:string) {
 const q=query.trim().toLowerCase();
 return d.rows.filter(r=>{
   const date=d.dateColumn>=0?r.values[d.dateColumn]:null;
   if(d.dateColumn>=0&&((start&&(!date||String(date)<start))||(end&&(!date||String(date)>end))))return false;
   return !q||r.values.some(v=>String(v??'').toLowerCase().includes(q));
 });
}
export function historyMetric(rows:HistoryRow[],idx:number){const values=rows.map(r=>r.values[idx]).filter((v):v is number=>typeof v==='number'&&Number.isFinite(v));return {total:values.reduce((s,v)=>s+v,0),count:values.length};}
export function historyMonthly(rows:HistoryRow[], dateCol:number, metricCol:number){
 const values=new Map<string,number>();
 for(const r of rows){const day=r.values[dateCol],v=r.values[metricCol];if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day)||typeof v!=='number'||!Number.isFinite(v))continue;const month=day.slice(0,7);values.set(month,(values.get(month)||0)+v);}
 return [...values].map(([month,total])=>({month,total})).sort((a,b)=>a.month.localeCompare(b.month));
}
