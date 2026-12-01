import React, { useState, useEffect, useMemo } from 'react';
import { MapPin, Search, Check, X, CheckCircle2 } from 'lucide-react';
import Modal from '../../ui/Modal';
import Button from '../../ui/Button';
import Alert from '../../ui/Alert';
import {
  getActiveLocations,
  updateBsmLocations,
  HierarchyUserItem,
  LocationItem
} from '../../../services/hierarchyPortalService';

interface EditBsmLocationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  bsm: HierarchyUserItem | null;
  onSuccess: (updatedName: string) => void;
}

export default function EditBsmLocationsModal({
  isOpen,
  onClose,
  bsm,
  onSuccess,
}: EditBsmLocationsModalProps) {
  const [availableLocations, setAvailableLocations] = useState<LocationItem[]>([]);
  const [selectedLocationIds, setSelectedLocationIds] = useState<number[]>([]);
  const [locationSearch, setLocationSearch] = useState('');
  const [loadingLocations, setLoadingLocations] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen && bsm) {
      setError('');
      setLocationSearch('');
      // Initialize with currently assigned locations
      const initialIds = (bsm.locations || []).map((l: any) => l.id);
      setSelectedLocationIds(initialIds);

      // Load master locations
      setLoadingLocations(true);
      getActiveLocations()
        .then((res) => {
          if (res.success && res.data?.locations) {
            setAvailableLocations(res.data.locations);
          }
        })
        .catch((err) => {
          console.error("Failed to load locations:", err);
          setError("Failed to load locations list.");
        })
        .finally(() => setLoadingLocations(false));
    }
  }, [isOpen, bsm]);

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

  const clearSelections = () => {
    setSelectedLocationIds([]);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bsm) return;

    if (selectedLocationIds.length === 0) {
      setError("At least one assigned location is required for Silver.");
      return;
    }

    setSaving(true);
    setError('');

    try {
      const res = await updateBsmLocations(bsm.id, selectedLocationIds);
      if (res.success) {
        onSuccess(bsm.name);
        onClose();
      } else {
        setError(res.message || "Failed to update locations.");
      }
    } catch (err: any) {
      setError(err.message || "Network error while saving locations.");
    } finally {
      setSaving(false);
    }
  };

  if (!bsm) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#1557B0] flex items-center justify-center">
            <MapPin className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-base font-bold text-neutral-900 leading-tight">
              Manage Territory Locations
            </h3>
            <p className="text-xs text-neutral-500 font-normal">
              Assign or update operational territories for Silver {bsm.name}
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
            disabled={saving}
            className="text-xs px-4"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="edit-bsm-locations-form"
            variant="primary"
            disabled={saving || selectedLocationIds.length === 0}
            className="flex items-center gap-1.5 text-xs px-4 font-semibold"
          >
            {saving ? (
              <span>Saving Changes...</span>
            ) : (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Save Locations ({selectedLocationIds.length})</span>
              </>
            )}
          </Button>
        </div>
      }
    >
      <form id="edit-bsm-locations-form" onSubmit={handleSave} className="space-y-4 pt-1">
        {error && (
          <Alert type="error" title="Update Failed">
            {error}
          </Alert>
        )}

        <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200/80 flex items-center justify-between text-xs">
          <span className="text-neutral-500 font-medium">Managing Silver Manager:</span>
          <span className="font-bold text-neutral-900">{bsm.name} (#{bsm.id})</span>
        </div>

        {/* Multi-Location Selection UI */}
        <div className="space-y-2 p-3 rounded-xl border border-blue-100 bg-blue-50/40">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-semibold text-neutral-800">
              Assigned Locations <span className="text-rose-500">*</span>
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
                  onClick={clearSelections}
                  className="text-[11px] font-medium text-rose-600 hover:text-rose-800 underline"
                >
                  Clear All
                </button>
              )}
            </div>
          </div>

          {/* Search Box */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={locationSearch}
              onChange={(e) => setLocationSearch(e.target.value)}
              placeholder="Search locations by name or base area..."
              disabled={saving || loadingLocations}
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

          {/* Selected Pills */}
          {selectedLocationIds.length > 0 && (
            <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto p-1.5 bg-white/80 rounded-lg border border-neutral-200">
              {selectedLocationIds.map((id) => {
                const loc = availableLocations.find((l) => l.id === id);
                return (
                  <span
                    key={id}
                    className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 text-blue-800 border border-blue-200 rounded text-[11px] font-medium"
                  >
                    {loc?.location_name || `Location #${id}`}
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

          {/* Checkbox List */}
          <div className="max-h-48 overflow-y-auto bg-white rounded-lg border border-neutral-200 divide-y divide-neutral-100">
            {loadingLocations ? (
              <div className="py-4 text-center text-xs text-neutral-400">Loading master locations...</div>
            ) : filteredLocations.length === 0 ? (
              <div className="py-4 text-center text-xs text-neutral-400">
                No locations match &quot;{locationSearch}&quot;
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
                      <span>{loc.location_name}</span>
                      {loc.base_name !== loc.location_name && (
                        <span className="text-[10px] text-neutral-400 font-normal">
                          ({loc.base_name})
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-neutral-400 font-mono">#{loc.id}</span>
                  </label>
                );
              })
            )}
          </div>
          <p className="text-[11px] text-neutral-500">
            Historical retailers and coupons will remain unchanged if locations are modified.
          </p>
        </div>
      </form>
    </Modal>
  );
}
