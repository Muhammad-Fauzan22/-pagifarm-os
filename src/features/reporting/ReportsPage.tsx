import {Tabs} from '@/components/ui/Tabs';
import {useSearchParams} from 'react-router-dom';
import {useApp} from '@/app/providers/AppContext';
import {PageHeader} from '@/components/ui';
import {ReportingPage} from './ReportingPage';
import {WeeklySummary} from './WeeklySummary';
import {ProfitPanel} from './ProfitPanel';
import {SowingPanel} from './SowingPanel';

/** Laporan: ringkasan pemilik lebih dulu, lalu untung, rencana semai, dan grafik beserta unduhannya. */
export function ReportsPage(){
 const {can}=useApp(),[params,setParams]=useSearchParams();
 const tabs=[{k:'ringkasan',l:'Ringkasan mingguan',ok:true,page:<WeeklySummary/>},{k:'untung',l:'Untung',ok:can('finance.view'),page:<ProfitPanel/>},{k:'semai',l:'Rencana semai',ok:can('sales.view')&&can('forecast.view'),page:<SowingPanel/>},{k:'grafik',l:'Grafik & unduhan',ok:true,page:<ReportingPage embedded/>}].filter(t=>t.ok);
 const open=tabs.find(t=>t.k===params.get('tab'))??tabs[0];
 return <div className="space-y-5"><PageHeader title="Laporan" subtitle="Keadaan minggu ini, untung, rencana semai, dan laporan yang bisa diunduh."/>
  <Tabs label="Bagian laporan" value={open.k} options={tabs} onChange={k=>setParams({tab:k},{replace:true})}/>
  {open.page}</div>;
}
export default ReportsPage;
