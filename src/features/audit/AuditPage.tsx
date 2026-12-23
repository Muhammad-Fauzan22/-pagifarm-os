import React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/repositories/local/db';
import { useRowTools } from '@/components/ui/useRowTools';
import type { AuditLog } from '@/types/entities';
import { auditText } from '@/domain/auditText';
import { useApp } from '@/app/providers/AppContext';
import { ROLE_LABELS } from '@/domain/constants';
import { formatDateShort } from '@/utils/format';
import { AccessDenied, Badge, Card, LoadingState, PageHeader } from '@/components/ui';

export const AuditPage: React.FC = () => {
  const { can } = useApp();
  const logs = useLiveQuery(() => db.auditLogs.orderBy('createdAt').reverse().limit(100).toArray(), []);
  const tools = useRowTools<AuditLog>({ name: 'Riwayat aktivitas', rows: logs ?? [], id: (l) => l.id, historyId: (l) => l.entityId, label: (l) => l.actorName + ', ' + formatDateShort(l.createdAt) });

  if (!can('audit.view')) return <AccessDenied moduleName="Riwayat Aktivitas" />;
  if (!logs) return <LoadingState />;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Riwayat Aktivitas"
        subtitle="100 perubahan terakhir: siapa, kapan, dan apa yang diubah."
      />
      <Card padding="none" className="overflow-x-auto">
        {tools.bar}<table className="w-full text-sm">
          <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
            <tr>{tools.head}
              <th className="text-left px-4 py-3 font-medium">Waktu</th>
              <th className="text-left px-4 py-3 font-medium">Pengguna</th>
              <th className="text-left px-4 py-3 font-medium">Yang dilakukan</th>
              <th className="text-left px-4 py-3 font-medium">Kode aksi</th>
              {tools.menuHead}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {tools.view.map((l) => (
              <tr key={l.id} {...tools.rowProps(l)}>{tools.cell(l)}
                <td className="px-4 py-2.5 text-xs whitespace-nowrap">{formatDateShort(l.createdAt)}</td>
                <td className="px-4 py-2.5">
                  <div className="font-medium text-xs">{l.actorName}</div>
                  <div className="text-[11px] text-ink-muted">{ROLE_LABELS[l.actorRole]}</div>
                </td>
                <td className="px-4 py-2.5 text-xs [overflow-wrap:anywhere]"><div className="pf-cell-long">{auditText(l)}</div></td>
                <td className="px-4 py-2.5"><Badge tone="neutral">{l.action}</Badge></td>
                {tools.menuCell(l)}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {tools.overlay}
    </div>
  );
};

export default AuditPage;
