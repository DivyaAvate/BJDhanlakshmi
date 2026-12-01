import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { CreditCard, CheckCircle2, Lock } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { Alert } from '../ui/Alert';
import { Spinner } from '../ui/Spinner';
import { ZsmUser, hierarchyService } from '../../services/hierarchyService';
import { sanitizeMobileInput, isValidIndianMobile } from '../../utils/mobileValidation';

interface ZsmFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  zsmToEdit?: ZsmUser | null;
}

export const ZsmFormModal: React.FC<ZsmFormModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  zsmToEdit,
}) => {
  const navigate = useNavigate();
  const isEdit = Boolean(zsmToEdit);

  const [name, setName] = useState('');
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');

  const [fetchingName, setFetchingName] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdDiamondPrompt, setCreatedDiamondPrompt] = useState<{ id: number; name: string } | null>(null);

  // Initialize or reset form when modal opens
  useEffect(() => {
    if (isOpen) {
      if (zsmToEdit) {
        setName(zsmToEdit.name || '');
        setFullName(zsmToEdit.full_name || '');
        setMobile(zsmToEdit.phone || zsmToEdit.mobile || '');
        setEmail(zsmToEdit.email || '');
        setAddress(zsmToEdit.address || '');
        setPinCode(zsmToEdit.pin_code || '');
        setPin('');
        setConfirmPin('');
      } else {
        setName('');
        setFullName('');
        setMobile('');
        setEmail('');
        setAddress('');
        setPinCode('');
        setPin('');
        setConfirmPin('');
        // Fetch server-side preview of auto-assigned name
        setFetchingName(true);
        hierarchyService
          .getNextTierName('ZSM')
          .then((res) => {
            if (res.success && res.data?.nextName) {
              setName(res.data.nextName);
            }
          })
          .catch(() => {
            setName('Diamond');
          })
          .finally(() => {
            setFetchingName(false);
          });
      }
      setError(null);
    }
  }, [isOpen, zsmToEdit]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Full Name validation (Mandatory)
    const cleanFullName = fullName.trim();
    if (!cleanFullName || cleanFullName.length < 2) {
      setError('Full Name is required and must be at least 2 characters');
      return;
    }

    // Mobile Number validation (Mandatory)
    const cleanMobile = sanitizeMobileInput(mobile);
    if (!cleanMobile) {
      setError('Mobile Number is required');
      return;
    }
    if (!isValidIndianMobile(cleanMobile)) {
      setError('Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9');
      return;
    }

    // Email validation (OPTIONAL)
    const cleanEmail = email.trim();
    if (cleanEmail) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(cleanEmail)) {
        setError('Please enter a valid email address');
        return;
      }
    }

    if (!isEdit) {
      const cleanPin = pin.trim();
      const cleanConfirmPin = confirmPin.trim();

      if (!cleanPin || !/^\d{4}$/.test(cleanPin)) {
        setError('4-digit numeric PIN is required');
        return;
      }
      if (cleanPin !== cleanConfirmPin) {
        setError('PIN and Confirm PIN do not match');
        return;
      }
    }

    setLoading(true);

    try {
      if (isEdit && zsmToEdit) {
        const res = await hierarchyService.updateZsm(zsmToEdit.id, {
          name: name.trim(),
          full_name: cleanFullName,
          mobile: cleanMobile,
          phone: cleanMobile,
          email: cleanEmail || undefined,
          address: address.trim() || undefined,
          pin_code: pinCode.trim() || undefined,
        });

        if (res.success) {
          onSuccess();
          onClose();
        } else {
          setError(res.message || 'Failed to update Diamond');
        }
      } else {
        const res = await hierarchyService.createZsm({
          name: name.trim(),
          full_name: cleanFullName,
          mobile: cleanMobile,
          phone: cleanMobile,
          email: cleanEmail || undefined,
          pin: pin.trim(),
          address: address.trim() || undefined,
          pin_code: pinCode.trim() || undefined,
        });

        if (res.success) {
          const rawData: any = res.data;
          const createdId = rawData?.data?.id || rawData?.user?.id || rawData?.id;
          const createdName = rawData?.data?.name || rawData?.user?.name || name || 'Diamond';
          if (createdId) {
            setCreatedDiamondPrompt({ id: createdId, name: createdName });
          } else {
            onSuccess();
            onClose();
          }
        } else {
          setError(res.message || 'Failed to create Diamond');
        }
      }
    } catch (err: any) {
      setError(err.message || 'An unexpected error occurred');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (createdDiamondPrompt) {
          setCreatedDiamondPrompt(null);
          onSuccess();
        }
        onClose();
      }}
      title={
        createdDiamondPrompt
          ? 'Diamond Created'
          : isEdit
          ? 'Edit Diamond Account'
          : 'Create New Diamond Manager'
      }
      description={
        createdDiamondPrompt
          ? 'Next step: configure territory payment settings.'
          : isEdit
          ? 'Update territory manager contact details. PIN updates are managed via dedicated security protocols.'
          : 'Provision a new Diamond Manager (root tier). System name is automatically generated sequentially.'
      }
      size="lg"
      footer={
        createdDiamondPrompt ? null : (
          <div className="flex items-center justify-end gap-3 w-full">
            <Button variant="outline" type="button" onClick={onClose} disabled={loading}>
              Cancel
            </Button>
            <Button variant="primary" type="button" onClick={handleSubmit} disabled={loading || fetchingName}>
              {loading ? (
                <span className="flex items-center gap-2">
                  <Spinner size="sm" />
                  <span>{isEdit ? 'Saving Changes...' : 'Creating Diamond...'}</span>
                </span>
              ) : (
                <span>{isEdit ? 'Save Changes' : 'Create Diamond'}</span>
              )}
            </Button>
          </div>
        )
      }
    >
      {createdDiamondPrompt ? (
        <div className="py-4 space-y-4 text-center">
          <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <h4 className="text-base font-bold text-gray-900">
              Diamond Manager Created Successfully!
            </h4>
            <p className="text-xs text-gray-500 mt-1 max-w-sm mx-auto">
              <strong>{createdDiamondPrompt.name} (#{createdDiamondPrompt.id})</strong> has been registered.
              Payment settings have been initialized in safe unconfigured mode.
            </p>
          </div>

          <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-xl text-left text-xs text-blue-900 space-y-1">
            <p className="font-bold flex items-center gap-1.5">
              <CreditCard className="w-4 h-4 text-[#1557B0]" />
              <span>Next Step: Configure Independent Payment Settings</span>
            </p>
            <p className="text-[11px] text-blue-800 leading-relaxed">
              Configure this Diamond territory&apos;s UPI ID, bank account, QR code scanner, and Razorpay gateway credentials.
            </p>
          </div>

          <div className="flex items-center justify-center gap-3 pt-3">
            <Button
              variant="outline"
              onClick={() => {
                setCreatedDiamondPrompt(null);
                onSuccess();
                onClose();
              }}
            >
              Configure Later
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                const id = createdDiamondPrompt.id;
                setCreatedDiamondPrompt(null);
                onSuccess();
                onClose();
                navigate(`/admin/settings?tab=payment&zsm_id=${id}`);
              }}
              className="flex items-center gap-1.5 bg-[#1557B0] hover:bg-[#0F4591]"
            >
              <CreditCard className="w-4 h-4" />
              <span>Configure Payment Settings Now</span>
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <Alert type="error" title="Validation Error" isDismissible onDismiss={() => setError(null)}>
            {error}
          </Alert>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="System Name (Auto-Generated) *"
            placeholder={fetchingName ? 'Generating tier name...' : 'Diamond'}
            value={name}
            readOnly
            disabled={loading || fetchingName}
            helperText="Assigned automatically via corporate sequence (Diamond, Diamond1...)"
            className="bg-neutral-100 font-semibold text-neutral-800 cursor-not-allowed"
          />

          <Input
            label="Full Name *"
            placeholder="e.g. Rahul Sharma"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
            disabled={loading}
            helperText="Real person's name"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {isEdit ? (
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1 flex items-center justify-between">
                <span>Mobile Number (Login Identifier)</span>
                <span className="flex items-center gap-1 text-[11px] font-semibold text-neutral-500 bg-neutral-100 px-2 py-0.5 rounded border border-neutral-200">
                  <Lock className="w-3 h-3 text-neutral-500" />
                  Read-Only
                </span>
              </label>
              <div className="w-full px-3 py-2 bg-neutral-100/90 border border-neutral-200 rounded-lg text-neutral-700 font-mono text-sm flex items-center justify-between cursor-not-allowed select-none">
                <span>{mobile || '—'}</span>
                <Lock className="w-4 h-4 text-neutral-400" />
              </div>
              <p className="text-[11px] text-neutral-500 mt-1">
                Permanent login identifier. Phone numbers cannot be modified.
              </p>
            </div>
          ) : (
            <Input
              label="Mobile Number *"
              type="tel"
              inputMode="numeric"
              maxLength={10}
              placeholder="e.g. 9876543210"
              value={mobile}
              onChange={(e) => setMobile(sanitizeMobileInput(e.target.value))}
              required
              disabled={loading}
              helperText="10-digit mobile number (used as login identifier)"
            />
          )}

          <Input
            label="Email (Optional)"
            type="email"
            placeholder="e.g. rahul@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={loading}
            helperText="Corporate or personal email address (optional)"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="PIN Code"
            placeholder="411001"
            value={pinCode}
            onChange={(e) => setPinCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            disabled={loading}
          />

          <Input
            label="Office / Residential Address"
            placeholder="Building, Street, Area, City"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            disabled={loading}
          />
        </div>

        {!isEdit && (
          <div className="pt-3 border-t border-[#EEF1F4]">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="4-Digit Security PIN *"
                type="password"
                placeholder="••••"
                maxLength={4}
                inputMode="numeric"
                pattern="[0-9]*"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                required
                disabled={loading}
                helperText="Must be exactly 4 numeric digits"
              />

              <Input
                label="Confirm 4-Digit PIN *"
                type="password"
                placeholder="••••"
                maxLength={4}
                inputMode="numeric"
                pattern="[0-9]*"
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                required
                disabled={loading}
                helperText="Re-enter same 4-digit PIN"
              />
            </div>
          </div>
        )}
      </form>
    )}
  </Modal>
  );
};

export default ZsmFormModal;

