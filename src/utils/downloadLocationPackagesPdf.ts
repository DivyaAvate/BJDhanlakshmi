// npm i jspdf jspdf-autotable
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { formatISTDateTime } from "./timezone";

const NAVY: [number, number, number] = [11, 31, 58];
const BLUE: [number, number, number] = [21, 85, 176];
const AMBER: [number, number, number] = [253, 186, 40];
const SKY: [number, number, number] = [96, 165, 250];
const GREY: [number, number, number] = [170, 178, 189];
const SOFT_BG: [number, number, number] = [248, 250, 252];

const fmt = (n: number | string) => Number(n || 0).toLocaleString("en-IN");

export interface LocationPackageItem {
  key?: string;
  id?: number | string;
  name: string;
  cpn?: number;
  coupon_count?: number;
}

export interface LocationPackageRow {
  location?: string;
  location_name?: string;
  counts?: Record<string, number>;
  package_counts?: Record<string, number>;
  totalShops?: number;
  all_packages?: number;
  totalCoupons?: number;
  all_coupons?: number;
}

export interface DownloadLocationPackagesPdfOptions {
  packages: LocationPackageItem[];
  rows: LocationPackageRow[];
  title?: string;
  subtitle?: string;
  fileName?: string;
}

/**
 * packages: [{ key: "starter", name: "Starter Package", cpn: 25 }, ...]
 * rows:     [{ location: "Barshi 1", counts: { starter: 1, silver: 2 }, totalShops: 6, totalCoupons: 1475 }, ...]
 *           (pass the FILTERED rows so the PDF matches what the user sees)
 */
export function downloadLocationPackagesPdf({
  packages = [],
  rows = [],
  title = "Location-Wise Package Purchases",
  subtitle = "Authoritative count of retailers/shops that purchased each event package by territory location.",
  fileName = "location-wise-package-purchases.pdf",
}: DownloadLocationPackagesPdfOptions) {
  // Landscape A4 = 297 x 210 mm
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 8;
  const usable = pageW - margin * 2; // 281 mm

  // Normalize package items
  const normalizedPackages = packages.map((p) => {
    const key = String(p.key || p.id || "");
    const name = p.name;
    const cpn = Number(p.cpn ?? p.coupon_count ?? 0);
    return { key, id: p.id, name, cpn };
  });

  // ---- Title block ----
  doc.setFont("helvetica", "bold").setFontSize(14).setTextColor(...NAVY);
  doc.text(title, margin, 12);
  doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(100, 110, 125);
  doc.text(subtitle, margin, 17);
  doc.text(
    `${normalizedPackages.length} Packages  |  ${rows.length} Locations  |  Generated ${formatISTDateTime(new Date())}`,
    pageW - margin,
    12,
    { align: "right" }
  );

  // ---- Columns ----
  const head = [
    [
      "Location Name",
      ...normalizedPackages.map((p) => `${p.name}\n${p.cpn > 0 ? `${p.cpn} cpn/pkg` : "Unlimited"}`),
      "All Packages\nTotal Shops",
      "All Coupons\nTotal Allocation",
    ],
  ];

  const body = rows.map((r) => {
    const locName = r.location || r.location_name || "";
    const counts = r.counts || r.package_counts || {};
    const pkgCounts = normalizedPackages.map((p) =>
      Number(counts[p.key] ?? counts[String(p.id)] ?? 0)
    );
    const calculatedShops = pkgCounts.reduce((s, c) => s + c, 0);
    const calculatedCoupons = normalizedPackages.reduce((s, p, i) => s + pkgCounts[i] * p.cpn, 0);
    const totalShops = r.totalShops ?? r.all_packages ?? calculatedShops;
    const totalCoupons = r.totalCoupons ?? r.all_coupons ?? calculatedCoupons;

    return [
      locName,
      ...pkgCounts,
      totalShops,
      totalCoupons,
    ];
  });

  // Grand total row
  const sums = normalizedPackages.map((_, i) =>
    body.reduce((s, r) => s + Number(r[i + 1] || 0), 0)
  );
  const grandShops = body.reduce(
    (s, r) => s + Number(r[normalizedPackages.length + 1] || 0),
    0
  );
  const grandCoupons = body.reduce(
    (s, r) => s + Number(r[normalizedPackages.length + 2] || 0),
    0
  );
  const foot = [["Grand Total", ...sums, grandShops, fmt(grandCoupons)]];

  // ---- Widths: location + N package cols + 2 total cols = full usable width ----
  const locW = 36;
  const totalW = 30;
  const pkgCount = Math.max(1, normalizedPackages.length);
  const pkgW = (usable - locW - totalW * 2) / pkgCount;

  const columnStyles: Record<number, any> = {
    0: { cellWidth: locW, halign: "left", fontStyle: "bold" },
  };
  normalizedPackages.forEach((_, i) => {
    columnStyles[i + 1] = { cellWidth: pkgW, halign: "center" };
  });
  columnStyles[normalizedPackages.length + 1] = {
    cellWidth: totalW,
    halign: "center",
    fontStyle: "bold",
  };
  columnStyles[normalizedPackages.length + 2] = {
    cellWidth: totalW,
    halign: "right",
    fontStyle: "bold",
  };

  const totalShopsCol = normalizedPackages.length + 1;
  const totalCouponsCol = normalizedPackages.length + 2;

  autoTable(doc, {
    head,
    body,
    foot,
    startY: 21,
    margin: { left: margin, right: margin, bottom: 12 },
    tableWidth: usable,
    theme: "plain",
    showHead: "everyPage", // header repeats on every page
    showFoot: "lastPage",
    styles: {
      font: "helvetica",
      fontSize: 7.5,
      cellPadding: { top: 1.3, bottom: 1.3, left: 2, right: 2 },
      valign: "middle",
      textColor: NAVY,
      lineColor: [226, 232, 240],
      lineWidth: { bottom: 0.15 },
    },
    headStyles: {
      fillColor: NAVY,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 7.5,
      halign: "center",
      valign: "middle",
      cellPadding: 2,
    },
    footStyles: {
      fillColor: [232, 238, 247],
      textColor: NAVY,
      fontStyle: "bold",
      halign: "center",
    },
    alternateRowStyles: { fillColor: [252, 253, 254] },
    columnStyles,
    didParseCell: (d) => {
      const c = d.column.index;
      if (d.section === "head") {
        if (c === 0) d.cell.styles.halign = "left";
        if (c === totalCouponsCol) d.cell.styles.halign = "right";
        if (c === totalShopsCol) d.cell.styles.textColor = AMBER;
        if (c === totalCouponsCol) d.cell.styles.textColor = SKY;
      }
      if (d.section === "foot") {
        if (c === 0) d.cell.styles.halign = "left";
        if (c === totalCouponsCol) d.cell.styles.halign = "right";
      }
      if (d.section === "body") {
        // package counts: 0 -> light grey dash, >0 -> blue bold
        if (c >= 1 && c <= normalizedPackages.length) {
          if (Number(d.cell.raw) === 0) {
            d.cell.text = ["-"];
            d.cell.styles.textColor = GREY;
          } else {
            d.cell.styles.textColor = BLUE;
            d.cell.styles.fontStyle = "bold";
          }
        }
        if (c === totalShopsCol) d.cell.styles.textColor = [146, 64, 14];
        if (c === totalCouponsCol) {
          d.cell.text = [fmt(d.cell.raw as any)];
          d.cell.styles.textColor = BLUE;
        }
        if (c >= totalShopsCol) d.cell.styles.fillColor = SOFT_BG;
      }
    },
    // page footer
    didDrawPage: () => {
      const n = (doc as any).internal.getCurrentPageInfo().pageNumber;
      doc.setFontSize(7).setFont("helvetica", "normal").setTextColor(...GREY);
      doc.text(`Page ${n}`, pageW - margin, pageH - 5, { align: "right" });
      doc.text(title, margin, pageH - 5);
    },
  });

  doc.save(fileName);
}

export default downloadLocationPackagesPdf;
