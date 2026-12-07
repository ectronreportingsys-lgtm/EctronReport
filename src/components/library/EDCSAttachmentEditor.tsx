'use client';

import React from 'react';
import { Paperclip, Trash2, RotateCcw } from 'lucide-react';
import { EDCSAttachment, formatFileSize } from '@/lib/edcsTypes';
import { useLanguage } from '@/components/layout/LanguageProvider';

interface EDCSAttachmentEditorProps {
  versionLabel: string;
  existingAttachments: EDCSAttachment[];
  removedAttachmentIds: Set<string>;
  onToggleRemoveExisting: (attachmentId: string) => void;
  newFiles: File[];
  onAddFiles: (files: File[]) => void;
  onRemoveNewFile: (index: number) => void;
}

export default function EDCSAttachmentEditor({
  versionLabel,
  existingAttachments,
  removedAttachmentIds,
  onToggleRemoveExisting,
  newFiles,
  onAddFiles,
  onRemoveNewFile,
}: EDCSAttachmentEditorProps) {
  const { t } = useLanguage();

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    if (picked.length > 0) {
      onAddFiles(picked);
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-2.5 pt-2 border-t border-[#D2E3F0] dark:border-zinc-800">
      <label className="block font-bold text-[#173B63] dark:text-zinc-300">
        {t(
          `Current Version Attachments (${versionLabel})`,
          `ملفات الإصدار الحالي (${versionLabel})`
        )}
      </label>

      {existingAttachments.length > 0 && (
        <div className="space-y-1.5">
          {existingAttachments.map((att) => {
            const markedForDelete = removedAttachmentIds.has(att.id);
            return (
              <div
                key={att.id}
                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border ${
                  markedForDelete
                    ? 'bg-rose-500/10 border-rose-500/30 opacity-70'
                    : 'bg-[#F0F6FA] dark:bg-zinc-900 border-[#D2E3F0] dark:border-zinc-800'
                }`}
              >
                <span
                  className={`truncate font-medium ${
                    markedForDelete
                      ? 'line-through text-rose-600 dark:text-rose-300'
                      : 'text-[#173B63] dark:text-zinc-200'
                  }`}
                >
                  {att.fileName} ({att.fileSizeLabel})
                </span>
                <button
                  type="button"
                  onClick={() => onToggleRemoveExisting(att.id)}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg font-bold text-[11px] cursor-pointer ${
                    markedForDelete
                      ? 'bg-zinc-200 dark:bg-zinc-800 text-[#173B63] dark:text-zinc-200'
                      : 'bg-rose-500/15 text-rose-600 dark:text-rose-300 hover:bg-rose-500 hover:text-white'
                  }`}
                >
                  {markedForDelete ? (
                    <>
                      <RotateCcw className="w-3 h-3" />
                      <span>{t('Keep', 'تراجع')}</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-3 h-3" />
                      <span>{t('Remove', 'حذف')}</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div className="border-2 border-dashed border-[#BDCEE0] dark:border-zinc-700 rounded-xl p-3.5 text-center hover:border-[#14B8A6] bg-[#F8FAFC] dark:bg-zinc-900/40 relative">
        <input
          type="file"
          multiple
          onChange={handleFilesSelected}
          accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.webp"
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />
        <div className="flex items-center justify-center gap-2 pointer-events-none text-[#0F766E] dark:text-teal-400 font-bold">
          <Paperclip className="w-4 h-4" />
          <span>
            {t(
              'Click or drop files here to add / replace files',
              'اضغط أو اسحب الملفات هنا لإضافة أو تحديث ملف مرفق'
            )}
          </span>
        </div>
      </div>

      {newFiles.length > 0 && (
        <div className="space-y-1.5">
          {newFiles.map((f, idx) => (
            <div
              key={`${f.name}-${idx}`}
              className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-teal-500/10 border border-teal-500/30"
            >
              <span className="truncate font-semibold text-[#0F766E] dark:text-teal-300">
                + {f.name} ({formatFileSize(f.size)})
              </span>
              <button
                type="button"
                onClick={() => onRemoveNewFile(idx)}
                className="text-rose-500 hover:text-rose-400 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
