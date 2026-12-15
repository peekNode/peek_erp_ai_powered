/**
 * 📊 ERP Data Export Utility
 * Standardized helpers for exporting ERP data to portable formats.
 */

/**
 * 📑 Export to CSV
 * Handled entirely client-side for immediate performance.
 */
export function exportToCSV(filename: string, data: any[], headers: string[]) {
  if (!data.length) return;

  const csvContent = [
    headers.join(','),
    ...data.map(row => 
      headers.map(header => {
        const val = row[header] || '';
        const escaped = ('' + val).replace(/"/g, '""');
        return `"${escaped}"`;
      }).join(',')
    )
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `${filename}_${new Date().toISOString().split('T')[0]}.csv`);
  link.style.visibility = 'hidden';
  
  document.body.appendChild(link);
  link.click();
  document.body.appendChild(link);
}
