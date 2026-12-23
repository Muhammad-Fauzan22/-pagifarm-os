import {cashLedgerAmount} from '@/domain/calculations';
import React from 'react';
import {Link} from 'react-router-dom';
import {ArrowUpRight} from 'lucide-react';
import {ResponsiveContainer,BarChart,Bar,XAxis,YAxis,CartesianGrid,Tooltip,Legend,Cell} from 'recharts';
import {Card} from '@/components/ui';
import {useApp} from '@/app/providers/AppContext';
import type {HarvestRecord,MonitoringLog,Incident,CashTransaction} from '@/types/entities';
import {monitoringPhaseDailyTrend} from '@/domain/monitoringMeasurements';
import {WaterQualityTrend} from '@/features/monitoring/WaterQualityTrend';
import {formatCurrency} from '@/utils/format';
import {inDateRange,type DateRange} from '@/domain/dateRange';

export const ChartLink:React.FC<{to:string;title:string;children:React.ReactNode}>=({to,title,children})=><Link to={to} aria-label={'Buka detail '+title} className="block rounded-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-forest hover:shadow-md transition-shadow min-w-0"><div className="relative"><span className="absolute top-3 right-3 text-forest z-10 pointer-events-none"><ArrowUpRight className="w-4 h-4"/></span>{children}</div></Link>;
export function DashboardAnalytics({harvests,monitoring,incidents,transactions,range}:{harvests:HarvestRecord[];monitoring:MonitoringLog[];incidents:Incident[];transactions:CashTransaction[];range:DateRange}){
 const {can}=useApp();
 const harvest=harvests.filter(h=>inDateRange(h.harvestDate,range)).sort((a,b)=>a.harvestDate.localeCompare(b.harvestDate)).map(h=>({label:h.harvestCode,bruto:h.grossWeightGrams/1000,layak:h.saleableWeightGrams/1000,reject:h.rejectedWeightGrams/1000}));
 const water=monitoringPhaseDailyTrend(monitoring.filter(m=>inDateRange(m.inspectionDate,range)));
 const risk=['RENDAH','SEDANG','TINGGI'].map((r,i)=>({label:['Rendah','Sedang','Tinggi'][i],jumlah:incidents.filter(x=>x.riskLevel===r&&inDateRange(x.detectedAt.slice(0,10),range)).length}));
 const grouped=new Map<string,{kategori:string;pemasukan:number;pengeluaran:number}>();
 for(const t of transactions.filter(t=>t.approvalStatus==='DISETUJUI'&&inDateRange(t.transactionDate,range))){const v=grouped.get(t.category)||{kategori:t.category,pemasukan:0,pengeluaran:0};if(t.type==='PEMASUKAN')v.pemasukan+=cashLedgerAmount(t);if(t.type==='PENGELUARAN')v.pengeluaran+=cashLedgerAmount(t);grouped.set(t.category,v);}
 const cash=[...grouped.values()];
 const tile=(title:string,desc:string,to:string,content:React.ReactNode)=> <ChartLink to={to} title={title}><Card className="min-w-0"><h3 className="font-semibold text-sm pr-8">{title}</h3><p className="text-xs text-ink-muted mt-1 mb-3">{desc}</p><div className="w-full h-64">{content}</div></Card></ChartLink>;
 const blank=<div className="h-full flex items-center justify-center text-sm text-ink-muted">Belum ada data pada periode ini.</div>;
 return <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
 {can('harvest.view')&&tile('Realisasi panen per batch (kg)','Bruto, hasil layak jual, dan reject','/realisasi-panen',harvest.length?<ResponsiveContainer><BarChart data={harvest}><CartesianGrid strokeDasharray="3 3" opacity={.2}/><XAxis dataKey="label" tick={{fontSize:10}}/><YAxis tick={{fontSize:10}}/><Tooltip/><Legend wrapperStyle={{fontSize:11}}/><Bar dataKey="bruto" name="Bruto" fill="#64748b"/><Bar dataKey="layak" name="Layak jual" fill="#166534"/><Bar dataKey="reject" name="Reject" fill="#dc2626"/></BarChart></ResponsiveContainer>:blank)}
 {can('monitoring.record')&&tile('Tren kualitas air (pH & PPM)','Rata-rata sebelum, sesudah, dan riwayat tanpa fase','/monitoring',<WaterQualityTrend data={water}/>)}
 {can('incidents.view')&&tile('Distribusi temuan per risiko','Jumlah temuan pada periode terpilih','/temuan',<ResponsiveContainer><BarChart data={risk}><CartesianGrid strokeDasharray="3 3" opacity={.2}/><XAxis dataKey="label"/><YAxis allowDecimals={false}/><Tooltip/><Bar dataKey="jumlah" name="Temuan">{risk.map((r,i)=><Cell key={r.label} fill={['#16a34a','#d97706','#dc2626'][i]}/>)}</Bar></BarChart></ResponsiveContainer>)}
 {can('finance.view')&&tile('Arus kas per kategori','Pemasukan & pengeluaran yang disetujui','/analisis-keuangan',cash.length?<ResponsiveContainer><BarChart data={cash}><CartesianGrid strokeDasharray="3 3" opacity={.2}/><XAxis dataKey="kategori" tick={{fontSize:10}}/><YAxis tick={{fontSize:10}}/><Tooltip formatter={(v:number)=>formatCurrency(v)}/><Legend wrapperStyle={{fontSize:11}}/><Bar dataKey="pemasukan" fill="#166534" name="Pemasukan"/><Bar dataKey="pengeluaran" fill="#dc2626" name="Pengeluaran"/></BarChart></ResponsiveContainer>:blank)}
 </section>;
}
