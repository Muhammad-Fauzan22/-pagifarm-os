import {z} from 'zod';
export const financialAccountSchema=z.strictObject({id:z.uuid(),expected:z.object({name:z.string(),type:z.enum(['KAS_TUNAI','REKENING_BANK','EWALLET']),openingBalanceIdr:z.number().int().nonnegative(),isActive:z.boolean()}).nullable(),name:z.string().trim().min(2).max(100),type:z.enum(['KAS_TUNAI','REKENING_BANK','EWALLET']),openingBalanceIdr:z.number().int().min(0).max(1e12),isActive:z.boolean()});
export type FinancialAccountInput=z.input<typeof financialAccountSchema>;
