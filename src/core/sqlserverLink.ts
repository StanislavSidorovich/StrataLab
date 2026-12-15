// The address of the "Checked against SQL Server 2025" page: `#sqlserver=check`. A full page drawn over the workbench, like the
// mock exam (`#mock=`) and the course pages (`#course=`); it follows the address alone.
export const SQLSERVER_HASH = '#sqlserver=check'

export function sqlserverFromHash(hash: string): boolean {
  return new URLSearchParams(hash.replace(/^#/, '')).get('sqlserver')?.toLowerCase() === 'check'
}
