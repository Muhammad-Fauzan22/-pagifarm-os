import type { AreaFunction, InstallationType } from '@/types/entities';

export interface FarmBedLayout {
  code: string;
  zone: 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
  x: number;
  y: number;
  w: number;
  h: number;
  capacityHoles: number | null;
  areaFunction: AreaFunction;
  installationType: InstallationType;
  needsPositionCheck: boolean;
  notes?: string;
}

export interface FarmFacilityLayout {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  topic: string;
  defaultTask: string;
}

export const MAP_CANVAS_WIDTH = 1280;
export const MAP_CANVAS_HEIGHT = 650;
export const MAP_RAW_HEIGHT = 853;

export const BOGOR_ZONE_CAPACITIES: Record<'A' | 'B' | 'C' | 'D' | 'E' | 'F', Array<number | null>> = {
  A: [912, 912, 888, 980, 980, 980, 980, 1200],
  B: [980, 980, 980, 980, 2180, 2180, null, null, 1078, 1176, 980],
  C: [750, 1020, 950, 950, 900, 950, 900, 840, 840],
  D: [730, 730, 900, 900, 750, 900, 900, 900, 900],
  E: [350, 340, 350, 360, 60, 60, 60, 60, 112, 112, 112],
  F: [770, 740, 810, 120, 140, 112],
};

export const BOGOR_ALERT_EXAMPLE_CODES = ['B3', 'D4', 'F3'] as const;

export const BOGOR_POSITION_NOTES: string[] = [
  'B7 dan B8 tercatat sebagai meja semai (tanpa kapasitas lubang produksi tetap di legenda).',
  'Baris C3–C8 memakai kode sementara: pada denah asli tertulis C1, C2, C4, C5, C6, C7, C8, C8, C9 dari atas ke bawah. Wajib verifikasi label fisik di lapangan.',
  'Zona E baris tengah menempatkan E6 di sisi kiri dan E5 di sisi kanan. Meja E9–E11 berada di kanan atas dekat F1–F2 sesuai denah terbaru.',
  'Zona F terdiri dari F1–F6 sesuai legenda jumlah lubang tanam terbaru.',
];

function makeBed(
  code: string,
  x: number,
  y: number,
  w: number,
  h: number
): FarmBedLayout {
  const zone = code[0] as 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
  const index = Number(code.slice(1)) - 1;
  const capacityHoles = BOGOR_ZONE_CAPACITIES[zone][index];
  const isNursery = zone === 'B' && (index === 6 || index === 7);
  const needsPositionCheck = zone === 'C' && index + 1 >= 3 && index + 1 <= 8;

  let installationType: InstallationType = 'NFT';
  if (isNursery) installationType = 'NURSERY';
  else if (zone === 'C' && index + 1 <= 3) installationType = 'DFT';
  else if (zone === 'D' && index + 1 >= 7) installationType = 'FLOATING_RAFT';

  let notes: string | undefined;
  if (isNursery) {
    notes = 'Meja semai pada denah referensi (B7/B8). Kapasitas lubang produksi tidak dihitung dalam legenda panen.';
  } else if (needsPositionCheck) {
    notes =
      'Kode sementara. Cocokkan dengan label fisik sebelum mencatat aktivitas. Pada denah asli baris tengah tertulis C1, C2, C4, C5, C6, C7, C8, C8, C9.';
  } else if (zone === 'E' && (index + 1 === 5 || index + 1 === 6)) {
    notes = 'Posisi baris tengah Zona E: E6 berada di kiri dan E5 berada di kanan sesuai denah kebun.';
  } else if (zone === 'E' && index + 1 >= 9) {
    notes = 'Mengikuti penomoran denah terbaru di sisi kanan atas bersebelahan dengan F1–F2.';
  } else if (zone === 'F') {
    notes = 'Mengikuti penomoran denah terbaru Zona F (F1–F6).';
  }

  return {
    code,
    zone,
    x,
    y,
    w,
    h,
    capacityHoles,
    areaFunction: isNursery ? 'nursery' : 'production',
    installationType,
    needsPositionCheck,
    notes,
  };
}

function buildBogorBedCoords(): FarmBedLayout[] {
  const beds: FarmBedLayout[] = [];

  // Zona B (11 meja: B1–B11, dengan B7 & B8 sebagai meja semai)
  for (let n = 1; n <= 11; n++) {
    beds.push(makeBed(`B${n}`, 103 + (n - 1) * 49, 191, 43, 92));
  }

  // Zona A (8 meja: A1–A3 vertikal di bawah, A4–A8 horizontal di atas)
  for (let n = 1; n <= 8; n++) {
    if (n <= 3) {
      beds.push(makeBed(`A${n}`, 103 + (n - 1) * 50, 510, 45, 78));
    } else {
      beds.push(makeBed(`A${n}`, 104, 301 + (8 - n) * 38, 141, 33));
    }
  }

  // Zona C (9 meja) & Zona D (9 meja di dalam Greenhouse tertutup)
  for (let n = 1; n <= 9; n++) {
    beds.push(makeBed(`C${n}`, 289, 307 + (n - 1) * 31, 172, 27));
    beds.push(makeBed(`D${n}`, 526, n <= 2 ? 330 + (n - 1) * 27 : 406 + (n - 3) * 27, 170, 24));
  }

  // Zona F (6 meja: F1–F6)
  beds.push(makeBed('F1', 1045, 157, 73, 35));
  beds.push(makeBed('F2', 1045, 197, 73, 32));
  for (let n = 3; n <= 6; n++) {
    beds.push(makeBed(`F${n}`, 1045, 233 + (n - 3) * 31, 132, 27));
  }

  // Zona E (11 meja: E1–E4 atas, E6 kiri / E5 kanan, E7–E8 bawah, E9–E11 kanan atas)
  for (let n = 1; n <= 4; n++) {
    beds.push(makeBed(`E${n}`, 1046 + (n - 1) * 41, 382, 37, 47));
  }
  const eMiddleOrder = [6, 5, 7, 8];
  for (let n = 5; n <= 8; n++) {
    beds.push(
      makeBed(
        `E${eMiddleOrder[n - 5]}`,
        1046 + ((n - 5) % 2) * 82,
        434 + Math.floor((n - 5) / 2) * 31,
        77,
        27
      )
    );
  }
  for (let n = 9; n <= 11; n++) {
    beds.push(makeBed(`E${n}`, 1123, 157 + (n - 9) * 25, 54, 22));
  }

  return beds;
}

export const BOGOR_BED_COORDS: FarmBedLayout[] = buildBogorBedCoords();

export const BOGOR_FACILITIES: FarmFacilityLayout[] = [
  { id: 'fac-gudang', name: 'Gudang', x: 130, y: 111, w: 167, h: 58, topic: 'Stok dan bahan', defaultTask: 'Cek stok nutrisi' },
  { id: 'fac-persemaian', name: 'Persemaian', x: 321, y: 84, w: 289, h: 88, topic: 'Batch bibit', defaultTask: 'Hitung bibit siap pindah' },
  { id: 'fac-packing', name: 'Packing', x: 645, y: 71, w: 113, h: 74, topic: 'Sortasi dan kemasan', defaultTask: 'Rekap berat kemasan' },
  { id: 'fac-wc', name: 'WC', x: 766, y: 74, w: 39, h: 70, topic: 'Sanitasi', defaultTask: 'Periksa kebersihan' },
  { id: 'fac-kantor', name: 'Kantor', x: 815, y: 71, w: 102, h: 74, topic: 'Administrasi', defaultTask: 'Tinjau laporan harian' },
  { id: 'fac-musala', name: 'Musala', x: 927, y: 71, w: 94, h: 74, topic: 'Fasilitas', defaultTask: 'Cek kebersihan' },
  { id: 'fac-display', name: 'Area display', x: 640, y: 163, w: 158, h: 116, topic: 'Kunjungan', defaultTask: 'Siapkan area display' },
  { id: 'fac-rapat', name: 'Ruang rapat', x: 827, y: 159, w: 182, h: 121, topic: 'Agenda dan keputusan', defaultTask: 'Tindak lanjut rapat' },
  { id: 'fac-meja-semai', name: 'Meja semai', x: 770, y: 332, w: 78, h: 115, topic: 'Pembibitan', defaultTask: 'Periksa pertumbuhan bibit' },
  { id: 'fac-panel-surya', name: 'Panel surya', x: 854, y: 314, w: 42, h: 107, topic: 'Perawatan', defaultTask: 'Inspeksi visual panel' },
  { id: 'fac-aula', name: 'Aula', x: 773, y: 459, w: 230, h: 161, topic: 'Jadwal kegiatan', defaultTask: 'Siapkan aula' },
];

export function getZoneCapacityTotal(zone: 'A' | 'B' | 'C' | 'D' | 'E' | 'F'): number {
  return BOGOR_ZONE_CAPACITIES[zone].reduce<number>((sum, n) => sum + (n ?? 0), 0);
}

export function getTotalLegendHoles(): number {
  return (['A', 'B', 'C', 'D', 'E', 'F'] as const).reduce(
    (sum, z) => sum + getZoneCapacityTotal(z),
    0
  );
}

export function getBogorLayoutStats() {
  const productionBeds = BOGOR_BED_COORDS.filter((b) => b.areaFunction === 'production').length;
  const nurseryBeds = BOGOR_BED_COORDS.filter((b) => b.areaFunction === 'nursery').length;
  const checkPositionBeds = BOGOR_BED_COORDS.filter((b) => b.needsPositionCheck).length;
  return {
    productionBeds,
    nurseryBeds,
    totalBeds: BOGOR_BED_COORDS.length,
    totalFacilities: BOGOR_FACILITIES.length,
    checkPositionBeds,
    totalLegendHoles: getTotalLegendHoles(),
  };
}
