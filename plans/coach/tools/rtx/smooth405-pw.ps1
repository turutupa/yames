<#
  Leg smooth405 (session 15): Playwright runs of tests/layout/smooth.spec.ts in the gate clone, with
  the arguments given (workers, grep, repeat-each) and Vite's own output in the log (DEBUG=pw:webserver).
  Same environment as rtx-gate.ps1's layout step (BelowNormal, C:\yt-coach\pw, TEMP in C:\yt-coach\tmp);
  never checks anything out: refuses unless the clone's HEAD starts with -Sha and is clean.
  Playwright's output dir: C:\yt-coach\tmp\smooth405\<Label>. Log: C:\yt-coach\logs\smooth405\<Label>.log.
    smooth405-pw.ps1 -Label b -Sha 5cdfc246 -Extra "tests/layout/smooth.spec.ts --workers=1 --grep=3D"
#>
param(
  [Parameter(Mandatory = $true)][string]$Label,
  [Parameter(Mandatory = $true)][string]$Sha,
  [Parameter(Mandatory = $true)][string]$Extra,
  [string]$Wt = "C:\yt-coach\repo"
)
$ErrorActionPreference = "Continue"
try { (Get-Process -Id $PID).PriorityClass = "BelowNormal" } catch {}
$env:PATH = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
$logs = "C:\yt-coach\logs\smooth405"
$tmp = "C:\yt-coach\tmp"
$out = "C:\yt-coach\tmp\smooth405\$Label"
New-Item -ItemType Directory -Force -Path $logs, $tmp, $out | Out-Null
$env:TEMP = $tmp; $env:TMP = $tmp
$env:npm_config_cache = "C:\yt-coach\npm-cache"
$env:PLAYWRIGHT_BROWSERS_PATH = "C:\yt-coach\pw"
$env:NO_COLOR = "1"; $env:FORCE_COLOR = "0"
$env:DEBUG = "pw:webserver"
Set-Location $Wt
$log = Join-Path $logs "$Label.log"
$head = (cmd /c "git rev-parse HEAD 2>&1").Trim()
$dirty = (cmd /c "git status --porcelain --untracked-files=no 2>&1") -join " | "
Set-Content -Path $log -Value ("[{0:HH:mm:ss}] smooth405 {1} at {2}: {3}" -f (Get-Date), $Label, $head, $Extra)
if (-not $head.StartsWith($Sha)) { Write-Output "FAIL HEAD is $head, not $Sha"; exit 2 }
if ($dirty.Trim()) { Write-Output "FAIL the clone has tracked changes: $dirty"; exit 2 }
$cpu = (Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average
$free = [int]((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory / 1024)
Write-Output ("before: CPU {0}%  free RAM {1} MB" -f $cpu, $free)
Add-Content -Path $log -Value ("before: CPU {0}%  free RAM {1} MB" -f $cpu, $free)
$t0 = Get-Date
$env:PLAYWRIGHT_JSON_OUTPUT_NAME = "$out\results.json"
$cmdline = "node node_modules\@playwright\test\cli.js test $Extra --reporter=list,json --output=$out"
Add-Content -Path $log -Value ("[{0:HH:mm:ss}] {1}" -f (Get-Date), $cmdline)
cmd /c "$cmdline >> `"$log`" 2>&1"
$code = $LASTEXITCODE
$after = (cmd /c "git status --porcelain --untracked-files=no 2>&1") -join " | "
if ($after.Trim()) { Write-Output "tracked files changed by the run: [$after]" }
$mins = [Math]::Round(((Get-Date) - $t0).TotalMinutes, 1)
Write-Output ("smooth405 {0} exit {1} in {2} min; log {3}" -f $Label, $code, $mins, $log)
exit $code
