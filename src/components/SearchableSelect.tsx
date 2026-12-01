import { useState, useRef, useEffect, useId } from 'react';
import { ChevronDown, Search, X, AlertCircle } from 'lucide-react';
import { cn } from '../lib/utils';

export interface Option {
  value: string;
  label: string;
}

interface SearchableSelectProps {
  options: Option[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  required?: boolean;
  label?: string;
  error?: string;
  helperText?: string;
}

export default function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = "Select an option",
  className = "",
  disabled = false,
  required = false,
  label,
  error,
  helperText,
}: SearchableSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const dropdownRef = useRef<HTMLDivElement>(null);
  const selectId = useId();

  // Find the selected option's label to display
  const selectedOption = options.find(opt => opt.value === value);
  const displayValue = selectedOption ? selectedOption.label : "";

  // Handle clicking outside to close
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Filter options based on search query
  const filteredOptions = options.filter(opt =>
    opt.label.toLowerCase().includes(search.toLowerCase()) || 
    opt.value.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className={cn("w-full space-y-1.5 text-left", className)} ref={dropdownRef}>
      {label && (
        <label
          htmlFor={selectId}
          className="block text-xs font-semibold text-[#172033] tracking-wide"
        >
          {label.replace(/\s*\*+$/, '')}
          {required && <span className="text-[#C62828] ml-1">*</span>}
        </label>
      )}

      <div className="relative">
        {/* Hidden native select for form state tracking */}
        <select 
          id={selectId}
          value={value} 
          onChange={(e) => onChange(e.target.value)} 
          className="sr-only" 
          disabled={disabled}
          tabIndex={-1}
          aria-hidden="true"
        >
          <option value="">{placeholder}</option>
          {options.map(o => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>

        {/* Select trigger button */}
        <button 
          type="button"
          disabled={disabled}
          onClick={() => {
            if (!disabled) {
              setIsOpen(!isOpen);
              if (!isOpen) setSearch("");
            }
          }}
          className={cn(
            "flex items-center justify-between w-full px-3.5 py-2.5 bg-white border rounded-lg text-left text-sm transition-all duration-150 outline-none select-none",
            error
              ? "border-[#C62828] focus:ring-2 focus:ring-[#C62828]/20"
              : "border-[#DDE2E8] hover:border-[#BAC2CB] focus:border-[#1557B0] focus:ring-2 focus:ring-[#1557B0]/20",
            disabled ? "opacity-60 cursor-not-allowed bg-[#F7F8FA]" : "cursor-pointer"
          )}
        >
          <span className={cn("block truncate", !displayValue ? "text-[#8E98A8]" : "text-[#172033] font-medium")}>
            {displayValue || placeholder}
          </span>
          <ChevronDown className={cn("w-4 h-4 text-[#5F6878] transition-transform duration-150 shrink-0 ml-2", isOpen && "rotate-180")} />
        </button>

        {/* Dropdown Menu */}
        {isOpen && !disabled && (
          <div className="absolute z-50 w-full mt-1.5 bg-white border border-[#DDE2E8] rounded-xl shadow-lg overflow-hidden animate-in fade-in-50 zoom-in-95 duration-150">
            {/* Search Input */}
            <div className="p-2 border-b border-[#EEF1F4] bg-[#F7F8FA]/50">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#8E98A8]" />
                <input
                  type="text"
                  autoFocus
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search..."
                  className="w-full pl-8 pr-7 py-1.5 bg-white border border-[#DDE2E8] rounded-md text-xs text-[#172033] focus:border-[#1557B0] focus:ring-1 focus:ring-[#1557B0] outline-none transition-all"
                />
                {search && (
                  <button 
                    type="button"
                    onClick={() => setSearch("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-[#8E98A8] hover:text-[#172033] rounded-md"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            {/* Options List */}
            <div className="max-h-56 overflow-y-auto py-1 overscroll-contain">
              {filteredOptions.length === 0 ? (
                <div className="px-4 py-3 text-xs text-[#8E98A8] text-center">
                  No matches found
                </div>
              ) : (
                filteredOptions.map((opt) => (
                  <button
                    type="button"
                    key={opt.value}
                    onClick={() => {
                      onChange(opt.value);
                      setIsOpen(false);
                      setSearch("");
                    }}
                    className={cn(
                      "w-full text-left px-3.5 py-2 text-xs transition-colors flex items-center justify-between",
                      opt.value === value 
                        ? "bg-[#1557B0]/10 text-[#1557B0] font-bold" 
                        : "text-[#172033] hover:bg-[#F7F8FA] hover:text-[#1557B0]"
                    )}
                  >
                    <span>{opt.label}</span>
                    {opt.value === value && <span className="w-1.5 h-1.5 rounded-full bg-[#1557B0] shrink-0" />}
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {error && (
        <p className="text-xs text-[#C62828] flex items-center gap-1 font-medium mt-1 text-left">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}

      {!error && helperText && (
        <p className="text-xs text-[#5F6878] mt-1 text-left">
          {helperText}
        </p>
      )}
    </div>
  );
}
