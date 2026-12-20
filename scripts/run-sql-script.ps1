<#
  Runs an SSMS-style .sql script (batches split on GO lines) on a SQL Server with Windows authentication and prints what
  SSMS would show in the Messages tab (PRINT lines and errors) and, as tab-separated text, the result sets.
  Local use only, e.g. to run public/for-teachers/dbms-check.sql the way a teacher does in SSMS:
    powershell -NoProfile -File scripts/run-sql-script.ps1 -File public/for-teachers/dbms-check.sql
  A script that cannot connect stops with an error and a non-zero exit code: nothing is reported as passed.
#>
param([Parameter(Mandatory = $true)][string]$File, [string]$Server = 'localhost', [string]$Database = 'master', [int]$TimeoutSec = 600, [switch]$NoResults)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$text = [System.IO.File]::ReadAllText((Resolve-Path $File))
if ($text.Length -gt 0 -and $text[0] -eq [char]0xFEFF) { $text = $text.Substring(1) }
$batches = New-Object System.Collections.ArrayList
$cur = New-Object System.Text.StringBuilder
$inStr = $false; $inCom = $false
foreach ($line in ($text -split "`r?`n")) {
  if (-not $inStr -and -not $inCom -and $line -match '^\s*GO(?:\s+\d+)?\s*;?\s*(--.*)?$') { [void]$batches.Add($cur.ToString()); $cur = New-Object System.Text.StringBuilder; continue }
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
$conn = New-Object System.Data.SqlClient.SqlConnection "Server=$Server;Integrated Security=True;TrustServerCertificate=True;Database=$Database;Connect Timeout=10"
$conn.FireInfoMessageEventOnUserErrors = $true
$conn.add_InfoMessage({ param($s, $e) foreach ($x in $e.Errors) { if ($x.Class -gt 10) { Write-Host ("Msg {0}, Level {1}: {2}" -f $x.Number, $x.Class, $x.Message) } else { Write-Host $x.Message } } })
try { $conn.Open() } catch { Write-Host "SQL Server is not reachable: $($_.Exception.Message)"; exit 2 }
$failed = 0
foreach ($b in $batches) {
  if (-not $b.Trim()) { continue }
  $c = $conn.CreateCommand(); $c.CommandText = $b; $c.CommandTimeout = $TimeoutSec
  try {
    $r = $c.ExecuteReader()
    do {
      if ($r.FieldCount -gt 0 -and -not $NoResults) {
        Write-Host ('# ' + ((0..($r.FieldCount - 1) | ForEach-Object { $r.GetName($_) }) -join "`t"))
        while ($r.Read()) { Write-Host ((0..($r.FieldCount - 1) | ForEach-Object { if ($r.IsDBNull($_)) { 'NULL' } else { [string]$r.GetValue($_) } }) -join "`t") }
      }
    } while ($r.NextResult())
    $r.Close()
  } catch { Write-Host ('ERROR: ' + $_.Exception.Message); $failed++ }
}
$conn.Close()
if ($failed -gt 0) { exit 1 }
