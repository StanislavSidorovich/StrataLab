// "How close is this to SQL Server?": what Lab's T-SQL runs and what it does not, said the same way wherever a learner
// meets it. Spans, not divs: the page puts its intro inside a paragraph.
// The whole block on the exam prep page (#practice=exam), the short one in the guide's SQL Server section.
// The list follows ROADMAP's T-SQL gaps; the item on constraint names in errors came from the SQL Server 2025 comparison
// of v0.91.0 (scripts/mssql-compare.ps1).

const link = { color: 'var(--accent)' }

export const NOT_IN_LAB = [
  "case-insensitive text ('abc' = 'ABC' is true in SQL Server, false in Lab)",
  'the VARCHAR(n) length limit (SQL Server refuses a longer value with Msg 2628, Lab stores it)',
  'updatable or scroll cursors',
  'table variables (use #temp)',
  "dynamic SQL (EXEC('…'), sp_executesql)",
  'MERGE',
  'DDL triggers and triggers on views',
  'ON UPDATE CASCADE',
  'a second NULL in a UNIQUE column',
  'several result grids at once',
  'constraint and database names in error messages',
]

/** The whole block, for the exam prep page. */
export function SqlServerCloseness() {
  return (
    <span className="block mt-3 px-3 py-2 rounded-md space-y-1.5" data-testid="sqlserver-closeness" style={{ background: 'var(--warn-soft)', color: 'var(--warn-text)' }}>
      <span className="block font-semibold">How close is this to SQL Server?</span>
      <span className="block">
        Lab runs SQL Server (T-SQL) syntax on a different engine, DuckDB, inside your browser. What runs here: queries, joins, subqueries, grouping, INSERT/UPDATE/DELETE, constraints with ON DELETE
        CASCADE and SET NULL, variables, IF and WHILE, procedures, functions, TRY/CATCH, triggers (AFTER and INSTEAD OF) and read-only cursors. Error messages follow SQL Server's wording.
      </span>
      <span className="block">Not in Lab yet: {NOT_IN_LAB.join(', ')}.</span>
      <span className="block">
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
      </span>
    </span>
  )
}

/** The short version, for the guide's SQL Server section and the T-SQL tab's first note. */
export const SQL_SERVER_SHORT =
  'Lab runs T-SQL on DuckDB, not on SQL Server: queries, changes, constraints, variables, procedures, functions, TRY/CATCH, triggers and read-only cursors run; text is compared case-sensitively and VARCHAR(n) lengths are not enforced (SQL Server does both); updatable cursors, table variables, dynamic SQL, MERGE, DDL triggers and ON UPDATE CASCADE do not. When it matters, check in SQL Server itself (Express with SSMS, Docker, or Azure SQL for students).'
