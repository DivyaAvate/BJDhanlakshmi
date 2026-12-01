import React, { useState, useEffect } from 'react';
import { Search, RotateCcw } from 'lucide-react';
import { Select } from '../ui/Select';
import { Button } from '../ui/Button';

export interface FilterValues {
  search: string;
  status: string;
  bsm_id?: string;
  range?: string;
}

interface HierarchyFilterBarProps {
  onFilterChange: (filters: FilterValues) => void;
  showStatus?: boolean;
  showBsm?: boolean;
  showDateRange?: boolean;
  statusOptions?: { value: string; label: string }[];
  bsmOptions?: { id: number; name: string; phone: string }[];
  placeholder?: string;
}

export const HierarchyFilterBar: React.FC<HierarchyFilterBarProps> = ({
  onFilterChange,
  showStatus = true,
  showBsm = false,
  showDateRange = false,
  statusOptions = [
    { value: 'All', label: 'All Statuses' },
    { value: 'Active', label: 'Active' },
    { value: 'Inactive', label: 'Inactive' },
    { value: 'Suspended', label: 'Suspended' },
  ],
  bsmOptions = [],
  placeholder = 'Search by name, phone, or email...',
}) => {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('All');
  const [bsmId, setBsmId] = useState('');
  const [range, setRange] = useState('');

  // 350ms debounce for server-side search
  useEffect(() => {
    const timer = setTimeout(() => {
      onFilterChange({
        search: search.trim(),
        status,
        bsm_id: bsmId || undefined,
        range: range || undefined,
      });
    }, 350);

    return () => clearTimeout(timer);
  }, [search, status, bsmId, range]);

  const handleReset = () => {
    setSearch('');
    setStatus('All');
    setBsmId('');
    setRange('');
  };

  const hasActiveFilters = Boolean(search || (status && status !== 'All') || bsmId || range);

  return (
    <div className="bg-white p-4 rounded-xl border border-[#DDE2E8] shadow-xs mb-6 space-y-3">
      <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
        {/* Search Bar */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#8E98A8] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={placeholder}
            className="w-full pl-10 pr-4 py-2 text-xs sm:text-sm border border-[#DDE2E8] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0] transition-colors"
          />
        </div>

        {/* Status Dropdown */}
        {showStatus && (
          <div className="w-full md:w-44">
            <Select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="text-xs sm:text-sm"
            >
              {statusOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </div>
        )}

        {/* BSM Dropdown */}
        {showBsm && bsmOptions.length > 0 && (
          <div className="w-full md:w-52">
            <Select
              value={bsmId}
              onChange={(e) => setBsmId(e.target.value)}
              className="text-xs sm:text-sm"
            >
              <option value="">All Silver Managers</option>
              {bsmOptions.map((b) => (
                <option key={b.id} value={String(b.id)}>
                  {b.name} ({b.phone})
                </option>
              ))}
            </Select>
          </div>
        )}

        {/* Date Range Dropdown */}
        {showDateRange && (
          <div className="w-full md:w-48">
            <Select
              value={range}
              onChange={(e) => setRange(e.target.value)}
              className="text-xs sm:text-sm"
            >
              <option value="">All Time</option>
              <option value="today">Today</option>
              <option value="yesterday">Yesterday</option>
              <option value="last_7_days">Last 7 Days</option>
              <option value="last_30_days">Last 30 Days</option>
              <option value="this_month">This Month</option>
              <option value="previous_month">Previous Month</option>
            </Select>
          </div>
        )}

        {/* Reset Filters */}
        {hasActiveFilters && (
          <Button
            variant="ghost"
            size="sm"
            type="button"
            onClick={handleReset}
            className="text-[#5F6878] hover:text-[#172033] shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
            Reset
          </Button>
        )}
      </div>
    </div>
  );
};

export default HierarchyFilterBar;
