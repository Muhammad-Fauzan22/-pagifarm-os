import { createPortal } from 'react-dom';
import React, { useState } from 'react';
import { HelpCircle, Pencil, Check, X } from 'lucide-react';
import { GUIDE_PICTURES } from './guidePictures';
import { getPageGuide, type PageGuideEntry } from '@/domain/dynamicOptions';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/repositories/local/db';
import { isCloud, cloudCommand } from '@/repositories/cloud/client';
import { useApp } from '@/app/providers/AppContext';

interface PageGuideButtonProps {
  pageKey: string;
  overrides?: Record<string, PageGuideEntry>;
  className?: string;
}

/**
 * Tombol "? Panduan" kontekstual yang dapat diedit langsung oleh Owner/Manager.
 */
export const PageGuideButton: React.FC<PageGuideButtonProps> = ({
  pageKey,
  overrides,
  className = '',
}) => {
  const { currentUser, notify } = useApp();
  const canEdit = currentUser.role === 'OWNER';

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const settings=useLiveQuery(()=>db.settings.toCollection().first(),[]);
  const savedOverrides=settings?.pageGuides||{};

  const mergedOverrides = { ...overrides, ...savedOverrides };
  const guide = getPageGuide(pageKey, mergedOverrides);

  const [draftTitle, setDraftTitle] = useState(guide.title);
  const [draftSummary, setDraftSummary] = useState(guide.summary);
  const [draftTips, setDraftTips] = useState(guide.fieldTips.join('\n'));

  const startEdit = () => {
    setDraftTitle(guide.title);
    setDraftSummary(guide.summary);
    setDraftTips(guide.fieldTips.join('\n'));
    setEditing(true);
  };

  const handleSave = async () => {
    const nextEntry: PageGuideEntry = {
      pageKey,
      title: draftTitle.trim() || guide.title,
      summary: draftSummary.trim(),
      fieldTips: draftTips
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
      updatedAt: new Date().toISOString(),
    };
    try {
      if(isCloud)await cloudCommand('setPageGuide',[nextEntry]);
      else if(settings)await db.settings.update(settings.id,{pageGuides:{...savedOverrides,[pageKey]:nextEntry}});
      else throw new Error('Pengaturan belum tersedia.');
      setEditing(false);
      notify('Panduan halaman berhasil diperbarui.');
    }catch(e){notify((e as Error).message,'error');}
  };

  return (
    <>
      <button
        type="button"
        onClick={() => { setOpen(true); setEditing(false); }}
        className={`inline-flex items-center gap-1.5 rounded-input border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-secondary hover:bg-canvas hover:text-ink min-h-[36px] ${className}`}
        aria-label={`Buka panduan ${guide.title}`}
        title={guide.title}
      >
        <HelpCircle className="w-4 h-4 text-forest" />
        <span className="inline">Panduan</span>
      </button>

      {open && createPortal(
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-2 sm:p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`guide-title-${pageKey}`}
        >
          <div className="w-full min-w-0 max-w-lg max-h-[85dvh] overflow-y-auto rounded-2xl border border-line bg-surface p-4 sm:p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <h2
                id={`guide-title-${pageKey}`}
                className="text-base font-semibold text-ink"
              >
                {editing ? 'Ubah Panduan Halaman' : guide.title}
              </h2>
              <button
                type="button"
                onClick={() => { setOpen(false); setEditing(false); }}
                className="inline-flex h-9 w-9 items-center justify-center rounded-input text-ink-secondary hover:bg-canvas"
                aria-label="Tutup panduan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editing ? (
              <div className="mt-3 space-y-3">
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  className="w-full rounded-input border border-line bg-canvas px-3 py-2 text-sm text-ink"
                  placeholder="Judul panduan"
                />
                <textarea
                  rows={2}
                  value={draftSummary}
                  onChange={(e) => setDraftSummary(e.target.value)}
                  className="w-full rounded-input border border-line bg-canvas px-3 py-2 text-sm text-ink"
                  placeholder="Ringkasan singkat..."
                />
                <textarea
                  rows={4}
                  value={draftTips}
                  onChange={(e) => setDraftTips(e.target.value)}
                  className="w-full rounded-input border border-line bg-canvas px-3 py-2 text-sm text-ink"
                  placeholder="Satu poin panduan per baris..."
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="min-h-[38px] rounded-input border border-line px-3 text-xs font-medium text-ink-secondary"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={handleSave}
                    className="inline-flex items-center gap-1 min-h-[38px] rounded-input bg-forest px-4 text-xs font-medium text-on-brand"
                  >
                    <Check className="w-3.5 h-3.5" /> Simpan Panduan
                  </button>
                </div>
              </div>
            ) : (
              <>
                <p className="mt-2 text-sm text-ink-secondary">{guide.summary}</p>
                <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-ink">
                  {guide.fieldTips.map((tip, idx) => (
                    <li key={idx}>{tip}</li>
                  ))}
                </ul>
                {GUIDE_PICTURES[pageKey] && <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {GUIDE_PICTURES[pageKey].map(p => <figure key={p.src}>
                    <img src={p.src} alt="" loading="lazy" className="h-36 w-full rounded-input border border-line object-cover" />
                    <figcaption className="mt-1 text-xs text-ink-secondary">{p.text}</figcaption>
                  </figure>)}
                </div>}
                <div className="mt-4 flex items-center justify-between gap-2">
                  {canEdit ? (
                    <button
                      type="button"
                      onClick={startEdit}
                      className="inline-flex items-center gap-1.5 min-h-[38px] rounded-input border border-line px-3 text-xs font-medium text-ink-secondary hover:bg-canvas"
                    >
                      <Pencil className="w-3.5 h-3.5" /> Edit Panduan
                    </button>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="min-h-[38px] rounded-input bg-forest hover:bg-forest-hover px-4 text-sm font-medium text-on-brand"
                  >
                    Mengerti
                  </button>
                </div>
              </>
            )}
          </div>
        </div>,
        document.body
      )}
    </>
  );
};
