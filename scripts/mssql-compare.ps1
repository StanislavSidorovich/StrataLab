<#
  Runs a T-SQL file in a local SQL Server and prints what SSMS would show, as JSON: every result set (columns and
  rows) and the Messages in order (PRINT, "(n rows affected)", "Msg n, Level l, State s, ..." errors). Used to check
  Lab's T-SQL tab and the exam prep page against the real engine. Local only, never in CI.

  Needs a SQL Server you can reach with Windows authentication (Developer or Express edition). sqlcmd is not needed:
  the script uses System.Data.SqlClient, which ships with Windows PowerShell 5.1.

  Usage:
    powershell -File scripts/mssql-compare.ps1 -File my.sql                 # in the scratch database lab_check
    powershell -File scripts/mssql-compare.ps1 -File my.sql -Reset          # drop and make lab_check first
    powershell -File scripts/mssql-compare.ps1 -File my.sql -Server .\SQLEXPRESS -Database scratch

  The script works only in the database it is given (made if missing) and never touches another one.
  Batches are split on lines that hold only GO (GO n runs the batch n times), as SSMS does.
#>
param(
  [Parameter(Mandatory = $true)][string]$File,
  [string]$Server = 'localhost',
  [string]$Database = 'lab_check',
  [switch]$Reset
)
$ErrorActionPreference = 'Stop'
if ($Database -in @('master', 'model', 'msdb', 'tempdb')) { throw "Use a scratch database, not $Database." }

$base = "Server=$Server;Integrated Security=True;TrustServerCertificate=True"
$admin = New-Object System.Data.SqlClient.SqlConnection "$base;Database=master"
$admin.Open()
$cmd = $admin.CreateCommand()
$q = $Database.Replace(']', ']]')
if ($Reset) {
  $cmd.CommandText = "IF DB_ID(N'$($Database.Replace("'", "''"))') IS NOT NULL BEGIN ALTER DATABASE [$q] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [$q]; END"
  [void]$cmd.ExecuteNonQuery()
}
$cmd.CommandText = "IF DB_ID(N'$($Database.Replace("'", "''"))') IS NULL CREATE DATABASE [$q]"
[void]$cmd.ExecuteNonQuery()
$admin.Close()

$script:messages = New-Object System.Collections.ArrayList
$script:results = New-Object System.Collections.ArrayList

$conn = New-Object System.Data.SqlClient.SqlConnection "$base;Database=$Database"
# Errors up to level 16 arrive as messages and the batch goes on, as in SSMS.
$conn.FireInfoMessageEventOnUserErrors = $true
$conn.add_InfoMessage({
    param($sender, $e)
    foreach ($err in $e.Errors) {
      if ($err.Class -gt 10) {
        $proc = if ($err.Procedure) { ", Procedure $($err.Procedure)" } else { '' }
        [void]$script:messages.Add("Msg $($err.Number), Level $($err.Class), State $($err.State)$proc, Line $($err.LineNumber)`n$($err.Message)")
      } else {
        [void]$script:messages.Add($err.Message)
      }
    }
  })
$conn.Open()

$text = [System.IO.File]::ReadAllText((Resolve-Path $File))
$batches = New-Object System.Collections.ArrayList
$current = New-Object System.Text.StringBuilder
foreach ($line in ($text -split "`r?`n")) {
  if ($line -match '^\s*GO(?:\s+(\d+))?\s*;?\s*$') {
    $times = if ($Matches[1]) { [int]$Matches[1] } else { 1 }
    for ($i = 0; $i -lt $times; $i++) { [void]$batches.Add($current.ToString()) }
    $current = New-Object System.Text.StringBuilder
  } else {
    [void]$current.AppendLine($line)
  }
}
if ($current.ToString().Trim()) { [void]$batches.Add($current.ToString()) }

foreach ($batch in $batches) {
  if (-not $batch.Trim()) { continue }
  $c = $conn.CreateCommand()
  $c.CommandText = $batch
  $c.CommandTimeout = 60
  $c.add_StatementCompleted({
      param($sender, $e)
      $n = $e.RecordCount
      [void]$script:messages.Add("($n row$(if ($n -eq 1) { '' } else { 's' }) affected)")
    })
  try {
    $reader = $c.ExecuteReader()
    do {
      if ($reader.FieldCount -gt 0) {
        $cols = @(for ($i = 0; $i -lt $reader.FieldCount; $i++) { $reader.GetName($i) })
        $rows = New-Object System.Collections.ArrayList
        while ($reader.Read()) {
          $row = @(for ($i = 0; $i -lt $reader.FieldCount; $i++) {
              $v = $reader.GetValue($i)
              if ($v -is [System.DBNull]) { $null }
              elseif ($v -is [datetime]) { $v.ToString('yyyy-MM-dd HH:mm:ss.fff') }
              elseif ($v -is [decimal]) { [string]$v }
              else { $v }
            })
          [void]$rows.Add($row)
        }
        [void]$script:results.Add([ordered]@{ columns = $cols; rows = $rows.ToArray() })
        [void]$script:messages.Add("[result set $($script:results.Count)]")
      }
    } while ($reader.NextResult())
    $reader.Close()
  } catch [System.Data.SqlClient.SqlException] {
    foreach ($err in $_.Exception.Errors) {
      $proc = if ($err.Procedure) { ", Procedure $($err.Procedure)" } else { '' }
      [void]$script:messages.Add("Msg $($err.Number), Level $($err.Class), State $($err.State)$proc, Line $($err.LineNumber)`n$($err.Message)")
    }
  }
}
$conn.Close()

[ordered]@{ server = $Server; database = $Database; results = $script:results.ToArray(); messages = $script:messages.ToArray() } | ConvertTo-Json -Depth 6
