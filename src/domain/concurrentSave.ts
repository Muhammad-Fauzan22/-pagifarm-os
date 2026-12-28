/** Perintah yang aman disimpan walaupun orang lain baru menyimpan hal lain.
 * Syaratnya: punya nomor permintaan sehingga kiriman ganda tidak tercatat dua kali, atau memeriksa versi barisnya sendiri. */
const SAFE=new Set(['createMonitoringLogV2Tx','correctMonitoringTx','recordHarvestV2Tx','createNurseryBatchV2Tx','createPlantingV2Tx','createCashV2Tx','createSalesV2Tx','createPurchaseV2Tx','dispatchSalesPartialTx','receivePurchasePartialTx','payPurchaseV2Tx','recordSalesReturnTx','recordSupplierReceiptTx','editTaskRowTx','saveWorktableRow','notificationRead']);
export function mayRunConcurrently(command:string,args:unknown[]):boolean{
 if(SAFE.has(command))return true;
 // Hitung stok menyimpan selisih dari stok yang tampil di layar, jadi tidak boleh dijalankan bila stoknya sudah bergeser.
 const a=args[0] as {idempotencyKey?:unknown;type?:unknown}|undefined;
 return (command==='recordInventoryMovementTx'&&a?.type!=='STOCK_ADJUSTMENT'||command==='recordCustomerPaymentTx')&&typeof a?.idempotencyKey==='string'&&!!a.idempotencyKey.trim();
}
export const SAVE_ATTEMPTS=4;
