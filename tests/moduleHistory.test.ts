import {describe,expect,it} from 'vitest';
import {historyRows,historyMetric,historyMonthly,type HistoryDataset} from '../src/domain/moduleHistory';
const rows=[{file:'source.xlsx',source:'S',row:2,values:['2026-08-01','A',2]},{file:'source.xlsx',source:'S',row:3,values:['2026-08-31','B',null]},{file:'source.xlsx',source:'S',row:4,values:['2026-09-01','C',3]},{file:'source.xlsx',source:'S',row:5,values:[null,'D',4]}];
const d:HistoryDataset={module:'sales',code:'history',title:'test',columns:['Date','Name','Value'],rows,description:'',metrics:[2],dateColumn:0};
describe('historical data presentation',()=>{
 it('uses inclusive dates and keeps undated rows only in all-history',()=>{expect(historyRows(d,'2026-08-01','2026-08-31','')).toHaveLength(2);expect(historyRows(d,'','','')).toHaveLength(4);});
 it('matches text search',()=>expect(historyRows(d,'','','c').map(x=>x.row)).toEqual([4]));
 it('does not convert missing to zero',()=>expect(historyMetric(rows,2)).toEqual({total:9,count:3}));
 it('aggregates only dated numeric observations',()=>expect(historyMonthly(rows,0,2)).toEqual([{month:'2026-08',total:2},{month:'2026-09',total:3}]));
});
