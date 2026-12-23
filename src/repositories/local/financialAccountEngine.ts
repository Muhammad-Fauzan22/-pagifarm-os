import {db} from './db';
import {writeAuditLog} from './engine';
import {financialAccountSchema,type FinancialAccountInput} from '@/domain/financialAccounts';
import {hasPermission} from '@/domain/policies';
import type {StaffProfile} from '@/types/entities';
export async function saveFinancialAccount(input:FinancialAccountInput,actor:StaffProfile){
 if(!actor.isActive||actor.mustChangePassword||!hasPermission(actor.role,'finance.manage',!!actor.financeDelegated,actor.permissionOverrides))throw Object.assign(new Error('Akses ditolak.'),{status:403});
 const {id,expected,...fields}=financialAccountSchema.parse(input);
 return db.transaction('rw',db.financialAccounts,db.cashTransactions,db.auditLogs,async()=>{
  const old=await db.financialAccounts.get(id);
  if(old?(!expected||old.name!==expected.name||old.type!==expected.type||old.openingBalanceIdr!==expected.openingBalanceIdr||old.isActive!==expected.isActive):expected!==null)throw Error('Data telah berubah. Muat ulang.');
  if((await db.financialAccounts.toArray()).some(a=>a.id!==id&&a.name.trim().toLowerCase()===fields.name.toLowerCase()))throw Error('Nama akun sudah digunakan.');
  if(old&&(fields.openingBalanceIdr!==old.openingBalanceIdr||fields.type!==old.type)&&await db.cashTransactions.filter(t=>t.accountId===id||t.destinationAccountId===id).count())throw Error('Akun memiliki transaksi. Saldo awal dan tipe tidak dapat ditimpa; gunakan transaksi koreksi.');
  await db.financialAccounts.put({id,...fields});
  await writeAuditLog(actor,old?'UPDATE_FINANCIAL_ACCOUNT':'CREATE_FINANCIAL_ACCOUNT','financial_accounts',id,'Konfigurasi akun kas diperbarui.');
 });
}
