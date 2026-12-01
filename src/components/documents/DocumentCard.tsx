import React from 'react';
import { FileText, Eye, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';

export interface DocumentCardProps {
  id: string;
  title: string;
  documentType: string;
  description?: string;
  badge?: string;
  icon?: React.ComponentType<{ className?: string }>;
  buttonLabel?: string;
  onView: () => void;
}

export function DocumentCard({
  id,
  title,
  documentType,
  description,
  badge = 'Verified',
  icon: Icon = FileText,
  buttonLabel = 'View Document',
  onView,
}: DocumentCardProps) {
  return (
    <Card
      variant="prestige"
      className="group relative flex flex-col justify-between p-6 sm:p-7 bg-white rounded-2xl border border-neutral-200 hover:border-[#1557B0]/40 hover:shadow-xl transition-all duration-300 cursor-pointer"
      onClick={onView}
      role="region"
      aria-label={`Document card: ${title}`}
    >
      {/* Top Header Row with Icon & Badge */}
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          {/* Document Icon Container with subtle corporate styling */}
          <div className="w-13 h-13 rounded-2xl bg-[#0B1F3A]/5 group-hover:bg-[#1557B0]/10 text-[#1557B0] border border-neutral-200/80 group-hover:border-[#1557B0]/20 flex items-center justify-center transition-colors duration-300 shrink-0">
            <Icon className="w-6 h-6 text-[#1557B0]" />
          </div>

          {/* Verification Badge */}
          {badge && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C79A3B] bg-[#C79A3B]/10 px-2.5 py-1 rounded-full border border-[#C79A3B]/25 shrink-0">
              <ShieldCheck className="w-3.5 h-3.5 text-[#C79A3B]" />
              {badge}
            </span>
          )}
        </div>

        {/* Document Meta */}
        <div className="space-y-1.5 pt-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#1557B0]">
            {documentType}
          </span>
          <h3 className="text-lg font-extrabold text-[#0B1F3A] tracking-tight group-hover:text-[#1557B0] transition-colors leading-snug">
            {title}
          </h3>
          {description && (
            <p className="text-xs sm:text-sm text-[#5F6878] leading-relaxed line-clamp-2">
              {description}
            </p>
          )}
        </div>
      </div>

      {/* Action Footer */}
      <div className="pt-6 mt-6 border-t border-neutral-100 flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-600">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Active Record</span>
        </div>

        <Button
          type="button"
          size="sm"
          onClick={(e) => {
            e.stopPropagation();
            onView();
          }}
          className="bg-[#0B1F3A] hover:bg-[#1557B0] text-white text-xs font-semibold px-4 py-2 rounded-xl flex items-center gap-2 shadow-xs group-hover:shadow-md transition-all shrink-0 cursor-pointer"
          aria-label={`${buttonLabel}: ${title}`}
        >
          <Eye className="w-3.5 h-3.5" />
          <span>{buttonLabel}</span>
        </Button>
      </div>
    </Card>
  );
}

export default DocumentCard;
