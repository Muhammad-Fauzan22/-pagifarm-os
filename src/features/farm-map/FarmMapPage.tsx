import React, { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  Calculator,
  CalendarPlus,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Image as ImageIcon,
  Layers,
  List,
  Map as MapIcon,
  RotateCcw,
  Search,
  ShieldCheck,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { db } from '@/repositories/local/db';
import { createMonitoringLogTx, createTaskTx, updateAreaVerificationTx } from '@/repositories/local/store';
import { useApp } from '@/app/providers/AppContext';
import { AREA_STATUS_COLORS, AREA_STATUS_LABELS } from '@/domain/constants';
import {
  BOGOR_FACILITIES,
  BOGOR_POSITION_NOTES,
  MAP_CANVAS_HEIGHT,
  MAP_CANVAS_WIDTH,
  MAP_RAW_HEIGHT,
  getBogorLayoutStats,
  getZoneCapacityTotal,
  type FarmFacilityLayout,
} from '@/domain/farmLayout';
import { calculateAreaUtilization } from '@/domain/calculations';
import {
  diffCalendarDays,
  formatDateShort,
  formatKg,
  formatNumber,
  formatPercent,
  getJakartaToday,
} from '@/utils/format';
import type { AreaFunction, AreaOperationalStatus, GrowingArea, ShiftType, VerificationStatus } from '@/types/entities';
import { Badge, Button, Card, Input, LoadingState, PageHeader, Select } from '@/components/ui';

type MapViewMode = 'status' | 'capacity' | 'raw' | 'list';
type DrawerMode = 'detail' | 'calc' | 'monitoring' | 'task' | 'edit_area';

const ZONE_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;

export const FarmMapPage: React.FC = () => {
  const navigate = useNavigate();
  const { currentUser, isOnline, can, notify } = useApp();
  const today = getJakartaToday();
  const mapScrollRef = useRef<HTMLDivElement>(null);

  const areas = useLiveQuery(() => db.areas.toArray(), []);
  const cycles = useLiveQuery(() => db.plantingCycles.toArray(), []);
  const monitoring = useLiveQuery(() => db.monitoringLogs.toArray(), []);
  const incidents = useLiveQuery(() => db.incidents.toArray(), []);
  const staff = useLiveQuery(() => db.staff.toArray(), []);

  const [viewMode, setViewMode] = useState<MapViewMode>('status');
  const [zoneFilter, setZoneFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [searchFeedback, setSearchFeedback] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);

  const [selectedAreaId, setSelectedAreaId] = useState<string | null>(null);
  const [selectedFacilityId, setSelectedFacilityId] = useState<string | null>(null);
  const [drawerMode, setDrawerMode] = useState<DrawerMode>('detail');
  const [showRecap, setShowRecap] = useState(false);
  const [showReferenceImage, setShowReferenceImage] = useState(true);

  // Quick monitoring form state
  const [monShift, setMonShift] = useState<ShiftType>('PAGI');
  const [monPh, setMonPh] = useState('6.1');
  const [monPpm, setMonPpm] = useState('1050');
  const [monWaterTemp, setMonWaterTemp] = useState('26');
  const [saving, setSaving] = useState(false);

  // Quick task form state
  const [taskTitle, setTaskTitle] = useState('');
  const [taskAssignee, setTaskAssignee] = useState('staff-op-1');
  const [taskDueDate, setTaskDueDate] = useState(today);
  const [taskDueTime, setTaskDueTime] = useState('09:00');

  // Interactive harvest estimator state
  const [calcPlants, setCalcPlants] = useState(0);
  const [calcGrams, setCalcGrams] = useState(100);
  const [calcSurvival, setCalcSurvival] = useState(92);
  const [calcLoss, setCalcLoss] = useState(5);

  // Management area verification & editing state
  const [editCode, setEditCode] = useState('');
  const [editName, setEditName] = useState('');
  const [editFunction, setEditFunction] = useState<AreaFunction>('production');
  const [editCapacity, setEditCapacity] = useState('');
  const [editVerification, setEditVerification] = useState<VerificationStatus>('verified');
  const [editOpStatus, setEditOpStatus] = useState<AreaOperationalStatus>('empty');
  const [editNotes, setEditNotes] = useState('');

  const layoutStats = useMemo(() => getBogorLayoutStats(), []);

  const activeAreas = useMemo(() => {
    if (!areas) return [];
    return areas.filter((a) => !a.isArchived);
  }, [areas]);

  const filteredAreas = useMemo(() => {
    if (zoneFilter === 'FAC') return [];
    return activeAreas.filter((a) => {
      if (zoneFilter !== 'ALL' && a.zone !== zoneFilter) return false;
      if (statusFilter !== 'ALL' && a.operationalStatus !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        if (!`${a.code} ${a.name}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [activeAreas, zoneFilter, statusFilter, search]);

  const filteredFacilities = useMemo(() => {
    if (zoneFilter !== 'ALL' && zoneFilter !== 'FAC') return [];
    if (statusFilter !== 'ALL' && zoneFilter !== 'FAC') return [];
    if (!search.trim()) return BOGOR_FACILITIES;
    const q = search.trim().toLowerCase();
    return BOGOR_FACILITIES.filter(
      (f) => f.name.toLowerCase().includes(q) || f.topic.toLowerCase().includes(q)
    );
  }, [zoneFilter, statusFilter, search]);

  if (!areas || !cycles || !monitoring || !incidents || !staff) {
    return <LoadingState label="Memuat peta kebun interaktif..." />;
  }

  const selectedFacility: FarmFacilityLayout | undefined = selectedFacilityId
    ? BOGOR_FACILITIES.find((f) => f.id === selectedFacilityId)
    : undefined;

  const selectedArea: GrowingArea | undefined = selectedFacility
    ? undefined
    : activeAreas.find((a) => a.id === selectedAreaId) ??
      filteredAreas[0] ??
      activeAreas[0];

  const activeCycle = selectedArea
    ? cycles.find(
        (c) =>
          c.areaId === selectedArea.id &&
          !c.isArchived &&
          c.status !== 'SELESAI' &&
          c.status !== 'GAGAL'
      )
    : undefined;

  const latestMon = selectedArea
    ? monitoring
        .filter((m) => m.areaId === selectedArea.id)
        .sort((a, b) =>
          `${b.inspectionDate}-${b.shift}`.localeCompare(`${a.inspectionDate}-${a.shift}`)
        )[0]
    : undefined;

  const openIncs = selectedArea
    ? incidents.filter((i) => i.areaId === selectedArea.id && i.status !== 'SELESAI')
    : [];

  const staffById = new Map(staff.map((s) => [s.id, s]));
  const visibleAreaIds = new Set(filteredAreas.map((a) => a.id));
  const visibleFacilityIds = new Set(filteredFacilities.map((f) => f.id));

  const positionCheckCount = activeAreas.filter((a) => a.verificationStatus !== 'verified').length;
  const totalVisibleHoles = filteredAreas.reduce((sum, a) => sum + (a.capacityHoles ?? 0), 0);
  const liveProdCount = activeAreas.filter((a) => a.areaFunction === 'production').length || layoutStats.productionBeds;
  const liveNurseryCount = activeAreas.filter((a) => a.areaFunction === 'nursery').length || layoutStats.nurseryBeds;
  const liveTotalHoles = activeAreas.reduce((sum, a) => sum + (a.capacityHoles ?? 0), 0) || layoutStats.totalLegendHoles;
  const canManageAreas = can('areas.manage');

  const selectBed = (area: GrowingArea) => {
    setSelectedFacilityId(null);
    setSelectedAreaId(area.id);
    setDrawerMode('detail');
    setSearchFeedback(null);
    const defaultPlants =
      area.occupiedHoles > 0
        ? area.occupiedHoles
        : area.capacityHoles
        ? Math.floor(area.capacityHoles * 0.8)
        : 0;
    setCalcPlants(defaultPlants);
    setTaskTitle(
      area.verificationStatus !== 'verified'
        ? `Verifikasi label fisik ${area.code}`
        : openIncs.length > 0
        ? `Tindak lanjut temuan di ${area.code}`
        : `Inspeksi rutin ${area.code}`
    );
  };

  const selectFacility = (fac: FarmFacilityLayout) => {
    setSelectedAreaId(null);
    setSelectedFacilityId(fac.id);
    setDrawerMode('detail');
    setSearchFeedback(null);
    setTaskTitle(`${fac.defaultTask} (${fac.name})`);
  };

  const handleFindSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = search.trim().toLowerCase();
    if (!q) return;

    const matchedBed = activeAreas.find(
      (a) => a.code.toLowerCase() === q || a.name.toLowerCase() === q
    );
    if (matchedBed) {
      setZoneFilter('ALL');
      setStatusFilter('ALL');
      selectBed(matchedBed);
      requestAnimationFrame(() => {
        const el = mapScrollRef.current?.querySelector(`[data-map-id="${matchedBed.code}"]`);
        el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      });
      return;
    }

    const matchedFac = BOGOR_FACILITIES.find(
      (f) => f.name.toLowerCase() === q || f.name.toLowerCase().includes(q)
    );
    if (matchedFac) {
      setZoneFilter('ALL');
      setStatusFilter('ALL');
      selectFacility(matchedFac);
      requestAnimationFrame(() => {
        const el = mapScrollRef.current?.querySelector(`[data-map-id="${matchedFac.id}"]`);
        el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      });
      return;
    }

    setSearchFeedback('Kode tidak ditemukan. Coba A1, B7, F3, atau Gudang.');
  };

  const openTaskForm = (defaultText: string) => {
    setTaskTitle(defaultText);
    setTaskDueDate(today);
    setDrawerMode('task');
  };

  const openEditArea = (area: GrowingArea) => {
    setEditCode(area.code);
    setEditName(area.name);
    setEditFunction(area.areaFunction);
    setEditCapacity(area.capacityHoles !== null ? String(area.capacityHoles) : '');
    setEditVerification(area.verificationStatus);
    setEditOpStatus(area.operationalStatus);
    setEditNotes(area.notes ?? '');
    setDrawerMode('edit_area');
  };

  const handleSaveAreaEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedArea) return;
    setSaving(true);
    try {
      const capVal = editCapacity.trim() === '' ? null : Number(editCapacity);
      if (capVal !== null && (Number.isNaN(capVal) || capVal < 0)) {
        notify('Kapasitas lubang harus berupa angka nol atau positif.', 'error');
        return;
      }
      await updateAreaVerificationTx(
        selectedArea.id,
        {
          code: editCode,
          name: editName,
          areaFunction: editFunction,
          capacityHoles: capVal,
          verificationStatus: editVerification,
          operationalStatus: editOpStatus,
          notes: editNotes,
        },
        currentUser
      );
      notify(`Perubahan & verifikasi ${editCode.trim().toUpperCase()} tersimpan.`);
      setDrawerMode('detail');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyimpan perubahan meja.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const openCalc = (area: GrowingArea) => {
    const cap = area.capacityHoles ?? 0;
    setCalcPlants(area.occupiedHoles > 0 ? area.occupiedHoles : Math.floor(cap * 0.8));
    setCalcGrams(activeCycle?.targetWeightGrams ?? 100);
    setCalcSurvival(activeCycle?.survivalPctSnapshot ?? 92);
    setCalcLoss(activeCycle?.lossPctSnapshot ?? 5);
    setDrawerMode('calc');
  };

  const handleSaveMonitoring = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedArea) return;
    setSaving(true);
    try {
      const phVal = Number(monPh);
      const ppmVal = Number(monPpm);
      const tempVal = Number(monWaterTemp);
      if (Number.isNaN(phVal) || phVal < 0 || phVal > 14) {
        notify('Nilai pH harus di antara 0 dan 14.', 'error');
        return;
      }
      if (Number.isNaN(ppmVal) || ppmVal < 0) {
        notify('Nilai PPM tidak boleh negatif.', 'error');
        return;
      }
      await createMonitoringLogTx(
        {
          inspectionDate: today,
          inspectionTime: new Date().toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
            timeZone: 'Asia/Jakarta',
          }).replace(':', '.'),
          shift: monShift,
          areaId: selectedArea.id,
          employeeId: currentUser.id,
          ph: phVal,
          ppm: ppmVal,
          ec: Number((ppmVal / 640).toFixed(2)),
          waterTempC: Number.isNaN(tempVal) ? null : tempVal,
          ambientTempC: null,
          humidityPct: null,
          waterLevel: 'CUKUP',
          pumpCondition: 'LANCAR',
          waterCirculation: 'BAIK',
          gullyCleanliness: 'BERSIH',
          areaCleanliness: 'BERSIH',
          plantCondition: 'SEHAT',
          correctiveAction: undefined,
        },
        currentUser,
        !isOnline
      );
      notify(`Monitoring ${selectedArea.code} (${monShift}) berhasil disimpan.`);
      setDrawerMode('detail');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyimpan monitoring.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) {
      notify('Judul tugas wajib diisi.', 'error');
      return;
    }
    setSaving(true);
    try {
      await createTaskTx(
        {
          title: taskTitle.trim(),
          description: selectedArea
            ? `Dijadwalkan dari Peta Kebun untuk ${selectedArea.name} (${selectedArea.code}) pukul ${taskDueTime} WIB.`
            : selectedFacility
            ? `Dijadwalkan dari Peta Kebun untuk fasilitas ${selectedFacility.name} pukul ${taskDueTime} WIB.`
            : `Dijadwalkan dari Peta Kebun pukul ${taskDueTime} WIB.`,
          areaId: selectedArea?.id,
          assignedToId: taskAssignee,
          startDate: today,
          dueDate: taskDueDate,
          isRecurring: false,
          priority: selectedArea?.verificationStatus !== 'verified' ? 'TINGGI' : 'SEDANG',
          status: 'BELUM_DIKERJAKAN',
        },
        currentUser
      );
      notify(`Tugas "${taskTitle.trim()}" berhasil dijadwalkan.`);
      setDrawerMode('detail');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyimpan tugas.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const calcMax = selectedArea?.capacityHoles ?? 10000;
  const calcValid =
    calcPlants >= 0 &&
    calcPlants <= calcMax &&
    calcGrams >= 0 &&
    calcGrams <= 10000 &&
    calcSurvival >= 0 &&
    calcSurvival <= 100 &&
    calcLoss >= 0 &&
    calcLoss <= 100;
  const calcNetKg = calcValid
    ? (calcPlants * calcGrams * (calcSurvival / 100) * (1 - calcLoss / 100)) / 1000
    : 0;

  const isRaw = viewMode === 'raw';
  const canvasHeight = isRaw ? MAP_RAW_HEIGHT : MAP_CANVAS_HEIGHT;

  const getBedStyle = (area: GrowingArea) => {
    const isFlagged = area.verificationStatus !== 'verified';
    if (isFlagged) {
      return { fill: '#e2d8f1', stroke: '#7c5db5', text: '#3d2568', dashed: true };
    }
    if (viewMode === 'capacity' && area.capacityHoles !== null) {
      return { fill: '#cce6c9', stroke: '#2d7a4f', text: '#164b35', dashed: false };
    }
    const c = AREA_STATUS_COLORS[area.operationalStatus];
    return { fill: c.fill, stroke: c.stroke, text: c.text, dashed: false };
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Peta Kebun Interaktif"
        subtitle="Denah fasilitas hidroponik PagiFarm Bogor. Data meja terhubung langsung dengan basis data aplikasi."
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['status', 'Status', MapIcon],
                ['capacity', 'Kapasitas', Layers],
                ['raw', 'Denah asli', ImageIcon],
                ['list', 'Daftar', List],
              ] as const
            ).map(([mode, label, Icon]) => (
              <Button
                key={mode}
                variant={viewMode === mode ? 'primary' : 'outline'}
                size="sm"
                onClick={() => setViewMode(mode)}
                aria-pressed={viewMode === mode}
              >
                <Icon className="w-3.5 h-3.5" /> {label}
              </Button>
            ))}
          </div>
        }
      />

      {/* Official Layout KPI Strip */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
        <Card padding="sm" className="text-center sm:text-left">
          <div className="text-[11px] sm:text-xs text-ink-muted">Meja produksi</div>
          <div className="text-xl sm:text-2xl font-bold text-forest tabular-nums">
            {liveProdCount}
          </div>
        </Card>
        <Card padding="sm" className="text-center sm:text-left">
          <div className="text-[11px] sm:text-xs text-ink-muted">Meja semai B</div>
          <div className="text-xl sm:text-2xl font-bold text-sky-700 tabular-nums">
            {liveNurseryCount}
          </div>
        </Card>
        <Card padding="sm" className="text-center sm:text-left">
          <div className="text-[11px] sm:text-xs text-ink-muted">Lubang di legenda</div>
          <div className="text-xl sm:text-2xl font-bold text-ink tabular-nums">
            {formatNumber(liveTotalHoles)}
          </div>
        </Card>
      </div>

      {/* Filter & Search Bar */}
      <Card padding="sm">
        <form onSubmit={handleFindSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
          <div className="sm:col-span-4 relative">
            <Input
              placeholder="Cari kode (mis. A1, F3, Gudang)..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setSearchFeedback(null);
              }}
              aria-label="Cari kode meja atau fasilitas"
            />
            <button
              type="submit"
              aria-label="Temukan kode"
              className="absolute right-2.5 top-2.5 text-ink-muted hover:text-forest"
            >
              <Search className="w-4 h-4" />
            </button>
          </div>
          <div className="sm:col-span-3">
            <Select
              aria-label="Filter zona"
              value={zoneFilter}
              onChange={(e) => setZoneFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'Semua zona & fasilitas' },
                ...ZONE_LETTERS.map((z) => ({ value: z, label: `Zona ${z}` })),
                { value: 'FAC', label: 'Fasilitas (11)' },
              ]}
            />
          </div>
          <div className="sm:col-span-3">
            <Select
              aria-label="Filter status area"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              disabled={zoneFilter === 'FAC'}
              options={[
                { value: 'ALL', label: 'Semua status' },
                ...(Object.keys(AREA_STATUS_LABELS) as AreaOperationalStatus[]).map((s) => ({
                  value: s,
                  label: AREA_STATUS_LABELS[s],
                })),
              ]}
            />
          </div>
          <div className="sm:col-span-2 flex items-center justify-end gap-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setZoom((z) => Math.max(0.8, Number((z - 0.15).toFixed(2))))}
              aria-label="Perkecil peta"
            >
              <ZoomOut className="w-4 h-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}
              aria-label="Perbesar peta"
            >
              <ZoomIn className="w-4 h-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setZoom(1)}
              aria-label="Reset zoom"
            >
              <RotateCcw className="w-4 h-4" />
            </Button>
          </div>
        </form>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
          <span>
            {zoneFilter === 'FAC'
              ? `${filteredFacilities.length} fasilitas ditampilkan`
              : `${filteredAreas.length} kode meja · ${formatNumber(totalVisibleHoles)} lubang · ${positionCheckCount} posisi perlu dicek`}
          </span>
          {searchFeedback && <span className="text-red-600 font-medium">{searchFeedback}</span>}
        </div>
      </Card>

      {/* Legend */}
      <div className="flex flex-wrap gap-1.5 text-xs">
        {viewMode === 'raw' ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface border border-line text-ink-secondary">
            Denah asli · Ketuk posisi meja atau fasilitas. Tanda tanya (?) menandakan kode sementara (C3–C8).
          </span>
        ) : viewMode === 'capacity' ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface border border-line text-ink-secondary">
            Angka menunjukkan jumlah lubang menurut legenda resmi · ? = posisi C3–C8 perlu verifikasi lapangan.
          </span>
        ) : (
          <>
            {(Object.keys(AREA_STATUS_LABELS) as AreaOperationalStatus[]).map((st) => {
              const c = AREA_STATUS_COLORS[st];
              const isUnv = st === 'unverified';
              return (
                <span
                  key={st}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface border border-line"
                >
                  <span
                    className="w-3 h-3 rounded-sm border"
                    style={{
                      backgroundColor: isUnv ? '#e2d8f1' : c.fill,
                      borderColor: isUnv ? '#7c5db5' : c.stroke,
                      borderStyle: isUnv ? 'dashed' : 'solid',
                    }}
                  />
                  {isUnv ? 'Cek posisi' : AREA_STATUS_LABELS[st]}
                </span>
              );
            })}
          </>
        )}
      </div>

      {/* Main Layout: Map/List + Detail Drawer */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 items-start">
        <div className="xl:col-span-2 min-w-0">
          {viewMode !== 'list' ? (
            <Card padding="sm" className="overflow-auto" >
              <div
                ref={mapScrollRef}
                className="overflow-x-auto pb-1"
              >
                <div
                  className="relative mx-auto rounded-lg border border-line overflow-hidden select-none"
                  style={{
                    width: `${Math.max(100, zoom * 100)}%`,
                    minWidth: '720px',
                    aspectRatio: `${MAP_CANVAS_WIDTH} / ${canvasHeight}`,
                    backgroundColor: isRaw ? '#e7e2d5' : '#f4f7f2',
                  }}
                >
                  {isRaw ? (
                    <img
                      src="/assets/denah-asli-bogor.webp"
                      alt="Denah asli kebun PagiFarm Bogor"
                      width={MAP_CANVAS_WIDTH}
                      height={MAP_RAW_HEIGHT}
                      className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                    />
                  ) : (
                    <>
                      <span className="absolute top-[5.5%] left-[10%] text-[11px] font-bold tracking-widest text-ink-muted pointer-events-none">
                        PAGIFARM / BOGOR
                      </span>
                      <span className="absolute top-[46%] left-[41%] text-[10px] font-bold tracking-wider text-forest pointer-events-none">
                        GREENHOUSE · ZONA D
                      </span>
                      <span className="absolute top-[11%] right-[10%] text-[11px] font-bold text-ink-muted pointer-events-none">
                        ↑ U
                      </span>
                      {/* Subtle Greenhouse D outline */}
                      <div
                        className="absolute rounded-lg border border-dashed border-emerald-400/70 bg-emerald-50/40 pointer-events-none"
                        style={{
                          left: `${(516 / MAP_CANVAS_WIDTH) * 100}%`,
                          top: `${(316 / canvasHeight) * 100}%`,
                          width: `${(190 / MAP_CANVAS_WIDTH) * 100}%`,
                          height: `${(268 / canvasHeight) * 100}%`,
                        }}
                      />
                    </>
                  )}

                  {/* 11 Supporting Facilities */}
                  {BOGOR_FACILITIES.map((fac) => {
                    const matched = visibleFacilityIds.has(fac.id);
                    const isPicked = selectedFacility?.id === fac.id;
                    return (
                      <button
                        key={fac.id}
                        type="button"
                        data-map-id={fac.id}
                        onClick={() => selectFacility(fac)}
                        disabled={!matched}
                        title={`${fac.name} · ${fac.topic}`}
                        aria-label={`${fac.name} · ${fac.topic}`}
                        className={`absolute flex items-center justify-center text-center leading-tight rounded border transition-all focus:outline-none focus:ring-2 focus:ring-forest ${
                          isRaw
                            ? 'bg-transparent border-transparent text-transparent hover:bg-forest/25 hover:border-forest hover:text-white'
                            : 'bg-white/95 border-slate-300 text-slate-700 hover:border-forest'
                        } ${isPicked ? 'ring-2 ring-forest ring-offset-1 z-20 !border-forest' : 'z-10'} ${
                          !matched ? 'opacity-20 pointer-events-none' : 'cursor-pointer'
                        }`}
                        style={{
                          left: `${(fac.x / MAP_CANVAS_WIDTH) * 100}%`,
                          top: `${(fac.y / canvasHeight) * 100}%`,
                          width: `${(fac.w / MAP_CANVAS_WIDTH) * 100}%`,
                          height: `${(fac.h / canvasHeight) * 100}%`,
                          fontSize: fac.w < 55 ? '9px' : '11px',
                          fontWeight: 600,
                        }}
                      >
                        {fac.name === 'Panel surya' ? (
                          <span>
                            Panel
                            <br />
                            surya
                          </span>
                        ) : (
                          fac.name
                        )}
                      </button>
                    );
                  })}

                  {/* 54 Growing & Nursery Beds */}
                  {activeAreas.map((area) => {
                    const matched = visibleAreaIds.has(area.id);
                    const isPicked = selectedArea?.id === area.id && !selectedFacility;
                    const style = getBedStyle(area);
                    const isCheck = area.verificationStatus !== 'verified';
                    const capText =
                      area.capacityHoles !== null ? formatNumber(area.capacityHoles) : 'Semai';
                    const compact = area.mapW < 60;
                    const shortRow = area.mapH < 35;

                    return (
                      <button
                        key={area.id}
                        type="button"
                        data-map-id={area.code}
                        onClick={() => selectBed(area)}
                        disabled={!matched}
                        title={`${area.code} · ${AREA_STATUS_LABELS[area.operationalStatus]} · ${capText}`}
                        aria-label={`Area ${area.code}, ${AREA_STATUS_LABELS[area.operationalStatus]}, kapasitas ${capText}`}
                        className={`absolute flex flex-col items-center justify-center rounded border transition-all focus:outline-none focus:ring-2 focus:ring-forest leading-none ${
                          isPicked ? 'ring-2 ring-forest ring-offset-1 z-20' : 'z-10'
                        } ${!matched ? 'opacity-20 pointer-events-none' : 'cursor-pointer hover:brightness-95'}`}
                        style={{
                          left: `${(area.mapX / MAP_CANVAS_WIDTH) * 100}%`,
                          top: `${(area.mapY / canvasHeight) * 100}%`,
                          width: `${(area.mapW / MAP_CANVAS_WIDTH) * 100}%`,
                          height: `${(area.mapH / canvasHeight) * 100}%`,
                          backgroundColor: isRaw ? 'rgba(255,255,255,0.08)' : style.fill,
                          borderColor: isRaw
                            ? isPicked
                              ? '#164B35'
                              : isCheck
                              ? '#7c5db5'
                              : 'rgba(22,75,53,0.45)'
                            : style.stroke,
                          borderStyle: style.dashed ? 'dashed' : 'solid',
                          borderWidth: isPicked ? 2 : 1,
                          color: isRaw ? 'transparent' : style.text,
                          fontSize: compact ? '9px' : '10.5px',
                          fontWeight: 700,
                        }}
                      >
                        {!isRaw && (
                          <>
                            {viewMode === 'capacity' && area.capacityHoles !== null ? (
                              shortRow ? (
                                <span className="truncate px-0.5">
                                  {area.code}
                                  {isCheck ? ' ?' : ''} · {capText}
                                </span>
                              ) : (
                                <>
                                  <span>
                                    {area.code}
                                    {isCheck ? ' ?' : ''}
                                  </span>
                                  <span className="text-[9px] font-medium opacity-90 mt-0.5">
                                    {capText}
                                  </span>
                                </>
                              )
                            ) : (
                              <span>
                                {area.code}
                                {isCheck ? ' ?' : ''}
                              </span>
                            )}
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </Card>
          ) : (
            <Card padding="none" className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
                  <tr>
                    <th className="text-left px-4 py-3 font-medium">Kode / Nama</th>
                    <th className="text-left px-4 py-3 font-medium">Zona</th>
                    <th className="text-left px-4 py-3 font-medium">Fungsi / Tipe</th>
                    <th className="text-right px-4 py-3 font-medium">Kapasitas</th>
                    <th className="text-right px-4 py-3 font-medium">Terisi</th>
                    <th className="text-left px-4 py-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filteredAreas.map((a) => (
                    <tr
                      key={a.id}
                      onClick={() => selectBed(a)}
                      className={`cursor-pointer hover:bg-forest-surface/40 ${
                        selectedArea?.id === a.id && !selectedFacility ? 'bg-forest-surface/60' : ''
                      }`}
                    >
                      <td className="px-4 py-2.5 font-semibold text-ink">
                        {a.code}
                        {a.verificationStatus !== 'verified' ? ' ?' : ''}
                      </td>
                      <td className="px-4 py-2.5">Zona {a.zone}</td>
                      <td className="px-4 py-2.5">
                        {a.areaFunction === 'nursery' ? 'Semai' : a.installationType}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {a.capacityHoles !== null ? formatNumber(a.capacityHoles) : 'Semai'}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {formatNumber(a.occupiedHoles)}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge
                          tone={
                            a.operationalStatus === 'overdue'
                              ? 'danger'
                              : a.verificationStatus !== 'verified'
                              ? 'warning'
                              : 'forest'
                          }
                        >
                          {a.verificationStatus !== 'verified'
                            ? 'Cek posisi'
                            : AREA_STATUS_LABELS[a.operationalStatus]}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                  {filteredFacilities.map((f) => (
                    <tr
                      key={f.id}
                      onClick={() => selectFacility(f)}
                      className={`cursor-pointer hover:bg-forest-surface/40 ${
                        selectedFacility?.id === f.id ? 'bg-forest-surface/60' : ''
                      }`}
                    >
                      <td className="px-4 py-2.5 font-semibold text-ink">{f.name}</td>
                      <td className="px-4 py-2.5">Fasilitas</td>
                      <td className="px-4 py-2.5">{f.topic}</td>
                      <td className="px-4 py-2.5 text-right text-ink-muted">—</td>
                      <td className="px-4 py-2.5 text-right text-ink-muted">—</td>
                      <td className="px-4 py-2.5">
                        <Badge tone="neutral">Pendukung</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>

        {/* Interactive Detail & Action Panel */}
        <Card className="xl:sticky xl:top-20">
          {selectedFacility ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Fasilitas Pendukung
                  </div>
                  <h2 className="text-lg font-semibold text-ink">{selectedFacility.name}</h2>
                  <p className="text-xs text-ink-secondary">{selectedFacility.topic}</p>
                </div>
                <Badge tone="neutral">Fasilitas</Badge>
              </div>

              {drawerMode === 'task' ? (
                <form onSubmit={handleSaveTask} className="space-y-3 border-t border-line pt-3">
                  <div className="text-sm font-semibold text-ink">Jadwalkan Tugas Fasilitas</div>
                  <Input
                    label="Pekerjaan"
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    required
                  />
                  <Select
                    label="Petugas"
                    value={taskAssignee}
                    onChange={(e) => setTaskAssignee(e.target.value)}
                    options={staff
                      .filter((s) => s.isActive)
                      .map((s) => ({ value: s.id, label: s.fullName }))}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      label="Tanggal"
                      type="date"
                      value={taskDueDate}
                      onChange={(e) => setTaskDueDate(e.target.value)}
                      required
                    />
                    <Input
                      label="Jam WIB"
                      type="time"
                      value={taskDueTime}
                      onChange={(e) => setTaskDueTime(e.target.value)}
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button type="submit" size="sm" disabled={saving} className="flex-1">
                      Simpan Tugas
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setDrawerMode('detail')}
                    >
                      Batal
                    </Button>
                  </div>
                </form>
              ) : (
                <div className="space-y-2 border-t border-line pt-3">
                  <p className="text-xs text-ink-secondary">
                    Tugas bawaan: <strong className="text-ink">{selectedFacility.defaultTask}</strong>
                  </p>
                  <Button
                    size="sm"
                    className="w-full"
                    onClick={() =>
                      openTaskForm(`${selectedFacility.defaultTask} — ${selectedFacility.name}`)
                    }
                  >
                    <CalendarPlus className="w-4 h-4" /> Jadwalkan: {selectedFacility.defaultTask}
                  </Button>
                </div>
              )}
            </div>
          ) : selectedArea ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Zona {selectedArea.zone} · {selectedArea.installationType}
                  </div>
                  <h2 className="text-lg font-semibold text-ink">{selectedArea.name}</h2>
                  <p className="text-xs text-ink-secondary">
                    Status:{' '}
                    {selectedArea.verificationStatus !== 'verified'
                      ? 'Cek posisi (kode sementara)'
                      : AREA_STATUS_LABELS[selectedArea.operationalStatus]}
                  </p>
                </div>
                <Badge tone={selectedArea.verificationStatus === 'verified' ? 'success' : 'warning'}>
                  {selectedArea.verificationStatus === 'verified' ? 'Terverifikasi' : 'Cek Posisi'}
                </Badge>
              </div>

              {selectedArea.notes && (
                <div className="flex items-start gap-2 rounded-input bg-amber-50 border border-amber-200 p-2.5 text-xs text-amber-900">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>{selectedArea.notes}</span>
                </div>
              )}

              {drawerMode === 'edit_area' ? (
                <form onSubmit={handleSaveAreaEdit} className="space-y-3 border-t border-line pt-3">
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-semibold text-ink">
                      Ubah & Verifikasi Meja
                    </div>
                    <Badge tone="forest">Manajemen</Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      label="Kode meja"
                      value={editCode}
                      onChange={(e) => setEditCode(e.target.value)}
                      required
                    />
                    <Input
                      label="Kapasitas (kosong = semai)"
                      type="number"
                      min={0}
                      value={editCapacity}
                      onChange={(e) => setEditCapacity(e.target.value)}
                      placeholder="Mis. 950"
                    />
                  </div>
                  <Input
                    label="Nama meja"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    required
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <Select
                      label="Status verifikasi"
                      value={editVerification}
                      onChange={(e) => setEditVerification(e.target.value as VerificationStatus)}
                      options={[
                        { value: 'verified', label: 'Terverifikasi' },
                        { value: 'provisional', label: 'Sementara (Cek posisi)' },
                        { value: 'unverified', label: 'Belum terverifikasi' },
                      ]}
                    />
                    <Select
                      label="Fungsi area"
                      value={editFunction}
                      onChange={(e) => setEditFunction(e.target.value as AreaFunction)}
                      options={[
                        { value: 'production', label: 'Produksi' },
                        { value: 'nursery', label: 'Persemaian' },
                        { value: 'display', label: 'Display' },
                        { value: 'support', label: 'Pendukung' },
                      ]}
                    />
                  </div>
                  <Select
                    label="Status operasional"
                    value={editOpStatus}
                    onChange={(e) => setEditOpStatus(e.target.value as AreaOperationalStatus)}
                    options={(Object.keys(AREA_STATUS_LABELS) as AreaOperationalStatus[]).map((st) => ({
                      value: st,
                      label: AREA_STATUS_LABELS[st],
                    }))}
                  />
                  <Input
                    label="Catatan verifikasi lapangan"
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Contoh: Label fisik sudah dikonfirmasi di lokasi."
                  />
                  <div className="flex gap-2">
                    <Button type="submit" size="sm" disabled={saving} className="flex-1">
                      Simpan Verifikasi
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setDrawerMode('detail')}
                    >
                      Batal
                    </Button>
                  </div>
                </form>
              ) : drawerMode === 'calc' ? (
                <div className="space-y-3 border-t border-line pt-3">
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-semibold text-ink">
                      Simulasi Hasil Panen · {selectedArea.code}
                    </div>
                    <Badge tone="neutral">Kalkulator</Badge>
                  </div>
                  <p className="text-[11px] text-ink-muted">
                    Asumsi 1 tanaman per lubang. Ubah nilai sesuai kondisi siklus.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      label={`Tanaman pindah (maks ${formatNumber(calcMax)})`}
                      type="number"
                      min={0}
                      max={calcMax}
                      value={calcPlants}
                      onChange={(e) => setCalcPlants(Number(e.target.value))}
                    />
                    <Input
                      label="Target gram / tanaman"
                      type="number"
                      min={0}
                      max={10000}
                      step="1"
                      value={calcGrams}
                      onChange={(e) => setCalcGrams(Number(e.target.value))}
                    />
                    <Input
                      label="Kelangsungan hidup (%)"
                      type="number"
                      min={0}
                      max={100}
                      step="0.5"
                      value={calcSurvival}
                      onChange={(e) => setCalcSurvival(Number(e.target.value))}
                    />
                    <Input
                      label="Susut panen (%)"
                      type="number"
                      min={0}
                      max={100}
                      step="0.5"
                      value={calcLoss}
                      onChange={(e) => setCalcLoss(Number(e.target.value))}
                    />
                  </div>
                  <div className="rounded-input bg-forest-surface/60 border border-forest/20 p-3 text-center">
                    <div className="text-xs text-ink-secondary">Estimasi Bersih Panen</div>
                    <div className="text-xl font-bold text-forest tabular-nums">
                      {calcValid ? formatKg(calcNetKg) : 'Periksa batas nilai'}
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => setDrawerMode('detail')}
                  >
                    Kembali ke detail meja
                  </Button>
                </div>
              ) : drawerMode === 'monitoring' ? (
                <form onSubmit={handleSaveMonitoring} className="space-y-3 border-t border-line pt-3">
                  <div className="text-sm font-semibold text-ink">
                    Catat Monitoring Cepat · {selectedArea.code}
                  </div>
                  <Select
                    label="Shift"
                    value={monShift}
                    onChange={(e) => setMonShift(e.target.value as ShiftType)}
                    options={[
                      { value: 'PAGI', label: 'Pagi' },
                      { value: 'SORE', label: 'Sore' },
                    ]}
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <Input
                      label="pH"
                      type="number"
                      min={0}
                      max={14}
                      step="0.01"
                      value={monPh}
                      onChange={(e) => setMonPh(e.target.value)}
                      required
                    />
                    <Input
                      label="PPM"
                      type="number"
                      min={0}
                      value={monPpm}
                      onChange={(e) => setMonPpm(e.target.value)}
                      required
                    />
                    <Input
                      label="Suhu °C"
                      type="number"
                      min={0}
                      max={50}
                      step="0.1"
                      value={monWaterTemp}
                      onChange={(e) => setMonWaterTemp(e.target.value)}
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button type="submit" size="sm" disabled={saving} className="flex-1">
                      Simpan Monitoring
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setDrawerMode('detail')}
                    >
                      Batal
                    </Button>
                  </div>
                </form>
              ) : drawerMode === 'task' ? (
                <form onSubmit={handleSaveTask} className="space-y-3 border-t border-line pt-3">
                  <div className="text-sm font-semibold text-ink">
                    Jadwalkan Tugas · {selectedArea.code}
                  </div>
                  <Input
                    label="Pekerjaan"
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    required
                  />
                  <Select
                    label="Petugas"
                    value={taskAssignee}
                    onChange={(e) => setTaskAssignee(e.target.value)}
                    options={staff
                      .filter((s) => s.isActive)
                      .map((s) => ({ value: s.id, label: s.fullName }))}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      label="Tanggal"
                      type="date"
                      value={taskDueDate}
                      onChange={(e) => setTaskDueDate(e.target.value)}
                      required
                    />
                    <Input
                      label="Jam WIB"
                      type="time"
                      value={taskDueTime}
                      onChange={(e) => setTaskDueTime(e.target.value)}
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button type="submit" size="sm" disabled={saving} className="flex-1">
                      Simpan Tugas
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setDrawerMode('detail')}
                    >
                      Batal
                    </Button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2.5 text-sm">
                    <div className="p-2.5 rounded-input bg-canvas border border-line">
                      <div className="text-[11px] text-ink-muted">Kapasitas Legenda</div>
                      <div className="font-semibold tabular-nums">
                        {selectedArea.capacityHoles !== null
                          ? `${formatNumber(selectedArea.capacityHoles)} lubang`
                          : 'Meja semai'}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-input bg-canvas border border-line">
                      <div className="text-[11px] text-ink-muted">Terisi / Utilisasi</div>
                      <div className="font-semibold tabular-nums">
                        {formatNumber(selectedArea.occupiedHoles)} (
                        {formatPercent(
                          calculateAreaUtilization(
                            selectedArea.occupiedHoles,
                            selectedArea.capacityHoles
                          )
                        )}
                        )
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-line pt-3 space-y-1.5 text-sm">
                    <div className="font-semibold text-ink">Siklus Tanam Aktif</div>
                    {activeCycle ? (
                      <div className="text-xs space-y-1 text-ink-secondary">
                        <div>
                          Batch: <strong className="text-ink">{activeCycle.batchCode}</strong>
                        </div>
                        <div>
                          Komoditas:{' '}
                          <strong className="text-ink">{activeCycle.varietyNameSnapshot}</strong>
                        </div>
                        <div>
                          Tanggal Tanam:{' '}
                          {formatDateShort(activeCycle.transplantDate || activeCycle.sowingDate)}
                        </div>
                        <div>
                          Umur Tanaman:{' '}
                          {diffCalendarDays(
                            activeCycle.transplantDate || activeCycle.sowingDate,
                            today
                          )}{' '}
                          hari
                        </div>
                        <div>
                          Estimasi Panen:{' '}
                          {formatDateShort(activeCycle.originalEstimatedHarvestDate)}
                        </div>
                        <div>
                          Estimasi Neto:{' '}
                          {activeCycle.originalEstimatedNetGrams !== null
                            ? formatKg(activeCycle.originalEstimatedNetGrams / 1000)
                            : 'Data belum lengkap'}
                        </div>
                        <div>
                          PIC: {staffById.get(activeCycle.responsibleId)?.fullName ?? '—'}
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-ink-muted">
                        Tidak ada siklus tanam aktif di area ini.
                      </p>
                    )}
                  </div>

                  <div className="border-t border-line pt-3 space-y-1.5">
                    <div className="font-semibold text-sm text-ink">Monitoring Terakhir</div>
                    {latestMon ? (
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="p-2 rounded-input bg-canvas border border-line">
                          <div className="text-[10px] text-ink-muted">pH</div>
                          <div className="text-sm font-semibold tabular-nums">
                            {latestMon.ph ?? '—'}
                          </div>
                        </div>
                        <div className="p-2 rounded-input bg-canvas border border-line">
                          <div className="text-[10px] text-ink-muted">PPM</div>
                          <div className="text-sm font-semibold tabular-nums">
                            {latestMon.ppm ?? '—'}
                          </div>
                        </div>
                        <div className="p-2 rounded-input bg-canvas border border-line">
                          <div className="text-[10px] text-ink-muted">Suhu Air</div>
                          <div className="text-sm font-semibold tabular-nums">
                            {latestMon.waterTempC !== null ? `${latestMon.waterTempC}°C` : '—'}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-ink-muted">
                        Belum tersedia data monitoring untuk area ini.
                      </p>
                    )}
                  </div>

                  <div className="border-t border-line pt-3 space-y-2">
                    <div className="text-xs text-ink-secondary">
                      Temuan aktif: <strong className="text-ink">{openIncs.length}</strong>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        size="sm"
                        onClick={() => setDrawerMode('monitoring')}
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" /> Catat Monitoring
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={!selectedArea.capacityHoles}
                        onClick={() => openCalc(selectedArea)}
                      >
                        <Calculator className="w-3.5 h-3.5" /> Simulasi Panen
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          openTaskForm(
                            selectedArea.verificationStatus !== 'verified'
                              ? `Verifikasi label fisik ${selectedArea.code}`
                              : `Inspeksi rutin ${selectedArea.code}`
                          )
                        }
                      >
                        <CalendarPlus className="w-3.5 h-3.5" />{' '}
                        {selectedArea.verificationStatus !== 'verified'
                          ? 'Verifikasi Label'
                          : 'Jadwalkan Tugas'}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => navigate(`/penanaman?action=new&area=${selectedArea.id}`)}
                      >
                        Tambah Tanam
                      </Button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => navigate('/realisasi-panen?action=new')}
                      >
                        Catat Panen
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => navigate(`/temuan?action=new&area=${selectedArea.id}`)}
                      >
                        Lapor Temuan
                      </Button>
                    </div>
                    {canManageAreas && (
                      <Button
                        size="sm"
                        variant="secondary"
                        className="w-full"
                        onClick={() => openEditArea(selectedArea)}
                      >
                        <ShieldCheck className="w-3.5 h-3.5" /> Ubah & Verifikasi Meja (Manajemen)
                      </Button>
                    )}
                  </div>
                </>
              )}
            </div>
          ) : (
            <p className="text-sm text-ink-muted">Pilih meja atau fasilitas pada peta.</p>
          )}
        </Card>
      </div>

      {/* Collapsible Zone Capacity Recap & Reference Blueprint */}
      <Card padding="none">
        <button
          type="button"
          onClick={() => setShowRecap((v) => !v)}
          className="w-full flex items-center justify-between px-4 py-3 text-left text-sm font-semibold text-ink hover:bg-canvas/70 rounded-card"
        >
          <span>Rekap kapasitas dan posisi yang perlu dicek</span>
          {showRecap ? (
            <ChevronUp className="w-4 h-4 text-ink-muted" />
          ) : (
            <ChevronDown className="w-4 h-4 text-ink-muted" />
          )}
        </button>

        {showRecap && (
          <div className="px-4 pb-4 space-y-4 border-t border-line pt-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {ZONE_LETTERS.map((z) => (
                <div
                  key={z}
                  className="rounded-input bg-canvas border border-line px-3 py-2 text-center"
                >
                  <div className="text-[11px] text-ink-muted">Zona {z}</div>
                  <div className="text-sm font-bold text-ink tabular-nums">
                    {formatNumber(getZoneCapacityTotal(z))}
                  </div>
                </div>
              ))}
            </div>

            <ul className="space-y-1.5 text-xs text-ink-secondary list-disc pl-5">
              {BOGOR_POSITION_NOTES.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ink">
                  Referensi visual: Denah Kebun PagiFarm Bogor
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setShowReferenceImage((v) => !v)}
                >
                  {showReferenceImage ? 'Sembunyikan gambar' : 'Tampilkan gambar'}
                </Button>
              </div>
              {showReferenceImage && (
                <div className="overflow-hidden rounded-lg border border-line bg-white">
                  <img
                    src="/assets/denah-kebun-pagifarm.jpg"
                    alt="Denah Kebun PagiFarm Bogor beserta legenda jumlah lubang tanam"
                    className="w-full h-auto block"
                    loading="lazy"
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </Card>
    </div>
  );
};

export default FarmMapPage;
