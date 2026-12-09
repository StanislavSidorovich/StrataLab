// "How close is this to SQL Server?": where to check real SQL Server, and the one-line summary for the guide and the
// T-SQL tab's first note. The full list of what works lives in src/data/tsqlSupport.ts (shown by ./TsqlSupport.tsx).

const link = { color: 'var(--accent)' }

/** Where to run real SQL Server, for the "What works" panel and dialog. */
export function SqlServerLinks() {
  return (
    <>
      To check behaviour in real SQL Server:{' '}
      <a href="https://www.microsoft.com/sql-server/sql-server-downloads" target="_blank" rel="noreferrer" style={link}>
        SQL Server Express
      </a>{' '}
      with{' '}
      <a href="https://learn.microsoft.com/sql/ssms/download-sql-server-management-studio-ssms" target="_blank" rel="noreferrer" style={link}>
        SSMS
      </a>{' '}
      (Windows),{' '}
      <a href="https://learn.microsoft.com/sql/linux/quickstart-install-connect-docker" target="_blank" rel="noreferrer" style={link}>
        SQL Server in Docker
      </a>{' '}
      (Mac, Linux), or{' '}
      <a href="https://azure.microsoft.com/free/students" target="_blank" rel="noreferrer" style={link}>
        Azure SQL with Azure for Students
      </a>
      . For a short snippet,{' '}
      <a href="https://dbfiddle.uk" target="_blank" rel="noreferrer" style={link}>
        dbfiddle.uk
      </a>
      , but saved fiddles there are public: never paste course or group-project material.
    </>
  )
}

/** The short version, for the guide's SQL Server section and the T-SQL tab's first note. */
export const SQL_SERVER_SHORT =
  'Lab runs T-SQL on DuckDB, not on SQL Server: queries, changes, constraints, variables, procedures, functions, TRY/CATCH, triggers and read-only cursors run; text is compared case-sensitively and VARCHAR(n) lengths are not enforced (SQL Server does both); table variables, dynamic SQL, CROSS APPLY, recursive CTEs, ON UPDATE CASCADE and updatable cursors do not. When it matters, check in SQL Server itself (Express with SSMS, Docker, or Azure SQL for students).'
