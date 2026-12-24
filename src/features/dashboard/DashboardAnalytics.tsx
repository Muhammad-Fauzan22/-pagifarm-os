import {cashLedgerAmount} from '@/domain/calculations';
import React from 'react';
import {ResponsiveContainer,BarChart,Bar,XAxis,YAxis,CartesianGrid,Tooltip,Legend,Cell} from 'recharts';
import {Card} from '@/components/ui';
import {useApp} from '@/app/providers/AppContext';
import type {HarvestRecord,MonitoringLog,Incident,CashTransaction} from '@/types/entities';
import {monitoringPhaseDailyTrend} from '@/domain/monitoringMeasurements';
import {WaterQualityTrend} from '@/features/monitoring/WaterQualityTrend';
import {formatCurrency} from '@/utils/format';
import {dayOf,inDateRange,type DateRange} from '@/domain/dateRange';
import {Dated} from '@/components/ui/DateMenu';

export function DashboardAnalytics({harvests,monitoring,incidents,transactions}:{harvests:HarvestRecord[];monitoring:MonitoringLog[];incidents:Incident[];transactions:CashTransaction[]}){
 const {can}=useApp();
 const forRange=(range:DateRange)=>{
 const harvest=harvests.filter(h=>inDateRange(h.harvestDate,range)).sort((a,b)=>a.harvestDate.localeCompare(b.harvestDate)).map(h=>({label:h.harvestCode,bruto:h.grossWeightGrams/1000,layak:h.saleableWeightGrams/1000,reject:h.rejectedWeightGrams/1000}));
 const water=monitoringPhaseDailyTrend(monitoring.filter(m=>inDateRange(m.inspectionDate,range)));
 const risk=['RENDAH','SEDANG','TINGGI'].map((r,i)=>({label:['Rendah','Sedang','Tinggi'][i],jumlah:incidents.filter(x=>x.riskLevel===r&&inDateRange(dayOf(x.detectedAt),range)).length}));
 const grouped=new Map<string,{kategori:string;pemasukan:number;pengeluaran:number}>();
 for(const t of transactions.filter(t=>t.approvalStatus==='DISETUJUI'&&inDateRange(t.transactionDate,range))){const v=grouped.get(t.category)||{kategori:t.category,pemasukan:0,pengeluaran:0};if(t.type==='PEMASUKAN')v.pemasukan+=cashLedgerAmount(t);if(t.type==='PENGELUARAN')v.pengeluaran+=cashLedgerAmount(t);grouped.set(t.category,v);}
 const cash=[...grouped.values()];
 return {harvest,water,risk,cash};
 };
 const tile=(title:string,desc:string,to:string,content:(data:ReturnType<typeof forRange>)=>React.ReactNode)=><Card className="min-w-0"><Dated title={title} desc={desc} to={to} level={3}>{range=><div className="w-full h-64">{content(forRange(range))}</div>}</Dated></Card>;
 const blank=<div className="h-full flex items-center justify-center text-sm text-ink-muted">Belum ada data pada periode ini.</div>;
 return <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
 {can('harvest.view')&&tile('Realisasi panen per batch (kg)','Bruto, hasil layak jual, dan tidak layak','/realisasi-panen',({harvest})=>harvest.length?<ResponsiveContainer><BarChart data={harvest}><CartesianGrid strokeDasharray="3 3" opacity={.2}/><XAxis dataKey="label" tick={{fontSize:10}}/><YAxis tick={{fontSize:10}}/><Tooltip/><Legend wrapperStyle={{fontSize:11}}/><Bar dataKey="bruto" name="Bruto" fill="#64748b"/><Bar dataKey="layak" name="Layak jual" fill="#166534"/><Bar dataKey="reject" name="Tidak layak" fill="#dc2626"/></BarChart></ResponsiveContainer>:blank)}
 {can('monitoring.record')&&tile('Tren kualitas air (pH & PPM)','Rata-rata sebelum, sesudah, dan riwayat tanpa fase','/monitoring',({water})=><WaterQualityTrend data={water}/>)}
 {can('incidents.view')&&tile('Distribusi temuan per risiko','Jumlah temuan pada periode terpilih','/temuan',({risk})=><ResponsiveContainer><BarChart data={risk}><CartesianGrid strokeDasharray="3 3" opacity={.2}/><XAxis dataKey="label"/><YAxis allowDecimals={false}/><Tooltip/><Bar dataKey="jumlah" name="Temuan">{risk.map((r,i)=><Cell key={r.label} fill={['#16a34a','#d97706','#dc2626'][i]}/>)}</Bar></BarChart></ResponsiveContainer>)}
 {can('finance.view')&&tile('Arus kas per kategori','Pemasukan & pengeluaran yang disetujui','/analisis-keuangan',({cash})=>cash.length?<ResponsiveContainer><BarChart data={cash}><CartesianGrid strokeDasharray="3 3" opacity={.2}/><XAxis dataKey="kategori" tick={{fontSize:10}}/><YAxis tick={{fontSize:10}}/><Tooltip formatter={(v:number)=>formatCurrency(v)}/><Legend wrapperStyle={{fontSize:11}}/><Bar dataKey="pemasukan" fill="#166534" name="Pemasukan"/><Bar dataKey="pengeluaran" fill="#dc2626" name="Pengeluaran"/></BarChart></ResponsiveContainer>:blank)}
 </section>;
}
