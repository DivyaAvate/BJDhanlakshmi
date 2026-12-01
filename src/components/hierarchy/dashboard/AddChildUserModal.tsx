import React, { useState, useEffect, useMemo } from 'react';
import { User, Phone, Lock, Mail, MapPin, Building, Eye, EyeOff, UserPlus, KeyRound, CheckCircle2, Sparkles, Search, Check, X } from 'lucide-react';
import Modal from '../../ui/Modal';
import Button from '../../ui/Button';
import Input from '../../ui/Input';
import Alert from '../../ui/Alert';
import Badge from '../../ui/Badge';
import {
  createHierarchyChild,
  getNextTierName,
  getActiveLocations,
  LocationItem
} from '../../../services/hierarchyPortalService';
import { sanitizeMobileInput, isValidIndianMobile } from '../../../utils/mobileValidation';

export interface AddChildUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (subordinateName: string, role: string) => void;
  parentRole: 'ZSM' | 'RSM' | 'ASM' | 'BSM';
  parentName?: string;
  parentUserId?: number;
  zsmId?: number | string;
}

export function getChildRole(parentRole?: string): 'RSM' | 'ASM' | 'BSM' | null {
  switch (parentRole) {
    case 'ZSM':
      return 'RSM';
    case 'RSM':
      return 'ASM';
    case 'ASM':
      return 'BSM';
    default:
      return null;
  }
}

export function getRoleTitle(role?: string | null): string {
  switch (role) {
    case 'ZSM':
      return 'Diamond';
    case 'RSM':
      return 'Platinum';
    case 'ASM':
      return 'Gold';
    case 'BSM':
      return 'Silver';
    default:
      return role || '';
  }
}

export function getTierBasePrefix(role?: string | null): string {
  switch (role) {
    case 'ZSM':
      return 'Diamond';
    case 'RSM':
      return 'Platinum';
    case 'ASM':
      return 'Gold';
    case 'BSM':
      return 'Silver';
    default:
      return 'Member';
  }
}

export default function AddChildUserModal({
  isOpen,
  onClose,
  onSuccess,
  parentRole,
  parentName,
  parentUserId,
  zsmId,
}: AddChildUserModalProps) {
  const targetRole = getChildRole(parentRole);

  const [autoName, setAutoName] = useState('');
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [fetchingName, setFetchingName] = useState(false);
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [address, setAddress] = useState('');
  const [pinCode, setPinCode] = useState('');

  // Multi-location assignment state for BSM / Silver
  const [availableLocations, setAvailableLocations] = useState<LocationItem[]>([]);
  const [selectedLocationIds, setSelectedLocationIds] = useState<number[]>([]);
  const [locationSearch, setLocationSearch] = useState('');
  const [locationsLoading, setLocationsLoading] = useState(false);

  const [showPin, setShowPin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Reset state and fetch next auto-assigned name whenever modal opens
  useEffect(() => {
    if (isOpen && targetRole) {
      setFullName('');
      setMobile('');
      setEmail('');
      setPin('');
      setConfirmPin('');
      setAddress('');
      setPinCode('');
      setSelectedLocationIds([]);
      setLocationSearch('');
      setShowPin(false);
      setError('');
      setLoading(false);

      setFetchingName(true);
      getNextTierName(targetRole)
        .then((res) => {
          if (res.success && res.data?.nextName) {
            setAutoName(res.data.nextName);
          } else {
            setAutoName(getTierBasePrefix(targetRole));
          }
        })
        .catch(() => {
          setAutoName(getTierBasePrefix(targetRole));
        })
        .finally(() => {
          setFetchingName(false);
        });

      // If creating BSM, load active locations scoped to parent ASM's ZSM
      if (targetRole === 'BSM') {
        setLocationsLoading(true);
        getActiveLocations({ asmId: parentUserId, zsmId })
          .then((res) => {
            if (res.success && res.data?.locations) {
              setAvailableLocations(res.data.locations);
            } else {
              setAvailableLocations([]);
            }
          })
          .catch((err) => {
            console.error("Failed to load locations:", err);
            setAvailableLocations([]);
          })
          .finally(() => setLocationsLoading(false));
      }
    }
  }, [isOpen, targetRole, parentUserId, zsmId]);

  // Filtered locations based on search
  const filteredLocations = useMemo(() => {
    if (!locationSearch.trim()) return availableLocations;
    const term = locationSearch.toLowerCase();
    return availableLocations.filter(
      (loc) =>
        loc.location_name.toLowerCase().includes(term) ||
        loc.base_name.toLowerCase().includes(term)
    );
  }, [availableLocations, locationSearch]);

  const toggleLocation = (id: number) => {
    setSelectedLocationIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectAllFiltered = () => {
    const filteredIds = filteredLocations.map((l) => l.id);
    setSelectedLocationIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
  };

  const clearLocationSelections = () => {
    setSelectedLocationIds([]);
  };

  if (!targetRole) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    // Mandatory Full Name validation
    const cleanFullName = fullName.trim();
    if (!cleanFullName || cleanFullName.length < 2) {
      setError('Full Name is required and must be at least 2 characters');
      return;
    }

    // Mandatory Mobile Number validation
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

    // Mandatory 4-digit PIN validation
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

    // Mandatory BSM Location Assignment Check
    if (targetRole === 'BSM' && selectedLocationIds.length === 0) {
      setError('Mandatory: At least one territory location must be assigned to Silver.');
      return;
    }

    if (pinCode && pinCode.trim() !== '') {
      const cleanPinCode = pinCode.trim();
      if (cleanPinCode.length > 10) {
        setError('PIN code cannot exceed 10 characters');
        return;
      }
    }

    setLoading(true);

    try {
      const res = await createHierarchyChild({
        name: autoName,
        full_name: cleanFullName,
        mobile: cleanMobile,
        phone: cleanMobile,
        email: cleanEmail || undefined,
        pin: cleanPin,
        address: address.trim() || null,
        pin_code: pinCode.trim() || null,
        role: targetRole,
        parent_id: parentUserId,
        location_ids: targetRole === 'BSM' ? selectedLocationIds : undefined,
      });

      if (res.success && res.data?.user) {
        onSuccess(res.data.user.name || autoName, targetRole);
        onClose();
      } else {
        setError(res.message || `Failed to create ${getRoleTitle(targetRole)}. Please verify input details.`);
      }
    } catch {
      setError('Network communication failure during subordinate creation');
    } finally {
      setLoading(false);
    }
  };

  const getRoleBadgeVariant = (role: string) => {
    switch (role) {
      case 'RSM':
        return 'accent';
      case 'ASM':
        return 'primary';
      case 'BSM':
        return 'success';
      default:
        return 'default';
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      title={
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#1557B0] flex items-center justify-center">
            <UserPlus className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-base font-bold text-neutral-900 leading-tight">
              Add {getRoleTitle(targetRole)} Subordinate
            </h3>
            <p className="text-xs text-neutral-500 font-normal">
              Register a new {getRoleTitle(targetRole)} Manager in your downline
            </p>
          </div>
        </div>
      }
      footer={
        <div className="flex items-center justify-end gap-2.5 w-full">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={loading}
            className="text-xs px-4"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="add-child-user-form"
            variant="primary"
            disabled={loading || fetchingName}
            className="flex items-center gap-1.5 text-xs px-4 font-semibold"
          >
            {loading ? (
              <span>Creating {getRoleTitle(targetRole)}...</span>
            ) : (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Create {getRoleTitle(targetRole)}</span>
              </>
            )}
          </Button>
        </div>
      }
    >
      <form id="add-child-user-form" onSubmit={handleSubmit} className="space-y-4 pt-1">
        {/* Hierarchy Context Banner */}
        <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200/80 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-neutral-500 font-medium">Reporting Supervisor:</span>
            <span className="font-semibold text-neutral-900">
              {parentName || 'You'} ({getRoleTitle(parentRole)})
            </span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-neutral-500 font-medium">Assigned Subordinate Role:</span>
            <Badge variant={getRoleBadgeVariant(targetRole)} size="sm">
              {getRoleTitle(targetRole)} Manager
            </Badge>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-neutral-500 font-medium">Tier Name Assignment:</span>
            <span className="inline-flex items-center gap-1 font-semibold text-blue-700">
              <Sparkles className="w-3 h-3 text-[#C79A3B]" />
              {getTierBasePrefix(targetRole)} Sequence
            </span>
          </div>
        </div>

        {error && (
          <Alert type="error" title="Creation Failed">
            {error}
          </Alert>
        )}

        {/* Auto-Assigned Name (Read-Only) */}
        <div>
          <label className="block text-xs font-semibold text-neutral-700 mb-1 flex items-center justify-between">
            <span>Tier Sequence Name (Auto-Assigned) <span className="text-rose-500">*</span></span>
            <span className="text-[11px] text-neutral-400 font-normal">System Managed</span>
          </label>
          <div className="relative">
            <User className="w-4 h-4 text-[#1557B0] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              name="name"
              value={autoName}
              readOnly
              placeholder={fetchingName ? 'Generating next tier name...' : getTierBasePrefix(targetRole)}
              disabled={loading || fetchingName}
              className="pl-9 text-xs font-semibold bg-neutral-100 text-neutral-800 cursor-not-allowed"
            />
          </div>
          <p className="text-[11px] text-neutral-500 mt-1">
            Assigned sequentially: {getTierBasePrefix(targetRole)}, {getTierBasePrefix(targetRole)}1, {getTierBasePrefix(targetRole)}2...
          </p>
        </div>

        {/* Full Name (Mandatory) */}
        <div>
          <label className="block text-xs font-semibold text-neutral-700 mb-1">
            Full Name <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <User className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              name="full_name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Rahul Sharma"
              required
              disabled={loading}
              className="pl-9 text-xs"
            />
          </div>
          <p className="text-[11px] text-neutral-500 mt-1">
            Real person's name
          </p>
        </div>

        {/* Mobile Number (Mandatory) */}
        <div>
          <label className="block text-xs font-semibold text-neutral-700 mb-1">
            Mobile Number <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <Phone className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              type="tel"
              inputMode="numeric"
              maxLength={10}
              name="mobile"
              value={mobile}
              onChange={(e) => setMobile(sanitizeMobileInput(e.target.value))}
              placeholder="e.g. 9876543210"
              required
              disabled={loading}
              className="pl-9 text-xs"
            />
          </div>
          <p className="text-[11px] text-neutral-500 mt-1">
            10-digit mobile number (used as login identifier)
          </p>
        </div>

        {/* Email Address (Optional) */}
        <div>
          <label className="block text-xs font-semibold text-neutral-700 mb-1">
            Email Address <span className="text-neutral-400 font-normal">(Optional)</span>
          </label>
          <div className="relative">
            <Mail className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              type="email"
              name="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="e.g. subordinate@corporate.com"
              disabled={loading}
              className="pl-9 text-xs"
            />
          </div>
          <p className="text-[11px] text-neutral-500 mt-1">
            Corporate or personal email address (optional)
          </p>
        </div>

        {/* Assigned Territory Locations (Mandatory for Silver / BSM) */}
        {targetRole === 'BSM' && (
          <div className="space-y-1.5 p-3 rounded-xl border border-blue-100 bg-blue-50/40">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-neutral-800">
                Assigned Territory Locations <span className="text-rose-500">*</span>
                <span className="ml-1.5 px-2 py-0.5 text-[11px] font-bold rounded-full bg-blue-100 text-[#1557B0]">
                  {selectedLocationIds.length} Selected
                </span>
              </label>
              <div className="flex items-center gap-2">
                {filteredLocations.length > 0 && (
                  <button
                    type="button"
                    onClick={selectAllFiltered}
                    className="text-[11px] font-medium text-blue-600 hover:text-blue-800 underline"
                  >
                    Select All Filtered
                  </button>
                )}
                {selectedLocationIds.length > 0 && (
                  <button
                    type="button"
                    onClick={clearLocationSelections}
                    className="text-[11px] font-medium text-rose-600 hover:text-rose-800 underline"
                  >
                    Clear All
                  </button>
                )}
              </div>
            </div>

            {/* Search Filter Box */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={locationSearch}
                onChange={(e) => setLocationSearch(e.target.value)}
                placeholder="Search territory locations (e.g. Satara, Karad)..."
                disabled={loading || locationsLoading}
                className="w-full pl-8 pr-7 py-1.5 text-xs bg-white border border-neutral-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#1557B0]"
              />
              {locationSearch && (
                <button
                  type="button"
                  onClick={() => setLocationSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 p-0.5"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Selected Pills Preview */}
            {selectedLocationIds.length > 0 && (
              <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto p-1.5 bg-white/80 rounded-lg border border-neutral-200">
                {selectedLocationIds.map((id) => {
                  const loc = availableLocations.find((l) => l.id === id);
                  return (
                    <span
                      key={id}
                      className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 text-blue-800 border border-blue-200 rounded text-[11px] font-medium"
                    >
                      <span>{loc?.location_name || `Location #${id}`}</span>
                      <span className="text-[10px] text-blue-500 font-mono font-normal">#{id}</span>
                      <button
                        type="button"
                        onClick={() => toggleLocation(id)}
                        className="text-blue-500 hover:text-rose-600 ml-0.5"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}

            {/* Locations Checkbox Scrollable List */}
            <div className="max-h-40 overflow-y-auto bg-white rounded-lg border border-neutral-200 divide-y divide-neutral-100">
              {locationsLoading ? (
                <div className="py-4 text-center text-xs text-neutral-400">Loading authorized Diamond territory locations...</div>
              ) : filteredLocations.length === 0 ? (
                <div className="py-4 text-center text-xs text-neutral-400 px-3">
                  {availableLocations.length === 0
                    ? "No authorized territory locations found for this Gold manager's Diamond scope."
                    : `No locations found matching "${locationSearch}"`}
                </div>
              ) : (
                filteredLocations.map((loc) => {
                  const isChecked = selectedLocationIds.includes(loc.id);
                  return (
                    <label
                      key={loc.id}
                      className={`flex items-center justify-between px-3 py-1.5 cursor-pointer hover:bg-neutral-50 transition-colors text-xs ${
                        isChecked ? 'bg-blue-50/50 font-semibold text-blue-900' : 'text-neutral-700'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleLocation(loc.id)}
                          className="w-3.5 h-3.5 rounded border-neutral-300 text-[#1557B0] focus:ring-blue-500"
                        />
                        <span className="font-medium">{loc.location_name}</span>
                        {loc.base_name !== loc.location_name && (
                          <span className="text-[10px] text-neutral-400 font-normal">
                            ({loc.base_name})
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-neutral-400 font-mono">Location ID: #{loc.id}</span>
                    </label>
                  );
                })
              )}
            </div>
            <p className="text-[11px] text-neutral-500">
              Assign one or more territory locations to this Silver. At least 1 location is mandatory.
            </p>
          </div>
        )}

        {/* 4-Digit Security PIN & Confirm PIN */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              4-Digit PIN <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                type={showPin ? 'text' : 'password'}
                name="pin"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="••••"
                maxLength={4}
                inputMode="numeric"
                pattern="[0-9]*"
                required
                disabled={loading}
                className="pl-9 pr-8 text-xs font-mono tracking-widest text-center"
              />
              <button
                type="button"
                onClick={() => setShowPin(!showPin)}
                tabIndex={-1}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 p-0.5"
              >
                {showPin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
            <p className="text-[10px] text-neutral-400 mt-0.5">4 numeric digits</p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Confirm PIN <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                type={showPin ? 'text' : 'password'}
                name="confirmPin"
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="••••"
                maxLength={4}
                inputMode="numeric"
                pattern="[0-9]*"
                required
                disabled={loading}
                className="pl-9 pr-2 text-xs font-mono tracking-widest text-center"
              />
            </div>
            <p className="text-[10px] text-neutral-400 mt-0.5">Re-enter 4 digits</p>
          </div>
        </div>

        {/* PIN Code */}
        <div>
          <label className="block text-xs font-semibold text-neutral-700 mb-1">
            Area PIN Code <span className="text-neutral-400 font-normal">(Optional)</span>
          </label>
          <div className="relative">
            <MapPin className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              name="pin_code"
              value={pinCode}
              onChange={(e) => setPinCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="e.g. 411001"
              maxLength={10}
              disabled={loading}
              className="pl-9 text-xs font-mono"
            />
          </div>
        </div>

        {/* Territory / Office Address */}
        <div>
          <label className="block text-xs font-semibold text-neutral-700 mb-1">
            Territory / Office Address <span className="text-neutral-400 font-normal">(Optional)</span>
          </label>
          <div className="relative">
            <Building className="w-4 h-4 text-neutral-400 absolute left-3 top-2.5 pointer-events-none" />
            <textarea
              name="address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Regional/Area office address details..."
              rows={2}
              disabled={loading}
              className="w-full pl-9 pr-3 py-2 text-xs border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1557B0] focus:border-transparent transition-all placeholder:text-neutral-400 disabled:bg-neutral-100 resize-none"
            />
          </div>
        </div>
      </form>
    </Modal>
  );
}

