import { trackCriticalWork } from '@/features/updates/criticalWork';
import * as local from './engine';
import {editTaskRowTx as editTaskLocal,setTaskStatusTx as setTaskStatusLocal,setTaskStepTx as setTaskStepLocal} from './taskRowEngine';
import {correctIncidentTx as correctIncidentLocal} from './incidentCorrectionEngine';
import {editOperationalRowTx as editOperationalLocal} from './operationalRowEngine';
import * as monitoringCorrections from './monitoringCorrectionEngine';
import * as master from './masterDataEngine';
import * as demoMaster from './demoMasterCreateEngine';
import * as returns from './salesReturnEngine';
import * as commerce from './commerceEngine';
import * as receipts from './supplierReceiptEngine';
import { isCloud, cloudCommand } from '../cloud/client';
export { SESSION_TTL_MS, MAX_LOGIN_FAILURES, ensureDemoDataSeeded, hasOwnerWithPassword, clearDemoDatabase, resetDemoDatabase, writeAuditLog, setupInitialOwnerTx, validateSessionToken, revokeSessionToken, authenticateUser, changeOwnPasswordTx, reconcileInventoryBalance } from './engine';
export const createPlantingCycleTx: typeof local.createPlantingCycleTx = (...args) => isCloud ? cloudCommand('createPlantingCycleTx', args) : trackCriticalWork(() => local.createPlantingCycleTx(...args));
export const recordHarvestTx: typeof local.recordHarvestTx = (...args) => isCloud ? cloudCommand('recordHarvestTx', args) : trackCriticalWork(() => local.recordHarvestTx(...args));
export const recordInventoryMovementTx: typeof local.recordInventoryMovementTx = (...args) => isCloud ? cloudCommand('recordInventoryMovementTx', args) : trackCriticalWork(() => local.recordInventoryMovementTx(...args));
export const recordCustomerPaymentTx: typeof local.recordCustomerPaymentTx = (...args) => isCloud ? cloudCommand('recordCustomerPaymentTx', args) : trackCriticalWork(() => local.recordCustomerPaymentTx(...args));
export const reverseCashTransactionTx: typeof local.reverseCashTransactionTx = (...args) => isCloud ? cloudCommand('reverseCashTransactionTx', args) : trackCriticalWork(() => local.reverseCashTransactionTx(...args));
export const updateIncidentStatusTx: typeof local.updateIncidentStatusTx = (...args) => isCloud ? cloudCommand('updateIncidentStatusTx', args) : trackCriticalWork(() => local.updateIncidentStatusTx(...args));
export const createSalesOrderTx: typeof local.createSalesOrderTx = (...args) => isCloud ? cloudCommand('createSalesOrderTx', args) : trackCriticalWork(() => local.createSalesOrderTx(...args));
export const createPurchaseTx: typeof local.createPurchaseTx = (...args) => isCloud ? cloudCommand('createPurchaseTx', args) : trackCriticalWork(() => local.createPurchaseTx(...args));
export const createPackingBatchTx: typeof local.createPackingBatchTx = (...args) => isCloud ? cloudCommand('createPackingBatchTx', args) : trackCriticalWork(() => local.createPackingBatchTx(...args));
export const createNurseryBatchTx: typeof local.createNurseryBatchTx = (...args) => isCloud ? cloudCommand('createNurseryBatchTx', args) : trackCriticalWork(() => local.createNurseryBatchTx(...args));
export const createMonitoringLogTx: typeof local.createMonitoringLogTx = (...args) => isCloud ? cloudCommand('createMonitoringLogTx', args) : trackCriticalWork(() => local.createMonitoringLogTx(...args));
export const createMonitoringLogV2Tx: typeof local.createMonitoringLogV2Tx = (...args) => isCloud ? cloudCommand('createMonitoringLogV2Tx', args) : trackCriticalWork(() => local.createMonitoringLogV2Tx(...args));
export const createTaskTx: typeof local.createTaskTx = (...args) => isCloud ? cloudCommand('createTaskTx', args) : trackCriticalWork(() => local.createTaskTx(...args));
export const updateUserRoleTx: typeof local.updateUserRoleTx = (...args) => isCloud ? cloudCommand('updateUserRoleTx', args) : trackCriticalWork(() => local.updateUserRoleTx(...args));
export const updateAreaVerificationTx: typeof local.updateAreaVerificationTx = (...args) => isCloud ? cloudCommand('updateAreaVerificationTx', args) : trackCriticalWork(() => local.updateAreaVerificationTx(...args));
export const createUserTx: typeof local.createUserTx = (...args) => isCloud ? cloudCommand('createUserTx', args) : trackCriticalWork(() => local.createUserTx(...args));
export const resetUserPasswordTx: typeof local.resetUserPasswordTx = (...args) => isCloud ? cloudCommand('resetUserPasswordTx', args) : trackCriticalWork(() => local.resetUserPasswordTx(...args));
export const toggleUserActiveTx: typeof local.toggleUserActiveTx = (...args) => isCloud ? cloudCommand('toggleUserActiveTx', args) : trackCriticalWork(() => local.toggleUserActiveTx(...args));
export const updateUserPermissionsTx: typeof local.updateUserPermissionsTx = (...args) => isCloud ? cloudCommand('updateUserPermissionsTx', args) : trackCriticalWork(() => local.updateUserPermissionsTx(...args));
export const createNotificationDirectiveTx: typeof local.createNotificationDirectiveTx = (...args) => isCloud ? cloudCommand('createNotificationDirectiveTx', args) : trackCriticalWork(() => local.createNotificationDirectiveTx(...args));
export const createSupplier: typeof demoMaster.createSupplierTx = (...args) => isCloud ? cloudCommand('createSupplier',[args[0]]) : trackCriticalWork(() => demoMaster.createSupplierTx(...args));
export const createInventoryItem: typeof demoMaster.createInventoryItemTx = (...args) => isCloud ? cloudCommand('createInventoryItem',[args[0]]) : trackCriticalWork(() => demoMaster.createInventoryItemTx(...args));

export const createNurseryBatchV2Tx: typeof local.createNurseryBatchV2Tx = (...args) => isCloud ? cloudCommand('createNurseryBatchV2Tx',[args[0]]) : trackCriticalWork(() => local.createNurseryBatchV2Tx(...args));
export const recordHarvestV2Tx: typeof local.recordHarvestV2Tx = (...args) => isCloud ? cloudCommand('recordHarvestV2Tx',[args[0]]) : trackCriticalWork(() => local.recordHarvestV2Tx(...args));
export const setHarvestGradeDispositionTx: typeof local.setHarvestGradeDispositionTx = (...args) => isCloud ? cloudCommand('setHarvestGradeDispositionTx',[args[0]]) : trackCriticalWork(() => local.setHarvestGradeDispositionTx(...args));

export const updateNurseryCensusTx: typeof local.updateNurseryCensusTx = (...args) => isCloud ? cloudCommand('updateNurseryCensusTx',[args[0]]) : trackCriticalWork(() => local.updateNurseryCensusTx(...args));

export const createPlantingV2Tx: typeof local.createPlantingV2Tx = (...args) => isCloud ? cloudCommand('createPlantingV2Tx',[args[0]]) : trackCriticalWork(() => local.createPlantingV2Tx(...args));

export const postPendingHarvestStockTx: typeof local.postPendingHarvestStockTx = (...args) => isCloud ? cloudCommand('postPendingHarvestStockTx',[args[0]]) : trackCriticalWork(() => local.postPendingHarvestStockTx(...args));

export const createSalesV2Tx: typeof commerce.createSalesV2Tx = (...args) => isCloud ? cloudCommand('createSalesV2Tx',[args[0]]) : trackCriticalWork(() => commerce.createSalesV2Tx(...args));

export const dispatchSalesV2Tx: typeof commerce.dispatchSalesV2Tx = (...args) => isCloud ? cloudCommand('dispatchSalesV2Tx',[args[0]]) : trackCriticalWork(() => commerce.dispatchSalesV2Tx(...args));

export const createPurchaseV2Tx: typeof commerce.createPurchaseV2Tx = (...args) => isCloud ? cloudCommand('createPurchaseV2Tx',[args[0]]) : trackCriticalWork(() => commerce.createPurchaseV2Tx(...args));

export const receivePurchaseV2Tx: typeof commerce.receivePurchaseV2Tx = (...args) => isCloud ? cloudCommand('receivePurchaseV2Tx',[args[0]]) : trackCriticalWork(() => commerce.receivePurchaseV2Tx(...args));

export const payPurchaseV2Tx: typeof commerce.payPurchaseV2Tx = (...args) => isCloud ? cloudCommand('payPurchaseV2Tx',[args[0]]) : trackCriticalWork(() => commerce.payPurchaseV2Tx(...args));

export const reimbursePurchaseV2Tx: typeof commerce.reimbursePurchaseV2Tx = (...args) => isCloud ? cloudCommand('reimbursePurchaseV2Tx',[args[0]]) : trackCriticalWork(() => commerce.reimbursePurchaseV2Tx(...args));

export const reverseCustomerPaymentTx: typeof local.reverseCustomerPaymentTx = (...args) => isCloud ? cloudCommand('reverseCustomerPaymentTx',[args[0],args[1]]) : trackCriticalWork(() => local.reverseCustomerPaymentTx(...args));

export const createCashV2Tx: typeof commerce.createCashV2Tx = (...args) => isCloud ? cloudCommand('createCashV2Tx',[args[0]]) : trackCriticalWork(() => commerce.createCashV2Tx(...args));

export const receivePurchasePartialTx: typeof commerce.receivePurchasePartialTx = (...args) => isCloud ? cloudCommand('receivePurchasePartialTx',[args[0]]) : trackCriticalWork(() => commerce.receivePurchasePartialTx(...args));
export const dispatchSalesPartialTx: typeof commerce.dispatchSalesPartialTx = (...args) => isCloud ? cloudCommand('dispatchSalesPartialTx',[args[0]]) : trackCriticalWork(() => commerce.dispatchSalesPartialTx(...args));
export const reversePurchasePaymentTx: typeof commerce.reversePurchasePaymentTx = (...args) => isCloud ? cloudCommand('reversePurchasePaymentTx',[args[0]]) : trackCriticalWork(() => commerce.reversePurchasePaymentTx(...args));

export const reverseReimbursementTx: typeof commerce.reverseReimbursementTx = (...args) => isCloud ? cloudCommand('reverseReimbursementTx',[args[0]]) : trackCriticalWork(() => commerce.reverseReimbursementTx(...args));

export const updateCustomerMasterTx: typeof master.updateCustomerMasterTx = (...args) => isCloud ? cloudCommand('updateCustomerMasterTx',[args[0]]) : trackCriticalWork(() => master.updateCustomerMasterTx(...args));

export const updateSupplierMasterTx: typeof master.updateSupplierMasterTx = (...args) => isCloud ? cloudCommand('updateSupplierMasterTx',[args[0]]) : trackCriticalWork(() => master.updateSupplierMasterTx(...args));

export const updateInventoryMasterTx: typeof master.updateInventoryMasterTx = (...args) => isCloud ? cloudCommand('updateInventoryMasterTx',[args[0]]) : trackCriticalWork(() => master.updateInventoryMasterTx(...args));

export const correctMonitoringTx: typeof monitoringCorrections.correctMonitoringTx = (...args) => isCloud ? cloudCommand('correctMonitoringTx',[args[0]]) : trackCriticalWork(() => monitoringCorrections.correctMonitoringTx(...args));

export const editOperationalRowTx:typeof editOperationalLocal=(...args)=>isCloud?cloudCommand('editOperationalRowTx',[args[0]]):trackCriticalWork(()=>editOperationalLocal(...args));

export const correctIncidentTx:typeof correctIncidentLocal=(...args)=>isCloud?cloudCommand('correctIncidentTx',[args[0]]):trackCriticalWork(()=>correctIncidentLocal(...args));

export const editTaskRowTx:typeof editTaskLocal=(...args)=>isCloud?cloudCommand('editTaskRowTx',[args[0]]):trackCriticalWork(()=>editTaskLocal(...args));

export const correctSaleDraftTx:typeof commerce.correctSaleDraftTx=(...args)=>isCloud?cloudCommand('correctSaleDraftTx',[args[0]]):trackCriticalWork(()=>commerce.correctSaleDraftTx(...args));
export const correctPurchaseDraftTx:typeof commerce.correctPurchaseDraftTx=(...args)=>isCloud?cloudCommand('correctPurchaseDraftTx',[args[0]]):trackCriticalWork(()=>commerce.correctPurchaseDraftTx(...args));

export const editNurseryTx:typeof local.editNurseryTx=(input,actor)=>isCloud?cloudCommand('editNurseryTx',[input]):trackCriticalWork(()=>local.editNurseryTx(input,actor));

export const editPlantingTx:typeof local.editPlantingTx=(input,actor)=>isCloud?cloudCommand('editPlantingTx',[input]):trackCriticalWork(()=>local.editPlantingTx(input,actor));

export const removeProductionTx:typeof local.removeProductionTx=(input,actor)=>isCloud?cloudCommand('removeProductionTx',[input]):trackCriticalWork(()=>local.removeProductionTx(input,actor));

export const editHarvestTx:typeof local.editHarvestTx=(input,actor)=>isCloud?cloudCommand('editHarvestTx',[input]):trackCriticalWork(()=>local.editHarvestTx(input,actor));
export const removeHarvestTx:typeof local.removeHarvestTx=(input,actor)=>isCloud?cloudCommand('removeHarvestTx',[input]):trackCriticalWork(()=>local.removeHarvestTx(input,actor));

import * as workflow from './commercialWorkflowEngine';
export const archiveCustomerTx:typeof workflow.archiveCustomerTx=(input,actor)=>isCloud?cloudCommand('archiveCustomerTx',[input]):trackCriticalWork(()=>workflow.archiveCustomerTx(input,actor));
export const setInvoiceProfileTx:typeof workflow.setInvoiceProfileTx=(input,actor)=>isCloud?cloudCommand('setInvoiceProfileTx',[input]):trackCriticalWork(()=>workflow.setInvoiceProfileTx(input,actor));
export const setPaymentMappingTx:typeof workflow.setPaymentMappingTx=(input,actor)=>isCloud?cloudCommand('setPaymentMappingTx',[input]):trackCriticalWork(()=>workflow.setPaymentMappingTx(input,actor));
export const groupInvoicesTx:typeof workflow.groupInvoicesTx=(input,actor)=>isCloud?cloudCommand('groupInvoicesTx',[input]):trackCriticalWork(()=>workflow.groupInvoicesTx(input,actor));
export const setTrainingPackageTx:typeof workflow.setTrainingPackageTx=(input,actor)=>isCloud?cloudCommand('setTrainingPackageTx',[input]):trackCriticalWork(()=>workflow.setTrainingPackageTx(input,actor));
export const saveBookingTx:typeof workflow.saveBookingTx=(input,actor)=>isCloud?cloudCommand('saveBookingTx',[input]):trackCriticalWork(()=>workflow.saveBookingTx(input,actor));
export const finishBookingTx:typeof workflow.finishBookingTx=(input,actor)=>isCloud?cloudCommand('finishBookingTx',[input]):trackCriticalWork(()=>workflow.finishBookingTx(input,actor));

export const cancelSaleDraftTx:typeof workflow.cancelSaleDraftTx=(input,actor)=>isCloud?cloudCommand('cancelSaleDraftTx',[input]):trackCriticalWork(()=>workflow.cancelSaleDraftTx(input,actor));

export const splitInvoiceGroupTx:typeof workflow.splitInvoiceGroupTx=(input,actor)=>isCloud?cloudCommand('splitInvoiceGroupTx',[input]):trackCriticalWork(()=>workflow.splitInvoiceGroupTx(input,actor));

import {removeManagedRowTx as removeManagedLocal} from './removeManagedRowEngine';
import {removeOperationalRowTx as removeOperationalLocal} from './removeOperationalEngine';
export const removeManagedRowTx:typeof removeManagedLocal=(input,actor)=>isCloud?cloudCommand('removeManagedRowTx',[input]):trackCriticalWork(()=>removeManagedLocal(input,actor));
export const removeOperationalRowTx:typeof removeOperationalLocal=(input,actor)=>isCloud?cloudCommand('removeOperationalRowTx',[input]):trackCriticalWork(()=>removeOperationalLocal(input,actor));
export const setTaskStatusTx: typeof setTaskStatusLocal = (...args) => isCloud ? cloudCommand('taskStatus', args.slice(0, 2)) : trackCriticalWork(() => setTaskStatusLocal(...args));
export const setTaskStepTx: typeof setTaskStepLocal = (...args) => isCloud ? cloudCommand('taskStep', args.slice(0, 3)) : trackCriticalWork(() => setTaskStepLocal(...args));
export const recordSalesReturnTx:typeof returns.recordSalesReturnTx=(...args)=>isCloud?cloudCommand('recordSalesReturnTx',[args[0]]):trackCriticalWork(()=>returns.recordSalesReturnTx(...args));
export const reverseSalesReturnTx:typeof returns.reverseSalesReturnTx=(...args)=>isCloud?cloudCommand('reverseSalesReturnTx',[args[0]]):trackCriticalWork(()=>returns.reverseSalesReturnTx(...args));
export const recordSupplierReceiptTx:typeof receipts.recordSupplierReceiptTx=(input,actor)=>isCloud?cloudCommand('recordSupplierReceiptTx',[input]):trackCriticalWork(()=>receipts.recordSupplierReceiptTx(input,actor));
export const postSupplierReceiptStockTx:typeof receipts.postSupplierReceiptStockTx=(input,actor)=>isCloud?cloudCommand('postSupplierReceiptStockTx',[input]):trackCriticalWork(()=>receipts.postSupplierReceiptStockTx(input,actor));
export const removeSupplierReceiptTx:typeof receipts.removeSupplierReceiptTx=(input,actor)=>isCloud?cloudCommand('removeSupplierReceiptTx',[input]):trackCriticalWork(()=>receipts.removeSupplierReceiptTx(input,actor));
