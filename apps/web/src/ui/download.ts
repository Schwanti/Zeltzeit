/** Bietet Text als Datei zum Speichern an (z. B. Backup, später CSV-Export). */
export function downloadText(fileName: string, content: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  // Erst nach dem Start des Downloads freigeben.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 0);
}
