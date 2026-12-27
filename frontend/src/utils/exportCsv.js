/**
 * CSV export utilities for Fair-Food allocation logs and batch summaries.
 * Implements RFC-4180 escaping and browser download logic.
 */

/**
 * Safely escapes a value for a CSV cell.
 * @param {any} value - Cell data.
 */
export const escapeCsvCell = (value) => {
  const str = value === null || value === undefined ? '' : String(value);
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

/**
 * Converts an array of objects and column definitions into a CSV string.
 * @param {Array<Object>} rows - Array of data objects.
 * @param {Array<Object>} columns - Column definitions ({ key, label }).
 * @returns {string} - RFC-4180 CSV content.
 */
export const toCsvString = (rows, columns) => {
  if (!rows || !Array.isArray(rows) || !columns || !Array.isArray(columns)) return '';
  const header = columns.map((col) => escapeCsvCell(col.label)).join(',');
  const body = rows.map((row) => columns.map((col) => escapeCsvCell(row[col.key])).join(','));
  return [header, ...body].join('\n');
};

/**
 * Triggers a browser download for a CSV file.
 * @param {string} filename - Desired file name (e.g., "allocation_logs.csv").
 * @param {Array<Object>} rows - Data rows.
 * @param {Array<Object>} columns - Column definitions.
 */
export const downloadCsv = (filename, rows, columns) => {
  const csvContent = toCsvString(rows, columns);
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
