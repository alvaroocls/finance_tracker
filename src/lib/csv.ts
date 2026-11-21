export function downloadCSV(filename: string, rows: (string | number | null | undefined)[][]) {
  const content = rows
    .map((row) =>
      row
        .map((cell) => {
          const value = cell == null ? '' : String(cell)
          return `"${value.replace(/"/g, '""')}"`
        })
        .join(','),
    )
    .join('\r\n')

  const blob = new Blob([`\uFEFF${content}`], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}
