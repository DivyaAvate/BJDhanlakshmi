import { formatISTDateTime, getTodayIST } from './timezone';

export interface ExcelColumnDef {
  header: string;
  key?: string;
  width?: number;
  align?: 'left' | 'center' | 'right';
  numFmt?: string;
  type?: 'string' | 'number' | 'currency' | 'date';
}

export interface ExcelExportOptions {
  filename: string;
  sheetName: string;
  title: string;
  subtitle?: string;
  columns: (string | ExcelColumnDef)[];
  rows?: (string | number | boolean | null | undefined)[][];
  data?: Record<string, any>[];
  totalRow?: (string | number | boolean | null | undefined)[];
  summaryRows?: Array<{
    labelColumn?: string;
    label?: string;
    values?: Record<string, number | string>;
  }>;
}

/**
 * Common, robust utility to export datasets to beautifully styled Microsoft Excel (.xlsx) files.
 * Uses dynamic import of 'exceljs' to keep initial application bundle small.
 */
export async function exportToExcel(options: ExcelExportOptions): Promise<void> {
  const { filename, sheetName, title, subtitle, columns, rows, data, totalRow, summaryRows } = options;

  // Normalize column definitions
  const normalizedCols: ExcelColumnDef[] = columns.map((col) => {
    if (typeof col === 'string') {
      return { header: col, width: Math.max(14, col.length + 4) };
    }
    return {
      header: col.header,
      key: col.key,
      width: col.width || Math.max(14, col.header.length + 4),
      align: col.align || (col.type === 'currency' || col.type === 'number' ? 'right' : col.align || 'left'),
      numFmt: col.numFmt || (col.type === 'currency' ? '₹#,##0.00' : undefined),
      type: col.type
    };
  });

  const totalCols = normalizedCols.length;
  if (totalCols === 0) {
    throw new Error('Cannot export sheet without columns.');
  }

  // Determine effective rows from either 2D array rows or data object array
  let effectiveRows: (string | number | boolean | null | undefined)[][] = rows || [];
  if ((!effectiveRows || effectiveRows.length === 0) && data && data.length > 0) {
    effectiveRows = data.map((item) => {
      return normalizedCols.map((col) => {
        const key = col.key;
        if (key && item[key] !== undefined) {
          return item[key];
        }
        return '';
      });
    });
  }

  if (!effectiveRows || effectiveRows.length === 0) {
    throw new Error('No data available to export with current filters.');
  }

  // Determine effective total row from either totalRow or summaryRows
  let effectiveTotalRow = totalRow;
  if (!effectiveTotalRow && summaryRows && summaryRows.length > 0) {
    const summary = summaryRows[0];
    effectiveTotalRow = normalizedCols.map((col) => {
      if (summary.labelColumn && col.key === summary.labelColumn) {
        return summary.label || 'Total:';
      }
      if (summary.values && col.key && summary.values[col.key] !== undefined) {
        return summary.values[col.key];
      }
      return '';
    });
  }

  // Dynamically import ExcelJS
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'B.J. Dhanlakshmi Mahaevents';
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet(sheetName.substring(0, 31), {
    views: [{ showGridLines: true }]
  });

  // Compute end column letter (e.g. A, B, ... Z, AA, AB)
  const getColLetter = (colIdx: number): string => {
    let temp = '';
    let num = colIdx;
    while (num > 0) {
      const rem = (num - 1) % 26;
      temp = String.fromCharCode(65 + rem) + temp;
      num = Math.floor((num - rem) / 26);
    }
    return temp || 'A';
  };

  const lastColLetter = getColLetter(totalCols);

  // Row 1: Title Banner
  worksheet.mergeCells(`A1:${lastColLetter}1`);
  const titleCell = worksheet.getCell('A1');
  titleCell.value = title.toUpperCase();
  titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0B1F3A' } // Deep Navy Brand Color
  };
  titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
  worksheet.getRow(1).height = 32;

  // Row 2: Subtitle / Scope & Filter Metadata
  const defaultSubtitle = `Generated: ${formatISTDateTime(new Date())} | Total Records: ${effectiveRows.length}`;
  const effectiveSubtitle = subtitle ? `${subtitle} | ${defaultSubtitle}` : defaultSubtitle;

  worksheet.mergeCells(`A2:${lastColLetter}2`);
  const subtitleCell = worksheet.getCell('A2');
  subtitleCell.value = effectiveSubtitle;
  subtitleCell.font = { name: 'Calibri', size: 9, italic: true, color: { argb: 'FF64748B' } };
  subtitleCell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFF8FAFC' }
  };
  subtitleCell.alignment = { vertical: 'middle', horizontal: 'center' };
  worksheet.getRow(2).height = 20;

  // Row 3: Blank spacing row
  worksheet.getRow(3).height = 8;

  // Row 4: Column Headers
  const headerRow = worksheet.getRow(4);
  headerRow.values = normalizedCols.map((c) => c.header);
  headerRow.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF1557B0' } // Brand Royal Blue
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
  headerRow.height = 24;

  // Border style
  const thinBorder: any = {
    top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
  };

  // Add Data Rows
  let currentRowNum = 5;
  const cellFont = { name: 'Calibri', size: 10 };
  const altFill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFFBFBFE' }
  };
  const isLargeDataset = effectiveRows.length > 3000;

  effectiveRows.forEach((rowValues) => {
    const dataRow = worksheet.getRow(currentRowNum);
    dataRow.values = rowValues;
    dataRow.height = 20;

    // Apply alignment & cell styling
    normalizedCols.forEach((colDef, idx) => {
      const cell = dataRow.getCell(idx + 1);
      cell.border = thinBorder;
      cell.font = cellFont;

      // Alternating row background for small/medium datasets
      if (!isLargeDataset && currentRowNum % 2 === 0) {
        cell.fill = altFill as any;
      }

      if (colDef.type === 'string') {
        cell.numFmt = '@';
        if (cell.value !== null && cell.value !== undefined) {
          cell.value = String(cell.value);
        }
      }

      if (colDef.align) {
        cell.alignment = { vertical: 'middle', horizontal: colDef.align };
      } else if (typeof cell.value === 'number') {
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
      }

      if (colDef.numFmt) {
        cell.numFmt = colDef.numFmt;
      }
    });

    currentRowNum++;
  });

  // Optional: Summary Total Row
  if (effectiveTotalRow && effectiveTotalRow.length > 0) {
    const tRow = worksheet.getRow(currentRowNum);
    tRow.values = effectiveTotalRow;
    tRow.height = 24;
    tRow.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F172A' } };
    tRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFF1F5F9' } // Subtle Gray
    };

    normalizedCols.forEach((colDef, idx) => {
      const cell = tRow.getCell(idx + 1);
      cell.border = {
        top: { style: 'medium', color: { argb: 'FF94A3B8' } },
        bottom: { style: 'double', color: { argb: 'FF475569' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
      };

      if (colDef.align) {
        cell.alignment = { vertical: 'middle', horizontal: colDef.align };
      } else if (typeof cell.value === 'number') {
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
      }

      if (colDef.numFmt) {
        cell.numFmt = colDef.numFmt;
      }
    });
  }

  // Set Column Widths (with minimum auto width)
  normalizedCols.forEach((colDef, idx) => {
    worksheet.getColumn(idx + 1).width = colDef.width;
  });

  // Write buffer and trigger browser download
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });

  // Normalize filename extension
  const safeFilename = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;

  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = safeFilename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => {
    try {
      window.URL.revokeObjectURL(url);
    } catch (_) {}
  }, 60000);
}

/**
 * Standardized Export Button UI Component for Admin Tables
 */
export function buildExportFilename(prefix: string, scopeName?: string | null): string {
  const dateStr = getTodayIST().replace(/-/g, '');
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '_');
  if (scopeName && scopeName !== 'ALL' && scopeName !== 'All') {
    const cleanScope = scopeName.replace(/[^a-zA-Z0-9_-]/g, '_');
    return `${cleanPrefix}_${cleanScope}_${dateStr}.xlsx`;
  }
  return `${cleanPrefix}_${dateStr}.xlsx`;
}
