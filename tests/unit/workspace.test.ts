import { expect, it, describe } from 'vitest';
import {
  shift,
  monday,
  capture,
  progress,
  activeTasks,
  matches,
  overdue,
  weekItems,
  taskStage,
  type Entry,
} from '../../src/domain/workspace';
import { STAGES } from '../../src/domain/noteCard';
import type { FarmTask } from '../../src/types/entities';

const e: Entry = {
  key: 'a',
  title: 'Pompa',
  kind: 'Catatan',
  from: '2026-12-28',
  due: '2026-12-30',
  stage: STAGES[0],
  person: 'Tim',
  summary: 'Cek aliran',
  scope: 'Tim',
  pin: false,
  own: true,
  go: () => {},
};
describe('Ruang kerja', () => {
  it('menghitung tanggal tanpa pergeseran zona waktu', () => {
    expect(monday('2027-01-03')).toBe('2026-12-28');
    expect(shift('2028-02-28', 1)).toBe('2028-02-29');
    expect(capture('Ganti air /besok', '2026-12-31')).toEqual({
      title: 'Ganti air',
      body: '',
      due: '2027-01-01',
    });
    expect(capture('https://example.org/besok', e.from).due).toBe('');
    expect(capture('Cek /minggu-depan', e.from).due).toBe('2027-01-04');
  });
  it('tidak menghitung tugas dibatalkan dan menutup tugas orang lain bagi pelaksana', () => {
    const a = { assignedToId: 'u', status: 'SELESAI' } as FarmTask,
      b = { ...a, assignedToId: 'v' },
      c: FarmTask = { ...a, status: 'DIBATALKAN' };
    expect(activeTasks([a, b, c], 'u', false)).toEqual([a]);
    expect(activeTasks([a, b, c], 'u', true)).toEqual([a, b]);
    expect(taskStage('MENUNGGU_VERIFIKASI')).not.toBe('Selesai');
  });
  it('menyaring tanpa menghitung ulang item selesai sebagai terlambat', () => {
    expect(overdue(e, '2027-01-01')).toBe(true);
    expect(overdue({ ...e, stage: STAGES[2] }, '2027-01-01')).toBe(false);
    expect(matches(e, 'poMPa tim', 'Catatan', 'Hari ini', e.due)).toBe(true);
    expect(matches(e, '', 'Tugas', '', e.due)).toBe(false);
    expect(weekItems([e, { ...e, due: '' }, { ...e, due: '2027-01-04' }], e.from)).toEqual([e]);
  });
  it('menghitung hanya langkah yang terisi', () =>
    expect(progress('[x] Pompa\n[ ] Filter\n[ ] \nCatatan')).toEqual({ done: 1, total: 2 }));
});
