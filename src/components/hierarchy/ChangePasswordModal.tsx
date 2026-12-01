import React, { useState, useEffect } from 'react';
import { KeyRound, Eye, EyeOff, CheckCircle2 } from 'lucide-react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Alert from '../ui/Alert';
import { hierarchyService } from '../../services/hierarchyService';
import { getHierarchyRoleLabel } from '../../config/hierarchyRoles';

export interface ChangePasswordTarget {
  id: number | string;
  name: string;
  role: 'RSM' | 'ASM' | 'BSM' | string;
  phone?: string | null;
  full_name?: string | null;
}

export interface ChangePasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  target: ChangePasswordTarget | null;
  onSuccess: (message: string) => void;
}

export default function ChangePasswordModal({
  isOpen,
  onClose,
  target,
  onSuccess
}: ChangePasswordModalProps) {
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showNewPin, setShowNewPin] = useState(false);
  const [showConfirmPin, setShowConfirmPin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Reset state whenever modal opens or target changes
  useEffect(() => {
    if (isOpen) {
      setNewPin('');
      setConfirmPin('');
      setShowNewPin(false);
      setShowConfirmPin(false);
      setError('');
      setLoading(false);
    }
  }, [isOpen, target]);

  if (!isOpen || !target) return null;

  const roleLabel = getHierarchyRoleLabel(target.role);
  const displayName = target.full_name || target.name;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanNew = newPin.trim();
    const cleanConfirm = confirmPin.trim();

    if (!cleanNew) {
      setError('New PIN is required');
      return;
    }

    if (!/^\d{4}$/.test(cleanNew)) {
      setError('PIN must be exactly 4 numeric digits');
      return;
    }

    if (!cleanConfirm) {
      setError('Please confirm the new PIN');
      return;
    }

    if (cleanNew !== cleanConfirm) {
      setError('New PIN and Confirm PIN do not match');
      return;
    }

    setLoading(true);

    try {
      const res = await hierarchyService.changeHierarchyUserPassword(target.id, cleanNew, cleanConfirm);

      if (res.success) {
        onSuccess(res.message || `${roleLabel} "${displayName}" PIN has been updated successfully.`);
        onClose();
      } else {
        setError(res.message || 'Failed to update PIN. Please verify permissions and try again.');
      }
    } catch (err: any) {
      setError(err?.message || 'A network error occurred while updating PIN.');
    } finally {
      setLoading(false);
    }
  };

  const isMatching = newPin && confirmPin && newPin.length === 4 && newPin === confirmPin;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-neutral-900 leading-snug">
              Change {roleLabel} PIN
            </h3>
            <p className="text-xs text-neutral-500 font-normal">
              Target: <span className="font-semibold text-neutral-800">{displayName}</span>
              {target.phone ? ` • ${target.phone}` : ''} • ID: #{target.id}
            </p>
          </div>
        </div>
      }
      size="sm"
    >
      <form onSubmit={handleSubmit} className="space-y-4 pt-1">
        {error && (
          <Alert type="error" title="PIN Error">
            {error}
          </Alert>
        )}

        {/* New 4-Digit PIN */}
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-neutral-700">
            New 4-Digit Security PIN <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <input
              type={showNewPin ? 'text' : 'password'}
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={4}
              placeholder="••••"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              required
              disabled={loading}
              autoComplete="new-password"
              className="w-full px-3 py-2 pr-10 text-center font-mono tracking-widest text-base font-bold bg-white border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1557B0] focus:border-[#1557B0] disabled:bg-neutral-100 disabled:cursor-not-allowed"
            />
            <button
              type="button"
              onClick={() => setShowNewPin(!showNewPin)}
              tabIndex={-1}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 p-1"
              aria-label={showNewPin ? 'Hide PIN' : 'Show PIN'}
            >
              {showNewPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <span className="text-[11px] text-neutral-500 block">Must be exactly 4 numeric digits (0–9)</span>
        </div>

        {/* Confirm New PIN */}
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-neutral-700">
            Confirm New 4-Digit PIN <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <input
              type={showConfirmPin ? 'text' : 'password'}
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={4}
              placeholder="••••"
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              required
              disabled={loading}
              autoComplete="new-password"
              className="w-full px-3 py-2 pr-10 text-center font-mono tracking-widest text-base font-bold bg-white border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1557B0] focus:border-[#1557B0] disabled:bg-neutral-100 disabled:cursor-not-allowed"
            />
            <button
              type="button"
              onClick={() => setShowConfirmPin(!showConfirmPin)}
              tabIndex={-1}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 p-1"
              aria-label={showConfirmPin ? 'Hide PIN' : 'Show PIN'}
            >
              {showConfirmPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          {confirmPin && (
            <span className={`text-[11px] font-semibold flex items-center gap-1 ${isMatching ? 'text-emerald-600' : 'text-red-500'}`}>
              {isMatching ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" /> PINs match
                </>
              ) : (
                'PINs do not match'
              )}
            </span>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-neutral-100">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={loading}
            className="text-xs"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={loading || newPin.length !== 4 || newPin !== confirmPin}
            className="text-xs bg-[#1557B0] hover:bg-[#11468F] text-white font-semibold flex items-center gap-1.5"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>{loading ? 'Updating PIN...' : 'Save New PIN'}</span>
          </Button>
        </div>
      </form>
    </Modal>
  );
}
