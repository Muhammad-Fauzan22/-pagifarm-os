import {z} from 'zod';
import {addCalendarDays} from '@/utils/format';
export const REPEAT_LABELS={HARIAN:'Setiap hari',MINGGUAN:'Setiap minggu',BULANAN:'Setiap bulan'} as const;
export type RepeatEvery=keyof typeof REPEAT_LABELS;
/** day menyimpan tanggal aslinya, supaya tugas tanggal 31 kembali ke tanggal 31 setelah bulan yang lebih pendek. */
export interface TaskRepeat {every:RepeatEvery;day:number}
export interface TaskStep {text:string;done:boolean}
export const repeatSchema=z.strictObject({every:z.enum(['HARIAN','MINGGUAN','BULANAN']),day:z.number().int().min(1).max(31)}).nullable();
export const stepsSchema=z.array(z.strictObject({text:z.string().trim().min(1).max(200),done:z.boolean()})).max(30);
const nextMonth=(date:string,day:number)=>{const [y,m]=date.split('-').map(Number),last=new Date(Date.UTC(y,m+1,0)).getUTCDate();return new Date(Date.UTC(y,m,Math.min(day,last))).toISOString().slice(0,10);};
/** Tenggat berikutnya. Yang sudah terlewat tidak ditumpuk: langsung ke jadwal pertama setelah hari ini. */
export function nextDue(due:string,repeat:TaskRepeat,today:string):string{
 let next=due;
 do next=repeat.every==='HARIAN'?addCalendarDays(next,1):repeat.every==='MINGGUAN'?addCalendarDays(next,7):nextMonth(next,repeat.day);while(next<=today);
 return next;
}
/** Satu baris menjadi satu langkah; yang teksnya sama tetap tercentang. */
export const stepsFromText=(text:string,old:TaskStep[]=[]):TaskStep[]=>text.split('\n').map(s=>s.trim()).filter(Boolean).map(t=>({text:t,done:!!old.find(o=>o.text===t)?.done}));
