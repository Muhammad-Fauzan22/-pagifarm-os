import { describe, expect, it } from 'vitest';
import { cashSummaryForRange, inDateRange, isValidDateRange, jakartaDateOfTimestamp, monthToDate } from '@/domain/dateRange';
import { getJakartaTime } from '@/utils/format';
import { monitoringLogSchema } from '@/domain/validation';
import type { FinancialAccount, CashTransaction } from '@/types/entities';

const range = { start: '2026-12-01', end: '2026-12-18' };
describe('Periode laporan Jakarta', () => {
  it('mencakup kedua batas tanggal', () => {
    expect(inDateRange('2026-12-01', range)).toBe(true);
    expect(inDateRange('2026-12-18', range)).toBe(true);
    expect(inDateRange('2026-12-19', range)).toBe(false);
    expect(inDateRange('2026-11-30', range)).toBe(false);
    expect(inDateRange(null, range)).toBe(false);
  });
  it('menolak tanggal kalender tidak valid dan rentang terbalik', () => {
    expect(isValidDateRange({start:'2026-02-30',end:'2026-03-01'})).toBe(false);
    expect(isValidDateRange({start:'2026-12-19',end:'2026-12-18'})).toBe(false);
    expect(monthToDate('2026-12-18')).toEqual(range);
  });
  it('menggunakan hari dan jam WIB pada batas UTC', () => {
    expect(jakartaDateOfTimestamp('2026-12-17T16:59:59Z')).toBe('2026-12-17');
    expect(jakartaDateOfTimestamp('2026-12-17T17:00:00Z')).toBe('2026-12-18');
    expect(getJakartaTime(new Date('2026-12-17T17:00:00Z'))).toBe('00:00');
  });
  it('jam monitoring otomatis memenuhi validasi dan kosong tetap null', () => {
    const parsed = monitoringLogSchema.parse({
      inspectionDate: '2026-12-18', inspectionTime: getJakartaTime(new Date('2026-12-17T17:00:00Z')),
      shift:'PAGI',areaId:'A1',ph:null,ppm:null,ec:null,waterTempC:null,
      pumpCondition:'LANCAR',waterCirculation:'BAIK',gullyCleanliness:'BERSIH',areaCleanliness:'BERSIH',plantCondition:'SEHAT'
    });
    expect(parsed.ph).toBeNull();
    expect(parsed.ppm).toBeNull();
  });
  it('saldo awal periode mencakup transaksi sebelumnya dan mengabaikan draft/masa depan', () => {
    const accounts: FinancialAccount[] = [{id:'a',name:'Kas',type:'KAS_TUNAI',openingBalanceIdr:100000,isActive:true}];
    const tx = (date:string,type:CashTransaction['type'],amount:number,approvalStatus:CashTransaction['approvalStatus']='DISETUJUI') =>
      ({ transactionDate:date, type, amountIdr:amount, approvalStatus, accountId:'a' } as CashTransaction);
    const report = cashSummaryForRange(accounts, [
      tx('2026-11-30','PEMASUKAN',50000),tx('2026-12-01','PENGELUARAN',20000),
      tx('2026-12-18','PEMASUKAN',30000),tx('2026-12-19','PEMASUKAN',99999),tx('2026-12-18','PEMASUKAN',99999,'DRAFT'),
      tx('2026-12-18','TRANSFER_INTERNAL',20000),
    ], range);
    expect(report.openingBalanceIdr).toBe(150000);
    expect(report.cashInflowIdr).toBe(30000);
    expect(report.cashOutflowIdr).toBe(20000);
    expect(report.closingBalanceIdr).toBe(160000);
  });
});
