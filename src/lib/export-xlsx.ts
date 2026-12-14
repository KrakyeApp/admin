import type { ExportFile } from './api-client';

/**
 * Writes an export from the API as an .xlsx download: a bold header row kept in view, money with
 * two decimals, dates as real Excel dates, and any Total row in bold.
 */
export async function downloadXlsx(file: ExportFile): Promise<void> {
  // Loaded only when someone exports, to keep it out of the page bundle.
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const sheets = file.sheets.map((sheet) => ({
    sheet: sheet.name,
    stickyRowsCount: 1,
    columns: sheet.columns.map((column) => ({ width: column.width })),
    data: [
      sheet.columns.map((column) => ({ value: column.header, fontWeight: 'bold' as const, backgroundColor: '#EFE8FD' })),
      ...sheet.rows.map((row) => {
        const bold = row[0] === 'Total' ? { fontWeight: 'bold' as const } : {};
        return row.map((value, index) => {
          const kind = sheet.columns[index]?.kind ?? 'text';
          if (value === null || value === '') return null;
          if (kind === 'date' && typeof value === 'string') {
            const [y, m, d] = value.split('-').map(Number);
            return { value: new Date(Date.UTC(y, m - 1, d)), type: Date, format: 'dd/mm/yyyy', ...bold };
          }
          if (typeof value === 'number') {
            return { value, type: Number, ...(kind === 'money' ? { format: '#,##0.00' } : {}), ...bold };
          }
          return { value: String(value), type: String, ...bold };
        });
      }),
    ],
  }));
  await writeXlsxFile(sheets, { fontFamily: 'Calibri', fontSize: 11 }).toFile(`${file.fileName}.xlsx`);
}
