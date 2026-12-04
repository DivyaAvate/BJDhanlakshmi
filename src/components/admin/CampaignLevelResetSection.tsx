import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, RotateCcw, X } from 'lucide-react';
import { levelLabel, levelPluralLabel } from '../../utils/levelLabels';

/**
 * Campaign-wide "Revert ALL <LEVEL> draws" (operationType LEVEL_RESET_ALL). Testing only: the server
 * hides it (status endpoint returns enabled=false) and refuses it (403) unless
 * DRAW_BULK_RESET_ENABLED=true. A level reset also reverts every level above it, across all ZSMs.
 */

type DrawLevel = 'BSM' | 'ASM' | 'RSM' | 'ZSM';

interface ResetButton {
  drawLevel: DrawLevel;
  levels: DrawLevel[];
  confirmPhrase: string;
  batchesToRevert: number;
}

interface LevelResetPreview {
  success: boolean;
  drawLevel: DrawLevel;
  levels: DrawLevel[];
  confirmPhrase: string;
  minReasonLength: number;
  totalBatches: number;
  totalWinners: number;
  alreadyRevertedSkipped: number;
  byLevel: {
    level: DrawLevel;
    batches: number;
    winners: number;
    by_zsm: { zsm_id: number; zsm_name: string; batches: number; winners: number; in_progress: number }[];
  }[];
  prizeRestore: { zsm_id: number; zsm_name: string; prize_id: number; prize_name: string; quantity_to_restore: number }[];
}

const MIN_REASON = 10;

export function CampaignLevelResetSection({
  getAdminToken,
  onDataChanged,
  refreshTrigger,
}: {
  getAdminToken: () => string;
  onDataChanged: () => void | Promise<void>;
  refreshTrigger?: number;
}) {
  const [enabled, setEnabled] = useState(false);
  const [buttons, setButtons] = useState<ResetButton[]>([]);
  const [activeLevel, setActiveLevel] = useState<DrawLevel | null>(null);
  const [preview, setPreview] = useState<LevelResetPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [reason, setReason] = useState('');
  const [phrase, setPhrase] = useState('');
  const [executing, setExecuting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState('');

  const authHeaders = useCallback((): Record<string, string> => {
    const token = getAdminToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  }, [getAdminToken]);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/draw-revert/level-reset-all/status', { headers: authHeaders() });
      const data = await res.json();
      setEnabled(Boolean(res.ok && data.success && data.enabled));
      setButtons(res.ok && data.success && data.enabled ? data.buttons || [] : []);
    } catch {
      setEnabled(false);
      setButtons([]);
    }
  }, [authHeaders]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus, refreshTrigger]);

  const openPreview = async (level: DrawLevel) => {
    setActiveLevel(level);
    setPreview(null);
    setReason('');
    setPhrase('');
    setError('');
    setPreviewLoading(true);
    try {
      const res = await fetch('/api/admin/draw-revert/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ operationType: 'LEVEL_RESET_ALL', drawLevel: level }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'Failed to build the preview.');
      setPreview(data);
    } catch (err: any) {
      setError(err.message || 'Failed to build the preview.');
    } finally {
      setPreviewLoading(false);
    }
  };

  const close = () => {
    if (executing) return;
    setActiveLevel(null);
    setPreview(null);
  };

  const canExecute =
    !!preview && preview.totalBatches > 0 && reason.trim().length >= MIN_REASON && phrase.trim() === preview.confirmPhrase && !executing;

  const execute = async () => {
    if (!preview || !canExecute) return;
    setExecuting(true);
    setError('');
    try {
      const res = await fetch('/api/admin/draw-revert/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({
          operationType: 'LEVEL_RESET_ALL',
          drawLevel: preview.drawLevel,
          reason: reason.trim(),
          confirmPhrase: phrase.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'Level reset failed. Nothing was reverted.');
      setResult(data.message || 'Level reset completed.');
      setActiveLevel(null);
      setPreview(null);
      await loadStatus();
      await onDataChanged();
    } catch (err: any) {
      setError(err.message || 'Level reset failed. Nothing was reverted.');
    } finally {
      setExecuting(false);
    }
  };

  if (!enabled) return null;

  return (
    <div id="campaign-level-reset-section" className="bg-white rounded-2xl border-2 border-rose-300 shadow-xs p-5 space-y-4">
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
        <div>
          <h2 className="text-base font-extrabold text-rose-800">Campaign-wide level reset (testing only)</h2>
          <p className="text-xs text-slate-600">
            Reverts every completed and in-progress batch of the chosen level and every level above it, across ALL {levelPluralLabel('ZSM')}.
            Winners move to the revert history, prize stock is restored, and batches are marked REVERTED. Keep
            DRAW_BULK_RESET_ENABLED=false during the live event.
          </p>
        </div>
      </div>

      {result && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between gap-2">
          <span>{result}</span>
          <button type="button" onClick={() => setResult('')} className="text-emerald-700"><X className="w-4 h-4" /></button>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {buttons.map((b) => (
          <button
            key={b.drawLevel}
            id={`revert-all-${b.drawLevel.toLowerCase()}-btn`}
            type="button"
            disabled={b.batchesToRevert === 0}
            onClick={() => openPreview(b.drawLevel)}
            title={b.batchesToRevert === 0 ? `Nothing to revert at ${b.levels.map((lv) => levelLabel(lv)).join(' + ')}` : `Reverts ${b.levels.map((lv) => levelLabel(lv)).join(' + ')}`}
            className="flex flex-col items-start gap-1 px-4 py-3 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-left disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-rose-800">
              <RotateCcw className="w-4 h-4" />
              Revert ALL {levelLabel(b.drawLevel)} draws
            </span>
            <span className="text-[11px] text-slate-600">
              {b.levels.map((lv) => levelLabel(lv)).join(' + ')} • {b.batchesToRevert} batch{b.batchesToRevert === 1 ? '' : 'es'}
            </span>
          </button>
        ))}
      </div>

      {activeLevel && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-rose-800">Revert ALL {levelLabel(activeLevel)} draws (campaign-wide)</h3>
              <button type="button" onClick={close} disabled={executing} className="text-slate-500 hover:text-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-6 py-4 overflow-y-auto space-y-4 text-xs">
              {previewLoading && <p className="text-slate-500">Building preview…</p>}

              {preview && (
                <>
                  <p className="font-semibold text-slate-800">
                    {preview.totalBatches} batch{preview.totalBatches === 1 ? '' : 'es'} and {preview.totalWinners} winner
                    {preview.totalWinners === 1 ? '' : 's'} will be reverted ({preview.levels.map((lv) => levelLabel(lv)).join(' + ')}).
                    {preview.alreadyRevertedSkipped > 0 && ` ${preview.alreadyRevertedSkipped} already-reverted batch(es) are skipped.`}
                  </p>

                  <table className="w-full border border-slate-200 rounded-lg overflow-hidden" data-testid="level-reset-preview-table">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="text-left px-3 py-2">Level</th>
                        <th className="text-left px-3 py-2">{levelLabel('ZSM')}</th>
                        <th className="text-right px-3 py-2">Batches</th>
                        <th className="text-right px-3 py-2">Winners</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.byLevel.map((l) =>
                        l.by_zsm.length === 0 ? (
                          <tr key={l.level} className="border-t border-slate-100 text-slate-400">
                            <td className="px-3 py-1.5 font-bold">{levelLabel(l.level)}</td>
                            <td className="px-3 py-1.5" colSpan={3}>nothing to revert</td>
                          </tr>
                        ) : (
                          l.by_zsm.map((z, i) => (
                            <tr key={`${l.level}-${z.zsm_id}`} className="border-t border-slate-100">
                              <td className="px-3 py-1.5 font-bold">{i === 0 ? levelLabel(l.level) : ''}</td>
                              <td className="px-3 py-1.5">
                                {z.zsm_name}
                                {z.in_progress > 0 && <span className="ml-1 text-blue-700">({z.in_progress} in progress)</span>}
                              </td>
                              <td className="px-3 py-1.5 text-right">{z.batches}</td>
                              <td className="px-3 py-1.5 text-right">{z.winners}</td>
                            </tr>
                          ))
                        )
                      )}
                    </tbody>
                  </table>

                  {preview.prizeRestore.length > 0 && (
                    <div>
                      <p className="font-bold text-slate-700 mb-1">Prize stock to restore</p>
                      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-0.5 text-slate-700">
                        {preview.prizeRestore.map((p) => (
                          <li key={`${p.zsm_id}-${p.prize_id}`}>
                            {p.prize_name} × {p.quantity_to_restore} <span className="text-slate-500">({p.zsm_name})</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {preview.totalBatches > 0 && (
                    <div className="space-y-3 pt-2 border-t border-slate-200">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Reason (at least {MIN_REASON} characters) *</label>
                        <textarea
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                          rows={2}
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 focus:outline-none focus:border-rose-600"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-rose-700 mb-1">
                          Type <code>{preview.confirmPhrase}</code> to confirm *
                        </label>
                        <input
                          type="text"
                          value={phrase}
                          onChange={(e) => setPhrase(e.target.value)}
                          placeholder={preview.confirmPhrase}
                          className="w-full rounded-xl border border-rose-300 px-3 py-2 font-mono focus:outline-none focus:border-rose-600"
                        />
                      </div>
                    </div>
                  )}
                </>
              )}

              {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold">{error}</div>}
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={executing}
                onClick={close}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              {preview && preview.totalBatches > 0 && (
                <button
                  id="confirm-level-reset-execute-btn"
                  type="button"
                  disabled={!canExecute}
                  onClick={execute}
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50 cursor-pointer flex items-center gap-2"
                >
                  <RotateCcw className={`w-3.5 h-3.5 ${executing ? 'animate-spin' : ''}`} />
                  {executing ? 'Reverting…' : `REVERT ALL ${levelLabel(preview.drawLevel, 'upper')}`}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
