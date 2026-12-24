import {forecastRemaining,trainingProduceGrams} from '@/domain/trainingProduce';
import { harvestGradeLabel } from '@/domain/productionV2';
import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import { Database, FileSpreadsheet, FileText, Download, Server } from 'lucide-react';
import { db } from '@/repositories/local/db';
import { useApp } from '@/app/providers/AppContext';
import { exportToExcel } from '@/services/reporting/exportExcel';
import { exportToPdf } from '@/services/reporting/exportPdf';
import { buildCsv, downloadBlob } from '@/utils/csv';
import { buildSimpleZipBlob } from '@/utils/simpleZip';
import { formatCurrency, formatDateShort, formatKg, getJakartaToday } from '@/utils/format';
import { cashLedgerAmount } from '@/domain/calculations';
import { Button, Card, LoadingState, PageHeader, Badge } from '@/components/ui';
import { DateMenu, Dated } from '@/components/ui/DateMenu';
import { openIncidentsIn, positionDate, receivableOn } from '@/domain/positionAt';
import { useReportDateRange } from '@/components/ui/useReportDateRange';
import { monitoringStatusLabel, monitoringPlantLabel } from '@/domain/monitoringHistory';
import { monitoringExportValues } from '@/domain/monitoringMeasurements';
import { MonitoringAnalyticsPanel } from '@/features/monitoring/MonitoringAnalyticsPanel';
import { cashSummaryForRange, inDateRange, jakartaDateOfTimestamp, rangeLabel as labelOfRange, type DateRange } from '@/domain/dateRange';

type ProcessingMode = 'local' | 'backend_optional';

const RISK_COLORS: Record<string, string> = {
  RENDAH: '#2d7a4f',
  SEDANG: '#d97706',
  TINGGI: '#dc2626',
};

export const ReportingPage: React.FC = () => {
  const { can, notify, dataMode } = useApp();
  const [range, setRange] = useReportDateRange();
  const rangeLabel = labelOfRange(range);
  const [busy, setBusy] = useState<string | null>(null);
  const [processingMode, setProcessingMode] = useState<ProcessingMode>('local');

  const allHarvests = useLiveQuery(() => db.harvestRecords.toArray(), []);
  const cycles = useLiveQuery(() => db.plantingCycles.toArray(), []);
  const allAreas = useLiveQuery(() => db.areas.toArray(), []);
  const allMonitoring = useLiveQuery(() => db.monitoringLogs.toArray(), []);
  const allIncidents = useLiveQuery(() => db.incidents.toArray(), []);
  const inventory = useLiveQuery(() => db.inventoryItems.toArray(), []);
  const payments = useLiveQuery(() => db.payments.toArray(), []);
  const allTransactions = useLiveQuery(() => db.cashTransactions.toArray(), []);
  const accounts = useLiveQuery(() => db.financialAccounts.toArray(), []);
  const invoices = useLiveQuery(() => db.invoices.toArray(), []);

  const harvests = useMemo(() => allHarvests?.filter(h => inDateRange(h.harvestDate, range)), [allHarvests, range]);
  const monitoring = useMemo(() => allMonitoring?.filter(m => inDateRange(m.inspectionDate, range)), [allMonitoring, range]);
  const incidents = useMemo(() => allIncidents?.filter(i => inDateRange(jakartaDateOfTimestamp(i.detectedAt), range)), [allIncidents, range]);
  const transactions = useMemo(() => allTransactions?.filter(t => t.approvalStatus === 'DISETUJUI' && inDateRange(t.transactionDate, range)), [allTransactions, range]);
  const canFinance = can('reports.export_finance');

  if (!allAreas || !harvests || !cycles || !monitoring || !incidents || !inventory || !transactions || !allTransactions || !accounts || !invoices || !payments || !allHarvests || !allMonitoring || !allIncidents) {
    return <LoadingState />;
  }

  const areaById = new Map(allAreas.map(a => [a.id, a.code]));
  const today = getJakartaToday();
  const scopedCash = cashSummaryForRange(accounts, allTransactions, range);
  const filenameRange = `${range.start}_${range.end}`;
  const totalSaleableKg = harvests.reduce((s, h) => s + h.saleableWeightGrams, 0) / 1000;
  const lowStockCount = inventory.filter((i) => !i.stockInitializationPending && i.currentStock <= i.minStock).length;

  const harvestChart = (period: DateRange) => allHarvests.filter((h) => inDateRange(h.harvestDate, period)).sort((a, b) => a.harvestDate.localeCompare(b.harvestDate))
    .map((h) => ({ label: h.harvestCode, brutoKg: Number((h.grossWeightGrams / 1000).toFixed(1)), layakJualKg: Number((h.saleableWeightGrams / 1000).toFixed(1)), rejectKg: Number((h.rejectedWeightGrams / 1000).toFixed(1)) }));
  const incidentChart = (period: DateRange) => (['RENDAH', 'SEDANG', 'TINGGI'] as const).map((level, i) => ({ level, label: ['Rendah', 'Sedang', 'Tinggi'][i], jumlah: allIncidents.filter((x) => x.riskLevel === level && inDateRange(jakartaDateOfTimestamp(x.detectedAt), period)).length }));
  const financeChart = (period: DateRange) => {
    const map = new Map<string, { kategori: string; pemasukan: number; pengeluaran: number }>();
    for (const t of allTransactions) {
      if (t.approvalStatus !== 'DISETUJUI' || !inDateRange(t.transactionDate, period)) continue;
      const entry = map.get(t.category) ?? { kategori: t.category, pemasukan: 0, pengeluaran: 0 };
      if (t.type === 'PEMASUKAN') entry.pemasukan += cashLedgerAmount(t);
      if (t.type === 'PENGELUARAN') entry.pengeluaran += cashLedgerAmount(t);
      map.set(t.category, entry);
    }
    return [...map.values()];
  };
  const receivableDate = positionDate(range, today), receivable = receivableOn(invoices, payments, receivableDate, today);

  const runExport = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
      notify('Laporan berhasil diunduh.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal membuat laporan.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const forecast = cycles.filter(c => !c.isArchived && c.status !== 'GAGAL' && inDateRange(c.originalEstimatedHarvestDate, range));
  const forecastKg = forecast.reduce((sum, c) => sum + (forecastRemaining(c,allHarvests) ?? 0), 0) / 1000;
  const reports = [
    {
      id: 'forecast',
      title: 'Laporan Estimasi Panen',
      desc: `${forecast.length} siklus pada periode; sisa target neto ${formatKg(forecastKg)}. Parameter belum lengkap tidak dihitung sebagai hasil panen.`,
      finance: false,
      onExcel: () => exportToExcel({
        filename: `pagifarm-estimasi-panen-${filenameRange}.xlsx`,
        title: 'Laporan Estimasi Panen',
        subtitle: rangeLabel,
        sheetName: 'Estimasi Panen',
        columns: [
          { header: 'Kode Siklus', key: 'code', width: 18 },
          { header: 'Varietas', key: 'variety', width: 24 },
          { header: 'Tanggal Estimasi', key: 'date', width: 18 },
          { header: 'Bruto (kg)', key: 'gross', width: 16, numFmt: '0.000' },
          { header: 'Neto awal (kg)', key: 'net', width: 16, numFmt: '0.000' },
          {header:'Penjualan pelatihan (kg)',key:'training',width:20},{header:'Sisa estimasi (kg)',key:'remaining',width:20},
          { header: 'Status', key: 'status', width: 20 },
        ],
        rows: forecast.map(c => ({
          code: c.batchCode, variety: c.varietyNameSnapshot, date: c.originalEstimatedHarvestDate ?? '',
          gross: c.originalEstimatedGrossGrams == null ? '' : c.originalEstimatedGrossGrams / 1000,
          net: c.originalEstimatedNetGrams == null ? '' : c.originalEstimatedNetGrams / 1000,
          training:trainingProduceGrams(c)/1000,remaining:forecastRemaining(c,allHarvests)==null?'':forecastRemaining(c,allHarvests)!/1000,
          status: c.status,
        })),
      }),
      onPdf: () => exportToPdf({
        filename: `pagifarm-estimasi-panen-${filenameRange}.pdf`,
        title: 'Laporan Estimasi Panen',
        periodLabel: rangeLabel,
        headers: ['Kode Siklus', 'Varietas', 'Tanggal', 'Bruto (kg)', 'Neto awal (kg)', 'Pelatihan (kg)', 'Sisa (kg)', 'Status'],
        rows: forecast.map(c => [
          c.batchCode, c.varietyNameSnapshot, c.originalEstimatedHarvestDate ?? '—',
          c.originalEstimatedGrossGrams == null ? '—' : c.originalEstimatedGrossGrams / 1000,
          c.originalEstimatedNetGrams == null ? '—' : c.originalEstimatedNetGrams / 1000, trainingProduceGrams(c)/1000,forecastRemaining(c,allHarvests)==null?'—':forecastRemaining(c,allHarvests)!/1000,c.status,
        ]),
        summaryItems: [{ label: 'Sisa Target Neto', value: formatKg(forecastKg) }],
      }),
    },
    {
      id: 'harvest',
      title: 'Laporan Realisasi Panen',
      desc: `${harvests.length} catatan panen lengkap dengan berat bruto, layak jual, reject, dan susut.`,
      finance: false,
      onExcel: () =>
        exportToExcel({
          filename: `pagifarm-realisasi-panen-${filenameRange}.xlsx`,
          title: 'Laporan Realisasi Panen',
          subtitle: rangeLabel,
          sheetName: 'Realisasi Panen',
          columns: [
            { header: 'Kode', key: 'code', width: 14 },
            { header: 'Tanggal', key: 'date', width: 14 },
            { header: 'Tanaman', key: 'plants', width: 12 },
            { header: 'Bruto (kg)', key: 'gross', width: 14, numFmt: '0.0' },
            { header: 'Layak Jual (kg)', key: 'saleable', width: 16, numFmt: '0.0' },
            { header: 'Reject (kg)', key: 'reject', width: 14, numFmt: '0.0' },
            { header: 'Susut (kg)', key: 'loss', width: 14, numFmt: '0.0' },
            { header: 'Grade', key: 'grade', width: 22 },
            ...[['A','a'],['B','b'],['Off','off'],['Rompesan','rompesan']].map(([label,key])=>({header:label+' (g)',key,width:14})),
            {header:'Status stok',key:'stock',width:24},
          ],
          rows: harvests.map((h) => ({
            code: h.harvestCode,
            date: h.harvestDate,
            plants: h.harvestedPlants,
            gross: h.grossWeightGrams / 1000,
            saleable: h.saleableWeightGrams / 1000,
            reject: h.rejectedWeightGrams / 1000,
            loss: h.lossWeightGrams / 1000,
            grade: harvestGradeLabel(h),
            a: h.gradeWeights?.A, b: h.gradeWeights?.B, off: h.gradeWeights?.OFF, rompesan: h.gradeWeights?.ROMPESAN, stock: h.inventoryPosted ? 'Diposting' : 'Belum diposting',
          })),
        }),
      onPdf: () =>
        exportToPdf({
          filename: `pagifarm-realisasi-panen-${filenameRange}.pdf`,
          title: 'Laporan Realisasi Panen',
          periodLabel: rangeLabel,
          headers: ['Kode', 'Tanggal', 'Tanaman', 'Bruto', 'Layak Jual', 'Reject', 'Grade'],
          rows: harvests.map((h) => [
            h.harvestCode,
            formatDateShort(h.harvestDate),
            h.harvestedPlants ?? '—',
            formatKg(h.grossWeightGrams / 1000),
            formatKg(h.saleableWeightGrams / 1000),
            formatKg(h.rejectedWeightGrams / 1000),
            harvestGradeLabel(h),
          ]),
          summaryItems: [
            { label: 'Jumlah Panen', value: String(harvests.length) },
            {
              label: 'Total Layak Jual',
              value: formatKg(totalSaleableKg),
            },
          ],
          includeSignature: true,
        }),
      onCsv: async () => {
        const csv = buildCsv(
          ['Kode', 'Tanggal', 'Tanaman', 'Bruto_kg', 'Layak_Jual_kg', 'Reject_kg', 'Susut_kg', 'Grade','A_g','B_g','Off_g','Rompesan_g','Status_stok'],
          harvests.map((h) => [
            h.harvestCode,
            h.harvestDate,
            h.harvestedPlants,
            h.grossWeightGrams / 1000,
            h.saleableWeightGrams / 1000,
            h.rejectedWeightGrams / 1000,
            h.lossWeightGrams / 1000,
            harvestGradeLabel(h),h.gradeWeights?.A,h.gradeWeights?.B,h.gradeWeights?.OFF,h.gradeWeights?.ROMPESAN,h.inventoryPosted?'Diposting':'Belum diposting',
          ])
        );
        downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), `pagifarm-panen-${filenameRange}.csv`);
      },
    },
    {
      id: 'monitoring',
      title: 'Laporan Monitoring Kebun',
      desc: `${monitoring.length} catatan inspeksi pH, PPM, dan kondisi pompa. Data historis tanpa shift diberi penanda.`,
      finance: false,
      onExcel: () =>
        exportToExcel({
          filename: `pagifarm-monitoring-${filenameRange}.xlsx`,
          title: 'Laporan Monitoring Kebun',
          subtitle: rangeLabel,
          sheetName: 'Monitoring',
          columns: [
            { header: 'Tanggal', key: 'date', width: 14 },
            { header: 'Meja', key: 'area', width: 12 },
            { header: 'Shift', key: 'shift', width: 18 },
            { header: 'pH sebelum', key: 'phBefore', width: 14 },
            { header: 'PPM sebelum', key: 'ppmBefore', width: 15 },
            { header: 'Nutrisi (mL)', key: 'nutrientAddedMl', width: 15 },
            { header: 'pH Up (mL)', key: 'phUpAddedMl', width: 15 },
            { header: 'pH Down (mL)', key: 'phDownAddedMl', width: 16 },
            { header: 'pH sesudah', key: 'phAfter', width: 14 },
            { header: 'PPM sesudah', key: 'ppmAfter', width: 15 },
            { header: 'Selisih pH', key: 'deltaPh', width: 12 },
            { header: 'Selisih PPM', key: 'deltaPpm', width: 13 },
            { header: 'pH lama (fase tidak tercatat)', key: 'legacyPh', width: 22 },
            { header: 'PPM lama (fase tidak tercatat)', key: 'legacyPpm', width: 22 },
            { header: 'Tanaman', key: 'plant', width: 22 },
            { header: 'Sumber', key: 'source', width: 24 },
            { header: 'Pompa', key: 'pump', width: 14 },
          ],
          rows: monitoring.map((m) => ({
            date: m.inspectionDate,
            area: areaById.get(m.areaId) ?? m.areaId,
            shift: monitoringStatusLabel(m.shift),
            ...monitoringExportValues(m),
            plant: monitoringPlantLabel(m),
            pump: monitoringStatusLabel(m.pumpCondition),
          })),
        }),
      onPdf: () =>
        exportToPdf({
          filename: `pagifarm-monitoring-${filenameRange}.pdf`,
          title: 'Laporan Monitoring Kebun',
          periodLabel: rangeLabel,
          headers: ['Tanggal', 'Meja', 'Shift', 'pH awal / akhir', 'PPM awal / akhir', 'Nutrisi/Up/Down mL', 'pH/PPM lama (fase ?)', 'Pompa / Tanaman'],
          rows: monitoring
            .slice()
            .sort((a, b) => b.inspectionDate.localeCompare(a.inspectionDate))
            .map((m) => {
              const r=monitoringExportValues(m), show=(v: number|string)=>v === '' ? '—' : String(v);
              return [formatDateShort(m.inspectionDate), areaById.get(m.areaId) ?? m.areaId,
                monitoringStatusLabel(m.shift), `${show(r.phBefore)} / ${show(r.phAfter)}`,
                `${show(r.ppmBefore)} / ${show(r.ppmAfter)}`,
                [r.nutrientAddedMl,r.phUpAddedMl,r.phDownAddedMl].map(show).join(' / '),
                [r.legacyPh,r.legacyPpm].map(show).join(' / '),
                monitoringStatusLabel(m.pumpCondition) + ' / ' + (monitoringPlantLabel(m))];
            }),
        }),
    },
    {
      id: 'inventory',
      title: 'Laporan Persediaan Gudang',
      desc: `${inventory.length} SKU dengan saldo terkini dan status stok minimum (tidak difilter tanggal).`,
      finance: false,
      onExcel: () =>
        exportToExcel({
          filename: `pagifarm-persediaan-${today}.xlsx`,
          title: 'Laporan Persediaan Gudang',
          subtitle: `Per tanggal ${formatDateShort(today)}`,
          sheetName: 'Persediaan',
          columns: [
            { header: 'SKU', key: 'sku', width: 14 },
            { header: 'Nama Item', key: 'name', width: 28 },
            { header: 'Kategori', key: 'cat', width: 16 },
            { header: 'Saldo', key: 'stock', width: 12 },
            { header: 'Minimum', key: 'min', width: 12 },
            { header: 'Satuan', key: 'unit', width: 10 },
          ],
          rows: inventory.map((i) => ({
            sku: i.sku,
            name: i.name,
            cat: i.category,
            stock: i.currentStock,
            min: i.minStock,
            unit: i.unit,
          })),
        }),
      onPdf: () =>
        exportToPdf({
          filename: `pagifarm-persediaan-${today}.pdf`,
          title: 'Laporan Persediaan Gudang',
          periodLabel: `Per tanggal ${formatDateShort(today)}`,
          headers: ['SKU', 'Nama Item', 'Saldo', 'Min', 'Satuan', 'Lokasi'],
          rows: inventory.map((i) => [
            i.sku,
            i.name,
            i.currentStock,
            i.minStock,
            i.unit,
            i.storageLocation,
          ]),
        }),
    },
    ...(canFinance
      ? [
          {
            id: 'cashflow',
            title: 'Laporan Arus Kas',
            desc: `${transactions.length} transaksi buku kas dengan pemisahan modal & transfer internal.`,
            finance: true,
            onExcel: () => {
              const s = scopedCash;
              return exportToExcel({
                filename: `pagifarm-arus-kas-${filenameRange}.xlsx`,
                title: 'Laporan Arus Kas',
                subtitle: rangeLabel,
                sheetName: 'Arus Kas',
                summaryPairs: [
                  ['Saldo Awal', s.openingBalanceIdr],
                  ['Kas Masuk', s.cashInflowIdr],
                  ['Kas Keluar', s.cashOutflowIdr],
                  ['Saldo Akhir', s.closingBalanceIdr],
                  [`Piutang per ${formatDateShort(receivableDate)}`, receivable ?? 'Riwayat sebagian invoice tidak lengkap'],
                ],
                columns: [
                  { header: 'Kode', key: 'code', width: 14 },
                  { header: 'Tanggal', key: 'date', width: 14 },
                  { header: 'Jenis', key: 'type', width: 18 },
                  { header: 'Kategori', key: 'cat', width: 20 },
                  { header: 'Deskripsi', key: 'desc', width: 32 },
                  { header: 'Nominal (Rp)', key: 'amount', width: 16, numFmt: '#,##0' },
                ],
                rows: transactions.map((t) => ({
                  code: t.transactionCode,
                  date: t.transactionDate,
                  type: t.type,
                  cat: t.category,
                  desc: t.description,
                  amount: cashLedgerAmount(t),
                })),
              });
            },
            onPdf: () => {
              const s = scopedCash;
              return exportToPdf({
                filename: `pagifarm-arus-kas-${filenameRange}.pdf`,
                title: 'Laporan Arus Kas',
                periodLabel: rangeLabel,
                headers: ['Kode', 'Tanggal', 'Jenis', 'Kategori', 'Nominal'],
                rows: transactions.map((t) => [
                  t.transactionCode,
                  formatDateShort(t.transactionDate),
                  t.type,
                  t.category,
                  formatCurrency(cashLedgerAmount(t)),
                ]),
                summaryItems: [
                  { label: 'Kas Masuk', value: formatCurrency(s.cashInflowIdr) },
                  { label: 'Kas Keluar', value: formatCurrency(s.cashOutflowIdr) },
                  { label: 'Saldo Akhir', value: formatCurrency(s.closingBalanceIdr) },
                ],
                includeSignature: true,
              });
            },
          },
        ]
      : []),
  ];

  const handleExportPeriodZip = async () => {
    const entries = [
      {
        filename: `estimasi-panen-${filenameRange}.csv`,
        content: buildCsv(
          ['Kode', 'Varietas', 'Tanggal Estimasi', 'Neto awal (kg)', 'Pelatihan (kg)', 'Sisa (kg)', 'Status'],
          forecast.map((c) => [c.batchCode, c.varietyNameSnapshot, c.originalEstimatedHarvestDate ?? '', c.originalEstimatedNetGrams == null ? '' : c.originalEstimatedNetGrams / 1000,trainingProduceGrams(c)/1000,forecastRemaining(c,allHarvests)==null?'':forecastRemaining(c,allHarvests)!/1000,c.status]),
        ),
      },
      {
        filename: `realisasi-panen-${filenameRange}.csv`,
        content: buildCsv(
          ['Kode', 'Tanggal', 'Bruto (kg)', 'Layak Jual (kg)', 'Reject (kg)', 'Susut (kg)','A (g)','B (g)','Off (g)','Rompesan (g)','Status stok'],
          harvests.map((h) => [h.harvestCode, h.harvestDate, h.grossWeightGrams / 1000, h.saleableWeightGrams / 1000, h.rejectedWeightGrams / 1000, h.lossWeightGrams / 1000,h.gradeWeights?.A,h.gradeWeights?.B,h.gradeWeights?.OFF,h.gradeWeights?.ROMPESAN,h.inventoryPosted?'Diposting':'Belum diposting']),
        ),
      },
      {
        filename: `monitoring-${filenameRange}.csv`,
        content: buildCsv(
          ['Tanggal', 'Area', 'Shift', 'pH sebelum', 'PPM sebelum', 'Nutrisi (mL)', 'pH Up (mL)', 'pH Down (mL)', 'pH sesudah', 'PPM sesudah', 'Selisih pH', 'Selisih PPM', 'pH lama (fase tidak tercatat)', 'PPM lama (fase tidak tercatat)', 'Status', 'Sumber', 'Jumlah koreksi'],
          monitoring.map((m) => {
            const r=monitoringExportValues(m);
            return [m.inspectionDate, areaById.get(m.areaId) ?? '', monitoringStatusLabel(m.shift), r.phBefore, r.ppmBefore, r.nutrientAddedMl, r.phUpAddedMl, r.phDownAddedMl, r.phAfter, r.ppmAfter, r.deltaPh, r.deltaPpm, r.legacyPh, r.legacyPpm, monitoringPlantLabel(m), r.source, r.corrections];
          }),
        ),
      },
      {
        filename: `temuan-${filenameRange}.csv`,
        content: buildCsv(
          ['Tanggal', 'Judul', 'Risiko', 'Status'],
          incidents.map((i) => [jakartaDateOfTimestamp(i.detectedAt), i.title, i.riskLevel, i.status]),
        ),
      },
    ];
    if (canFinance) {
      entries.push({
        filename: `arus-kas-${filenameRange}.csv`,
        content: buildCsv(
          ['Kode', 'Tanggal', 'Jenis', 'Kategori', 'Deskripsi', 'Nominal (IDR)'],
          transactions.map((t) => [t.transactionCode, t.transactionDate, t.type, t.category, t.description, cashLedgerAmount(t)]),
        ),
      });
    }
    const zipBlob = buildSimpleZipBlob(entries);
    downloadBlob(zipBlob, `pagifarm-laporan-periode-${filenameRange}.zip`);
  };


  return (
    <div className="space-y-6">
      <PageHeader
        title="Pusat Laporan, Grafik & Analitik"
        subtitle="Visualisasi data operasional dan keuangan interaktif, opsi pengolahan lokal atau backend Edge Function, serta ekspor Excel/PDF/CSV."
        actions={
          <div className="flex flex-wrap gap-1.5">
            <Button
              size="sm"
              variant={processingMode === 'local' ? 'primary' : 'outline'}
              onClick={() => setProcessingMode('local')}
            >
              <Database className="w-3.5 h-3.5" /> Pengolahan Lokal
            </Button>
            <Button
              size="sm"
              variant={processingMode === 'backend_optional' ? 'primary' : 'outline'}
              onClick={() => setProcessingMode('backend_optional')}
            >
              <Server className="w-3.5 h-3.5" /> Backend (Opsional)
            </Button>
          </div>
        }
      />

      {processingMode === 'backend_optional' && (
        <Card className="border-sky-300/60 bg-sky-50/40 dark:bg-sky-950/20 space-y-2 text-xs text-ink-secondary">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-ink inline-flex items-center gap-1.5">
              <Server className="w-4 h-4 text-sky-600" /> Endpoint Pengolahan Data Backend (Supabase Edge Function)
            </span>
            <Badge tone={dataMode === 'supabase' ? 'success' : 'warning'}>
              {dataMode === 'supabase' ? 'Mode Supabase Aktif' : 'Mode Lokal — Fallback Aktif'}
            </Badge>
          </div>
          <p>
            Aplikasi menyediakan fungsi backend opsional di{' '}
            <code className="px-1 py-0.5 rounded bg-surface border border-line font-mono text-[11px]">
              supabase/functions/analytics-summary/index.ts
            </code>{' '}
            untuk mengolah agregasi panen, tren pH/PPM, distribusi insiden, dan ringkasan kas di server
            dengan verifikasi JWT &amp; peran (tanpa akses <code>anon</code>). Saat aplikasi berjalan di
            mode lokal, grafik di bawah otomatis dihitung langsung dari data IndexedDB perangkat.
          </p>
        </Card>
      )}

      {/* Summary KPI Row */}
      <Dated title="Ringkasan" desc="Stok selalu keadaan hari ini.">{(period) => (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card padding="sm">
          <div className="text-xs text-ink-muted">Total Panen Layak Jual</div>
          <div className="text-xl font-bold text-forest tabular-nums mt-0.5">
            {formatKg(allHarvests.filter((h) => inDateRange(h.harvestDate, period)).reduce((n, h) => n + h.saleableWeightGrams, 0) / 1000)}
          </div>
        </Card>
        <Card padding="sm">
          <div className="text-xs text-ink-muted">Inspeksi Kualitas Air</div>
          <div className="text-xl font-bold text-ink tabular-nums mt-0.5">
            {allMonitoring.filter((m) => inDateRange(m.inspectionDate, period)).length}
          </div>
        </Card>
        <Card padding="sm">
          <div className="text-xs text-ink-muted">Temuan Periode Belum Selesai</div>
          <div className="text-xl font-bold text-amber-600 tabular-nums mt-0.5">
            {openIncidentsIn(allIncidents, period).length}
          </div>
        </Card>
        <Card padding="sm">
          <div className="text-xs text-ink-muted">SKU Stok Minimum Hari Ini</div>
          <div className="text-xl font-bold text-status-danger tabular-nums mt-0.5">
            {lowStockCount}
          </div>
        </Card>
      </div>
      )}</Dated>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card><Dated title="Grafik Realisasi Panen (kg)" desc="Perbandingan berat bruto, layak jual, dan reject pada periode terpilih.">{(period) => { const harvestChartData = harvestChart(period); return (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={harvestChartData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="brutoKg" name="Bruto (kg)" fill="#64748b" radius={[4, 4, 0, 0]} />
                <Bar dataKey="layakJualKg" name="Layak Jual (kg)" fill="#166534" radius={[4, 4, 0, 0]} />
                <Bar dataKey="rejectKg" name="Reject (kg)" fill="#dc2626" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          ); }}</Dated></Card>

        <MonitoringAnalyticsPanel/>

        <Card><Dated title="Distribusi Temuan per Risiko" desc="Jumlah insiden operasional berdasarkan tingkat risiko.">{(period) => { const incidentChartData = incidentChart(period); return (
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={incidentChartData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="jumlah" name="Jumlah Temuan" radius={[6, 6, 0, 0]}>
                  {incidentChartData.map((entry) => (
                    <Cell key={entry.level} fill={RISK_COLORS[entry.level] ?? '#64748b'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          ); }}</Dated></Card>

        {canFinance && (
          <Card><Dated title="Arus Kas per Kategori (IDR)" desc="Perbandingan pemasukan dan pengeluaran terverifikasi per kategori.">{(period) => { const financeChartData = financeChart(period); return (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={financeChartData}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="kategori" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip formatter={(value: number) => formatCurrency(value)} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="pemasukan" name="Pemasukan" fill="#166534" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="pengeluaran" name="Pengeluaran" fill="#dc2626" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ); }}</Dated></Card>
        )}
      </div>

      {/* Export Cards */}
      <div className="flex flex-wrap items-center gap-3"><h2 className="text-base font-semibold text-ink">Unduh laporan</h2><DateMenu name="laporan yang diunduh" value={range} onChange={setRange}/></div>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3">
        <div className="text-xs text-ink-secondary">
          Paket arsip periode aktif <strong>{rangeLabel}</strong> ({canFinance ? "5 file CSV termasuk Arus Kas" : "4 file CSV operasional"}).
        </div>
        <Button size="sm" disabled={busy !== null} onClick={() => runExport("period-zip", handleExportPeriodZip)}>
          <Download className="w-4 h-4" /> Unduh Semua (ZIP Periode)
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {reports.map((rep) => (
          <Card key={rep.id} className="flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-ink">{rep.title}</h2>
                {rep.finance && <Badge tone="forest">Keuangan</Badge>}
              </div>
              <p className="text-xs text-ink-secondary mt-1">{rep.desc}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={busy !== null} onClick={() => runExport(`${rep.id}-xlsx`, rep.onExcel)}>
                <FileSpreadsheet className="w-4 h-4" /> Excel (.xlsx)
              </Button>
              <Button size="sm" variant="secondary" disabled={busy !== null} onClick={() => runExport(`${rep.id}-pdf`, rep.onPdf)}>
                <FileText className="w-4 h-4" /> PDF (A4)
              </Button>
              {rep.onCsv && (
                <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => runExport(`${rep.id}-csv`, rep.onCsv)}>
                  <Download className="w-4 h-4" /> CSV
                </Button>
              )}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
};

export default ReportingPage;
