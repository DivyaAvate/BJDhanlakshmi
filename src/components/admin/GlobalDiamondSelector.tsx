import React from 'react';
import { Gem, ChevronDown, RefreshCw } from 'lucide-react';
import { useAdminDiamondScope } from '../../context/DiamondScopeContext';

export const GlobalDiamondSelector: React.FC = () => {
  const {
    selectedDiamond,
    diamonds,
    loading,
    error,
    setSelectedDiamond,
    refreshDiamonds,
    isAllDiamonds,
    selectedDiamondUser,
  } = useAdminDiamondScope();

  return (
    <div
      className="flex items-center gap-1.5 sm:gap-2 bg-[#F7F8FA] border border-[#1557B0]/20 rounded-xl px-2 sm:px-2.5 py-1 sm:py-1.5 shadow-2xs hover:border-[#1557B0]/40 transition-colors w-full md:w-auto min-w-0 justify-between md:justify-start"
      title="Global Diamond Scope Filter (Scope applies across Admin Panel)"
    >
      {/* Label and Diamond Icon */}
      <div className="flex items-center gap-1.5 shrink-0 select-none">
        <div className="w-6 h-6 rounded-lg bg-[#0B1F3A] flex items-center justify-center text-[#C79A3B] shadow-2xs shrink-0">
          <Gem className="w-3.5 h-3.5" />
        </div>
        <span className="text-[10px] sm:text-[11px] font-bold text-[#0B1F3A] uppercase tracking-wider hidden sm:inline">
          Scope:
        </span>
      </div>

      {/* Selector Dropdown */}
      <div className="relative flex-1 min-w-0 flex items-center">
        <select
          id="admin-global-diamond-selector"
          aria-label="Select Diamond Scope"
          value={selectedDiamond}
          disabled={loading && diamonds.length === 0}
          onChange={(e) => setSelectedDiamond(e.target.value)}
          className="appearance-none bg-white text-[#0B1F3A] text-xs font-semibold pl-2 pr-6 sm:pr-7 py-1 sm:py-1.5 rounded-lg border border-slate-200 hover:border-[#1557B0]/40 focus:outline-none focus:ring-2 focus:ring-[#1557B0]/25 focus:border-[#1557B0] cursor-pointer transition-all disabled:opacity-50 disabled:cursor-not-allowed w-full min-w-0 truncate md:max-w-[240px] shadow-2xs"
        >
          <option value="ALL">🌐 All Diamonds (Global)</option>
          {diamonds.map((diamond) => {
            const hasFullName = diamond.full_name && diamond.full_name.trim() !== diamond.name.trim();
            const label = hasFullName
              ? `${diamond.name} (${diamond.full_name}) #${diamond.id}`
              : `${diamond.name} #${diamond.id}`;
            return (
              <option key={diamond.id} value={String(diamond.id)}>
                💎 {label}
              </option>
            );
          })}
        </select>
        <div className="absolute right-1.5 sm:right-2 pointer-events-none text-slate-400 shrink-0">
          <ChevronDown className="w-3.5 h-3.5" />
        </div>
      </div>

      {/* Scope Status Indicator */}
      {!isAllDiamonds && selectedDiamondUser && (
        <span
          className="hidden xl:inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#1557B0]/10 text-[#1557B0] border border-[#1557B0]/20 truncate max-w-[120px] shrink-0"
          title={`Active Scope: ${selectedDiamondUser.name} (${selectedDiamondUser.full_name || ''})`}
        >
          #{selectedDiamondUser.id}
        </span>
      )}

      {/* Quick Refresh Icon */}
      <button
        type="button"
        onClick={() => refreshDiamonds()}
        disabled={loading}
        title="Refresh Diamonds list from server"
        className="w-7 h-7 flex items-center justify-center text-slate-400 hover:text-[#1557B0] hover:bg-white rounded-md transition-colors disabled:opacity-40 shrink-0 cursor-pointer"
        aria-label="Refresh available diamonds"
      >
        <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#1557B0]' : ''}`} />
      </button>

      {/* Error Indicator if any */}
      {error && (
        <span
          className="text-[10px] text-red-500 font-medium hidden sm:inline shrink-0"
          title={error}
        >
          (sync error)
        </span>
      )}
    </div>
  );
};

export default GlobalDiamondSelector;
