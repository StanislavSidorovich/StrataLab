<#
  SQL Server side of the full check (see scripts/mssql-full-check.mjs, which drives it and compares).
  Reads a JSON array of cases ({ id, code }), and for each one: drops and makes a scratch database, loads the exam
  library (the part of docs/sqlserver/library-sqlserver.sql after "-- BEGIN LIBRARY"), runs the case's code the way SSMS
  does (batches split on GO lines outside strings and comments, errors up to level 16 go to Messages and the run goes
  on), rolls back a transaction left open, and then reads every library table. Writes one JSON object per case to -Out.
  Local only, never in CI. Works only in databases named lab_check_*.
#>
param(
  [Parameter(Mandatory = $true)][string]$CasesFile,
  [Parameter(Mandatory = $true)][string]$Out,
  [string]$Library = 'docs/sqlserver/library-sqlserver.sql',
  [string]$Server = 'localhost',
  [string]$Database = 'lab_check_run',
  [int]$TimeoutSec = 30,
  [string]$Only = ''
)
$ErrorActionPreference = 'Stop'
if ($Database -notlike 'lab_check*') { throw 'The scratch database must be named lab_check*.' }
$base = "Server=$Server;Integrated Security=True;TrustServerCertificate=True"
$tables = [ordered]@{
  shelves = 'shelf_id, label, floor_no'
  authors = 'author_id, full_name, country'
  books   = 'book_id, title, author_id, shelf_id, genre, published_year, pages, price'
  members = 'member_id, full_name, email, city, joined_on, referred_by'
  loans   = 'loan_id, book_id, member_id, loaned_at, due_on, returned_at, fine'
  reviews = 'member_id, book_id, stars, reviewed_on'
  log     = 'event, book_id, member_id, note'   # log_id is not compared, as in Lab
}

function Split-Batches([string]$text) {
  # A GO line counts only outside '...' strings and /* */ comments (tracked across lines).
  $batches = New-Object System.Collections.ArrayList
  $cur = New-Object System.Text.StringBuilder
  $inStr = $false; $inCom = $false
  foreach ($line in ($text -split "`r?`n")) {
    if (-not $inStr -and -not $inCom -and $line -match '^\s*GO(?:\s+(\d+))?\s*;?\s*(--.*)?$') {
      $times = if ($Matches[1]) { [int]$Matches[1] } else { 1 }
      for ($i = 0; $i -lt $times; $i++) { [void]$batches.Add($cur.ToString()) }
      $cur = New-Object System.Text.StringBuilder
      continue
    }
    [void]$cur.AppendLine($line)
    $i = 0
    while ($i -lt $line.Length) {
      $ch = $line[$i]
      if ($inCom) { if ($ch -eq '*' -and $i + 1 -lt $line.Length -and $line[$i + 1] -eq '/') { $inCom = $false; $i++ } }
      elseif ($inStr) { if ($ch -eq "'") { $inStr = $false } }
      elseif ($ch -eq "'") { $inStr = $true }
      elseif ($ch -eq '-' -and $i + 1 -lt $line.Length -and $line[$i + 1] -eq '-') { break }
      elseif ($ch -eq '/' -and $i + 1 -lt $line.Length -and $line[$i + 1] -eq '*') { $inCom = $true; $i++ }
      $i++
    }
  }
  if ($cur.ToString().Trim()) { [void]$batches.Add($cur.ToString()) }
  return , $batches
}

function Cell($v) {
  if ($v -is [System.DBNull]) { return $null }
  if ($v -is [datetime]) { return $v.ToString('yyyy-MM-dd HH:mm:ss.fff') }
  if ($v -is [decimal]) { return [string]$v }
  if ($v -is [byte[]]) { return '0x' + (($v | ForEach-Object { $_.ToString('X2') }) -join '') }
  return $v
}

function Invoke-Batches($conn, $batches, $state) {
  foreach ($batch in $batches) {
    if (-not $batch.Trim()) { continue }
    $c = $conn.CreateCommand()
    $c.CommandText = $batch
    $c.CommandTimeout = $TimeoutSec
    try {
      $reader = $c.ExecuteReader()
      do {
        if ($reader.FieldCount -gt 0) {
          $cols = @(for ($i = 0; $i -lt $reader.FieldCount; $i++) { $reader.GetName($i) })
          $rows = New-Object System.Collections.ArrayList
          while ($reader.Read()) {
            $row = @(for ($i = 0; $i -lt $reader.FieldCount; $i++) { Cell $reader.GetValue($i) })
            [void]$rows.Add($row)
          }
          [void]$state.results.Add([ordered]@{ columns = $cols; rows = $rows.ToArray() })
        }
      } while ($reader.NextResult())
      $reader.Close()
    } catch [System.Data.SqlClient.SqlException] {
      foreach ($err in $_.Exception.Errors) {
        [void]$state.errors.Add([ordered]@{ number = $err.Number; level = $err.Class; text = $err.Message; line = $err.LineNumber; procedure = $err.Procedure })
      }
    } catch {
      [void]$state.errors.Add([ordered]@{ number = -1; level = 0; text = "harness: $($_.Exception.Message)"; line = 0; procedure = $null })
    }
  }
}

$libText = [System.IO.File]::ReadAllText((Resolve-Path $Library))
$libText = $libText.Substring($libText.IndexOf('-- BEGIN LIBRARY'))
$libBatches = Split-Batches $libText
$cases = Get-Content -Raw -Encoding UTF8 $CasesFile | ConvertFrom-Json
if ($Only) { $cases = @($cases | Where-Object { $_.id -like $Only }) }

$admin = New-Object System.Data.SqlClient.SqlConnection "$base;Database=master"
$admin.Open()
$results = New-Object System.Collections.ArrayList
$n = 0
foreach ($case in $cases) {
  $n++
  $t0 = Get-Date
  $q = $Database.Replace(']', ']]')
  $a = $admin.CreateCommand()
  $a.CommandText = "IF DB_ID(N'$Database') IS NOT NULL BEGIN ALTER DATABASE [$q] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [$q]; END; CREATE DATABASE [$q]"
  [void]$a.ExecuteNonQuery()
  $state = @{ results = New-Object System.Collections.ArrayList; errors = New-Object System.Collections.ArrayList; messages = New-Object System.Collections.ArrayList }
  $conn = New-Object System.Data.SqlClient.SqlConnection "$base;Database=$Database;Pooling=False"
  $conn.FireInfoMessageEventOnUserErrors = $true
  $conn.Open()
  # library, with its own (ignored) error list
  $libState = @{ results = New-Object System.Collections.ArrayList; errors = New-Object System.Collections.ArrayList }
  Invoke-Batches $conn $libBatches $libState
  if ($libState.errors.Count -gt 0) { throw "Library failed: $($libState.errors[0].text)" }
  # the case; PRINT and errors come through InfoMessage, in order
  $msgs = $state.messages
  $conn.add_InfoMessage({
      param($s, $e)
      foreach ($err in $e.Errors) {
        [void]$msgs.Add([ordered]@{ kind = $(if ($err.Class -gt 10) { 'error' } else { 'info' }); number = $err.Number; level = $err.Class; text = $err.Message; line = $err.LineNumber; procedure = $err.Procedure })
      }
    }.GetNewClosure())
  # Lab keeps the library in schema exam; on SQL Server it is in dbo, so the cases' exam. prefix becomes dbo.
  Invoke-Batches $conn (Split-Batches ($case.code -replace '\bexam\.', 'dbo.')) $state
  $open = $false
  $x = $conn.CreateCommand(); $x.CommandText = 'SELECT @@TRANCOUNT'
  if ([int]$x.ExecuteScalar() -gt 0) { $open = $true; $x.CommandText = 'ROLLBACK'; [void]$x.ExecuteNonQuery() }
  $states = [ordered]@{}
  foreach ($t in $tables.Keys) {
    $x.CommandText = "SELECT $($tables[$t]) FROM dbo.$t"
    try {
      $r = $x.ExecuteReader(); $rows = New-Object System.Collections.ArrayList
      while ($r.Read()) { [void]$rows.Add(@(for ($i = 0; $i -lt $r.FieldCount; $i++) { Cell $r.GetValue($i) })) }
      $r.Close(); $states[$t] = $rows.ToArray()
    } catch { $states[$t] = $null }
  }
  $conn.Close()
  [void]$results.Add([ordered]@{
      id = $case.id; results = $state.results.ToArray(); messages = $state.messages.ToArray()
      batchErrors = $state.errors.ToArray(); openTransaction = $open; states = $states
    })
  Write-Host ("[{0}/{1}] {2} {3:N1}s" -f $n, $cases.Count, $case.id, ((Get-Date) - $t0).TotalSeconds)
}
$x = $admin.CreateCommand()
$x.CommandText = "IF DB_ID(N'$Database') IS NOT NULL BEGIN ALTER DATABASE [$($Database.Replace(']', ']]'))] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [$($Database.Replace(']', ']]'))]; END"
[void]$x.ExecuteNonQuery()
$admin.Close()
[System.IO.File]::WriteAllText($Out, (ConvertTo-Json -InputObject @($results.ToArray()) -Depth 8), (New-Object System.Text.UTF8Encoding($false)))
Write-Host "done: $($results.Count) cases -> $Out"
