// "Checked against SQL Server 2025": a public page that says what was compared, how, with what result, and lets a reader repeat
// the hand check. Numbers and the list of differences are in src/data/sqlserverCheck.ts. A full page like the mock exam: the
// shell (SqlServerHost.tsx) loads it only when the address asks for it.
import { Download, X } from 'lucide-react'
import { CATEGORIES, CHECK_COLLATION, CHECK_DATE, CHECK_LAB_VERSION, CHECK_SERVER, DIFFERENCES, FILES, HAND_CHECKS, TOTALS } from '../data/sqlserverCheck'
import { closeSqlServerCheck } from './sqlserverOpen'
import './sqlserverCheck.css'

const REPO = 'https://github.com/StanislavSidorovich/StrataLab'

function Scroll({ children, label }: { children: React.ReactNode; label: string }) {
  // a table that is wider than the screen scrolls inside this box, not the page; tabIndex lets the keyboard scroll it
  return (
    <div className="mk-tablewrap ssc-scroll" role="region" aria-label={label} tabIndex={0}>
      {children}
    </div>
  )
}

export default function SqlServerCheck() {
  const course = DIFFERENCES.filter((d) => d.course).length
  return (
    <div className="mk-root ssc-root" data-testid="sqlserver-page">
      <header className="mk-top">
        <a className="mk-brand" href={location.pathname + location.search} onClick={(e) => { e.preventDefault(); closeSqlServerCheck() }}>Quaera Lab</a>
        <span className="mk-muted">Checked against SQL Server 2025</span>
        <button type="button" className="mk-btn mk-close" onClick={closeSqlServerCheck} aria-label="Close this page" title="Close"><X size={16} /></button>
      </header>
      <div className="mk-wrap ssc-wrap">
        <h1 className="mk-h1">Checked against SQL Server 2025</h1>
        <p>
          Quaera Lab is <b>not</b> SQL Server. It runs your T-SQL in the browser, on DuckDB, through a T-SQL interpreter of its own. So we asked a plain question: when the exam practice
          pages show an answer, an option or an example, does a real SQL Server give the same result? On {CHECK_DATE} we ran every one of them on both, and kept the full record.
        </p>

        <h2 className="mk-h2">The result</h2>
        <div className="ssc-stats" data-testid="ssc-stats">
          <div className="mk-card ssc-stat"><b>{TOTALS.total}</b><span>scripts, each run on both engines</span></div>
          <div className="mk-card ssc-stat"><b>{TOTALS.identical}</b><span>gave an identical result</span></div>
          <div className="mk-card ssc-stat"><b>{TOTALS.formatting}</b><span>the same result, shown a little differently</span></div>
          <div className="mk-card ssc-stat"><b>{TOTALS.undefinedOrder}</b><span>where SQL Server itself does not define the row order</span></div>
          <div className="mk-card ssc-stat"><b>{TOTALS.differ}</b><span>real differences, all in extra probe cases</span></div>
        </div>
        <p>
          Every answer, option, worked example and mock-exam query that this site ships behaves the same in SQL Server. The {TOTALS.differ} real differences are all in a further set of
          probe cases that we wrote ourselves, to find where Lab and SQL Server part ways. The practice pages avoid those places.
        </p>
        <Scroll label="Results by kind of script">
          <table className="mk-table ssc-table" data-testid="ssc-categories">
            <caption>What was run, and what came out</caption>
            <thead>
              <tr><th>What was run</th><th>Scripts</th><th>Identical</th><th>Formatting only</th><th>Order undefined in SQL Server</th><th>Real difference</th></tr>
            </thead>
            <tbody>
              {CATEGORIES.map((c) => (
                <tr key={c.what}><td>{c.what}</td><td>{c.scripts}</td><td>{c.identical}</td><td>{c.formatting}</td><td>{c.undefinedOrder}</td><td>{c.differ ? <b>{c.differ}</b> : 0}</td></tr>
              ))}
              <tr className="ssc-total"><td>Total</td><td>{TOTALS.total}</td><td>{TOTALS.identical}</td><td>{TOTALS.formatting}</td><td>{TOTALS.undefinedOrder}</td><td>{TOTALS.differ}</td></tr>
            </tbody>
          </table>
        </Scroll>
        <p className="mk-muted">
          "Formatting only" means the values are the same and only their display differs, for example a decimal shown without its decimal point by our test harness, or one extra explanatory line that Lab adds.
          In the 3 scripts where the order is undefined, a trigger written on purpose for one row takes one row of a three-row INSERT; SQL Server does not say which, and the tasks already call that code wrong.
        </p>

        <h2 className="mk-h2">The {TOTALS.differ} differences, in plain words</h2>
        <p>
          These are the places where, in our probes, Lab behaves differently from SQL Server. {course} of them are marked <i>may appear in a course</i>: a student could meet them and see a different result or a missing error. We list
          them all, we fix the ones we can, and the practice pages stay clear of them. The list is as of {CHECK_DATE}; a later version of Lab may already have fixed some.
        </p>
        <Scroll label="The 26 differences">
          <table className="mk-table ssc-table ssc-diff" data-testid="ssc-differences">
            <thead>
              <tr><th>#</th><th>What was tried</th><th>SQL Server 2025</th><th>Lab</th><th>In a course?</th></tr>
            </thead>
            <tbody>
              {DIFFERENCES.map((d, i) => (
                <tr key={d.id}><td>{i + 1}</td><td>{d.what}</td><td>{d.sqlserver}</td><td>{d.lab}</td><td>{d.course ? 'may appear' : 'rarely'}</td></tr>
              ))}
            </tbody>
          </table>
        </Scroll>

        <h2 className="mk-h2">How it was checked</h2>
        <ul className="ssc-list">
          <li><b>Reference engine:</b> {CHECK_SERVER}, collation <code>{CHECK_COLLATION}</code> (case-insensitive), on one PC. Lab was version {CHECK_LAB_VERSION}.x. Date of the check: {CHECK_DATE}.</li>
          <li><b>Same start for every case:</b> each script ran on its own fresh copy of the library database (shelves, authors, books, members, loans, reviews, log), loaded from the file you can download below. No script saw another's leftovers.</li>
          <li>
            <b>What was compared, per script:</b> the rows of the last result (their order only when the script sorts, or the task says so), the PRINT lines in order, the error numbers raised, and the contents of
            all seven tables after the run. An open transaction was rolled back before the tables were read, on both sides.
          </li>
          <li><b>Not compared:</b> the wording of error messages (Lab writes its own text and keeps the number), execution plans, timings and the column types of a result.</li>
        </ul>

        <h2 className="mk-h2">Where this check stops</h2>
        <ul className="ssc-list">
          <li>Only the library database of the exam practice page, and only T-SQL that Lab's T-SQL tab accepts. The other sample datasets were not run on SQL Server.</li>
          <li>One server, one version, the default collation. Other collations, language and date settings, several sessions at once, locking, permissions and speed were not probed. Older SQL Server versions differ in places.</li>
          <li>The 410 scripts are what the site ships plus 119 probes that we chose. They are not "all of T-SQL", and passing them does not make Lab a replacement for SQL Server.</li>
        </ul>

        <h2 className="mk-h2" id="ssc-yourself">Check it yourself</h2>
        <p>You need SQL Server Management Studio (SSMS) and a SQL Server, for example the free Developer or Express edition. Nothing here touches anything outside a database called <code>exam</code>.</p>
        <div className="mk-row ssc-downloads">
          <a className="mk-btn primary" href={FILES.library.href} download={FILES.library.name} data-testid="ssc-dl-library"><Download size={15} /> {FILES.library.name}</a>
          <a className="mk-btn primary" href={FILES.handCheck.href} download={FILES.handCheck.name} data-testid="ssc-dl-hand"><Download size={15} /> {FILES.handCheck.name}</a>
        </div>
        <p className="mk-muted">
          The first file builds the library database. The second file contains the first and adds three trigger checks, so one file is enough for the steps below. The code is also in the{' '}
          <a href={`${REPO}/tree/main/docs/sqlserver`} target="_blank" rel="noreferrer">repository</a>, with the whole record of the 410-script check.
        </p>
        <ol className="ssc-list">
          <li>In SSMS choose <b>File → Open → File</b> and pick <code>{FILES.handCheck.name}</code>. Press <b>Ctrl+A</b>, then <b>F5</b>. It rebuilds the library in the database <code>exam</code> and runs the three checks. You can run it again as often as you like: every run starts from clean data.</li>
          <li>Look at the <b>Results</b> and <b>Messages</b> tabs. What you should see is listed under each check below.</li>
          <li>
            In Lab, open the <a href="#practice=exam">exam practice page</a>, section 7.4 (Trigger rules: ROLLBACK and constraints), and open the task <b>Off, on, gone</b>.
            Paste check 1 (from the line <code>-- ===== Check 1</code> up to the next one) into the editor and press <b>Run</b>, not Submit. Lab shows only the last result table, so do the checks <b>one at a time</b>. Before the next check press <b>Restore tables</b>.
          </li>
          <li>Compare with SSMS. When you copy a check, leave out the lines about <code>USE exam</code> and <code>SET NOEXEC</code>: they are for SSMS only.</li>
        </ol>

        <h2 className="mk-h2">The same three checks, side by side</h2>
        <p>
          On 15 December 2026 the three checks were run by hand in SSMS (SQL Server 2025 Developer, version 17.0 RTM, database <code>lab_library</code>) and in Lab, and they matched. The pictures show the results only; the server's and the PC's names are covered.
        </p>
        <div className="ssc-evidence" data-testid="ssc-evidence">
          {HAND_CHECKS.map((c) => (
            <section key={c.n} className="mk-card ssc-check" aria-label={`Check ${c.n}`}>
              <h3 className="ssc-h3">Check {c.n}: {c.title}</h3>
              <p className="mk-muted ssc-expect"><b>Expected:</b> {c.expect}</p>
              <div className="ssc-pair">
                <figure className="ssc-fig">
                  <figcaption>SQL Server 2025, in SSMS</figcaption>
                  {c.ssms.map((s) => <img key={s.img} src={s.img} alt={s.alt} loading="lazy" decoding="async" />)}
                </figure>
                <figure className="ssc-fig">
                  <figcaption>Quaera Lab</figcaption>
                  {c.lab.map((s) => <img key={s.img} src={s.img} alt={s.alt} loading="lazy" decoding="async" />)}
                </figure>
              </div>
            </section>
          ))}
        </div>
        <p className="mk-muted">
          Questions or a difference you found: <a href={`${REPO}/issues`} target="_blank" rel="noreferrer">GitHub issues</a>.
        </p>
      </div>
    </div>
  )
}
