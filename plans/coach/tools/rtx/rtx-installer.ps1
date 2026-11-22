<#
  Leg win1: the Windows ARM64 installer of the coach build, made on the RTX through jobq.
  Started by rtx-installer.sh (WSL); hidden, BelowNormal. Writes only under C:\yt-coach\, plus the one
  installer file that scripts\build-windows-arm64.ps1 copies into the owner's drop folder (-OutDir).

    -Step stage  (under the queue lock coach-rtx: no gate runs; minutes)
                 1. copies rtx-installer.sh / .ps1 as they are at <Sha> into C:\yt-coach\build-tools\
                 2. refreshes C:\yt-coach\tools\ (rtx-job.sh, rtx-sync.ps1, rtx-gate.ps1, rtx-setup.ps1) from
                    <Sha>, file by file, only when it differs and no Windows process is running one of them
                 3. the build clone C:\yt-coach\build-repo: `git clone --no-hardlinks --no-checkout` of the gate
                    clone C:\yt-coach\repo on first use (LF, longpaths, origin removed); every time: fetch the
                    gate clone's refs/remotes/dgx/* into it, refuse on tracked changes, checkout --detach <Sha>
                 4. node_modules: robocopy of C:\yt-coach\repo\node_modules when missing or when package.json
                    differs from the one it was copied for (marker node_modules\.yt-coach-package.json)
                 Refuses while a build runs (C:\yt-coach\build-tools\BUILDING names a live PID).
    -Step build  (under the queue lock coach-rtx-build; the gate clone is not read)
                 scripts\build-windows-arm64.ps1 of the build clone: -TargetDir C:\yt-coach\tgt-inst,
                 -OutDir <OutDir>, -SkipNpmInstall, -Priority BelowNormal, the Vulkan SDK the probe build used.
                 Lists the drop folder before and after (read-only). Never starts the app.
  Log: C:\yt-coach\logs\installer\<step>-<sha8>-<HHmmss>.log. Last line:
    PASS installer <sha> <file name> <bytes> <SHA-256> (<minutes> min)   or   FAIL installer <sha> <reason>
#>
param(
  [Parameter(Mandatory = $true)][ValidateSet("stage", "build")][string]$Step,
  [Parameter(Mandatory = $true)][string]$Sha,
  [string]$Repo = "C:\yt-coach\repo",
  [string]$Build = "C:\yt-coach\build-repo",
  [string]$TargetDir = "C:\yt-coach\tgt-inst",
  [string]$OutDir = "C:\Users\delgado\Desktop\yames-test",
  [string]$VulkanSdk = "C:\Users\delgado\src\yames-tools\VulkanSDK-1.4.313.0"
)
$ErrorActionPreference = "Continue"
try { (Get-Process -Id $PID).PriorityClass = "BelowNormal" } catch {}
$env:PATH = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
$logs = "C:\yt-coach\logs\installer"
$tmp = "C:\yt-coach\tmp\inst"
$bt = "C:\yt-coach\build-tools"
New-Item -ItemType Directory -Force -Path $logs, $tmp, $bt | Out-Null
$env:TEMP = $tmp; $env:TMP = $tmp
$env:npm_config_cache = "C:\yt-coach\npm-cache"
$env:NO_COLOR = "1"; $env:FORCE_COLOR = "0"; $env:CARGO_TERM_COLOR = "never"
Set-Location "C:\yt-coach"
$t0 = Get-Date
$sha8 = $Sha.Substring(0, [Math]::Min(8, $Sha.Length))
$log = Join-Path $logs ("{0}-{1}-{2:HHmmss}.log" -f $Step, $sha8, (Get-Date))
$marker = Join-Path $bt "BUILDING"
function Say($m) { $l = "[{0:HH:mm:ss}] {1}" -f (Get-Date), $m; Add-Content -Path $log -Value $l; Write-Output $l }
function Fail($m) {
  $mins = [Math]::Round(((Get-Date) - $t0).TotalMinutes, 1)
  $line = "FAIL installer $Sha $Step`: $m ($mins min)"
  Add-Content -Path $log -Value $line
  Write-Output "log: $log"
  Write-Output $line
  exit 1
}
# git called directly (no cmd /c quoting); paths hold no spaces. Not named "Git": it would call itself.
function GitOut { return (& git.exe @args 2>&1 | ForEach-Object { "$_" }) }
function BuildRunning {
  if (-not (Test-Path $marker)) { return "" }
  $c = "$(Get-Content $marker -ErrorAction SilentlyContinue)".Trim()
  if ($c -match '^pid (\d+) ') {
    $p = Get-Process -Id ([int]$Matches[1]) -ErrorAction SilentlyContinue
    if ($p -and $p.ProcessName -match 'powershell') { return $c }
  }
  return ""
}
function DropList($when) {
  Say "drop folder $OutDir, $when (read-only):"
  if (Test-Path $OutDir) {
    Get-ChildItem -File $OutDir | Sort-Object Name | ForEach-Object {
      Say ("  {0}  {1} bytes  {2:yyyy-MM-dd HH:mm}" -f $_.Name, $_.Length, $_.LastWriteTime)
    }
  } else { Say "  (the folder does not exist yet)" }
}
Set-Content -Path $log -Value ("[{0:HH:mm:ss}] {1} at {2}" -f (Get-Date), $Step, $Sha)

# ---------------------------------------------------------------------------------------------- stage
if ($Step -eq "stage") {
  $running = BuildRunning
  if ($running) { Fail "a build is running ($running); stage again when it has ended" }
  $full = "$(& git.exe -C $Repo rev-parse --verify --quiet "$Sha^{commit}" 2>$null)".Trim()
  if (-not $full) { Fail "the gate clone $Repo has no $Sha (run the sync job first)" }
  Say "gate clone HEAD $("$(GitOut -C $Repo rev-parse HEAD)".Trim()) (read only)"

  # 1. the installer's own scripts, as they are at the sha
  $rel = "plans/coach/tools/rtx"
  foreach ($f in "rtx-installer.sh", "rtx-installer.ps1") {
    $dst = Join-Path $bt $f
    cmd /c "git -C $Repo show $($full):$rel/$f > $dst.new 2>nul"
    if ($LASTEXITCODE -or -not (Test-Path "$dst.new") -or (Get-Item "$dst.new").Length -eq 0) { Fail "git show $rel/$f at $sha8" }
    Move-Item -Force "$dst.new" $dst
    Say "build-tools\$f <- $sha8 ($((Get-Item $dst).Length) bytes)"
  }

  # 2. the gate tools, only where they differ and none is in use
  $tools = "C:\yt-coach\tools"
  $names = "rtx-job.sh", "rtx-sync.ps1", "rtx-gate.ps1", "rtx-setup.ps1"
  $busy = @(Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
      $cl = "$($_.CommandLine)"; $hit = $false
      foreach ($n in $names) { if ($cl -like "*yt-coach\tools\$n*") { $hit = $true } }
      $hit })
  if ($busy.Count -gt 0) {
    Say ("tools NOT refreshed: in use by PID " + (($busy | ForEach-Object { $_.ProcessId }) -join ", "))
  } else {
    foreach ($f in $names) {
      $dst = Join-Path $tools $f
      cmd /c "git -C $Repo show $($full):$rel/$f > $tmp\$f.new 2>nul"
      if ($LASTEXITCODE -or (Get-Item "$tmp\$f.new").Length -eq 0) { Say "tools\${f}: git show failed, left as it is"; continue }
      $new = (Get-FileHash -Algorithm SHA256 "$tmp\$f.new").Hash
      $old = if (Test-Path $dst) { (Get-FileHash -Algorithm SHA256 $dst).Hash } else { "" }
      if ($new -eq $old) { Say "tools\${f}: same as $sha8"; continue }
      Copy-Item -Force "$tmp\$f.new" $dst
      Say "tools\${f}: refreshed from $sha8"
    }
  }

  # 3. the build clone
  if (-not (Test-Path (Join-Path $Build ".git"))) {
    Say "clone $Repo -> $Build (--no-hardlinks --no-checkout, LF)"
    Add-Content $log ((GitOut -c core.autocrlf=false -c core.eol=lf clone --quiet --no-hardlinks --no-checkout $Repo $Build) -join " | ")
    if (-not (Test-Path (Join-Path $Build ".git"))) { Fail "git clone into $Build" }
    GitOut -C $Build config core.autocrlf false | Out-Null
    GitOut -C $Build config core.eol lf | Out-Null
    GitOut -C $Build config core.longpaths true | Out-Null
    GitOut -C $Build remote remove origin | Out-Null
  }
  Add-Content $log ("fetch: " + ((GitOut -C $Build fetch --quiet --no-tags $Repo "+refs/remotes/dgx/*:refs/remotes/dgx/*") -join " | "))
  $have = "$(& git.exe -C $Build rev-parse --verify --quiet "$full^{commit}" 2>$null)".Trim()
  if (-not $have) {
    # not on a dgx/* ref of the gate clone (a later sync moved it): fetch HEAD as well
    Add-Content $log ("fetch HEAD: " + ((GitOut -C $Build fetch --quiet --no-tags $Repo "+HEAD:refs/yt/gate-head") -join " | "))
    $have = "$(& git.exe -C $Build rev-parse --verify --quiet "$full^{commit}" 2>$null)".Trim()
  }
  if (-not $have) { Fail "$sha8 could not be fetched into $Build" }
  # a --no-checkout clone has an empty index: everything reads as deleted, and nothing is
  $indexed = "$(& git.exe -C $Build ls-files 2>$null | Select-Object -First 1)".Trim()
  if ($indexed) {
    $dirty = (GitOut -C $Build status --porcelain --untracked-files=no) -join " | "
    if ($dirty.Trim()) {
      if ($dirty.Length -gt 600) { $dirty = $dirty.Substring(0, 600) + " ..." }
      Fail "tracked changes in ${Build}, left as they are: $dirty"
    }
  } else { Say "first checkout of the build clone" }
  Add-Content $log ("checkout: " + ((GitOut -C $Build checkout --quiet --detach $full) -join " | "))
  $head = "$(GitOut -C $Build rev-parse HEAD)".Trim()
  if ($head -ne $full) { Fail "$Build is at [$head], not $full" }
  $subj = "$(GitOut -C $Build log -1 --format=%s HEAD)".Trim()
  if ($subj.Length -gt 70) { $subj = $subj.Substring(0, 70) }
  Say "build clone at $head $subj"

  # 4. node_modules, copied from the gate clone (never npm install)
  $nm = Join-Path $Build "node_modules"
  $mk = Join-Path $nm ".yt-coach-package.json"
  $pkg = Join-Path $Build "package.json"
  $want = (Get-FileHash -Algorithm SHA256 $pkg).Hash
  $had = if (Test-Path $mk) { (Get-FileHash -Algorithm SHA256 $mk).Hash } else { "" }
  $src = (Get-FileHash -Algorithm SHA256 (Join-Path $Repo "package.json")).Hash
  if ($src -ne $want) { Say "WARNING: the gate clone's package.json differs from $sha8's; its node_modules may not fit" }
  if ((Test-Path (Join-Path $nm ".bin")) -and $had -eq $want) {
    Say "node_modules: in place for this package.json"
  } else {
    Say "node_modules: robocopy from $Repo\node_modules"
    $r0 = Get-Date
    cmd /c "robocopy $Repo\node_modules $nm /MIR /MT:8 /R:1 /W:1 /NFL /NDL /NJH /NP >> $log 2>&1"
    $rc = $LASTEXITCODE
    if ($rc -ge 8) { Fail "robocopy of node_modules exit $rc" }
    Copy-Item -Force $pkg $mk
    Say ("node_modules copied (robocopy {0}, {1:N1} min)" -f $rc, ((Get-Date) - $r0).TotalMinutes)
  }
  Set-Content -Path (Join-Path $bt "staged") -Value "$full $((Get-Date).ToString('s'))"
  $mins = [Math]::Round(((Get-Date) - $t0).TotalMinutes, 1)
  $line = "PASS stage $full ($mins min)"
  Add-Content $log $line
  Write-Output $line
  exit 0
}

# ---------------------------------------------------------------------------------------------- build
$running = BuildRunning
if ($running) { Fail "another build is running ($running)" }
Set-Content -Path $marker -Value "pid $PID $Sha $((Get-Date).ToString('s'))"
function Release { Set-Content -Path $marker -Value "idle $((Get-Date).ToString('s'))" }
if (-not (Test-Path (Join-Path $Build ".git"))) { Release; Fail "no build clone at $Build (run stage first)" }
$head = "$(GitOut -C $Build rev-parse HEAD)".Trim()
if (-not $head.StartsWith($Sha)) { Release; Fail "$Build is at $head, not $Sha (run stage first)" }
$dirty = (GitOut -C $Build status --porcelain --untracked-files=no) -join " | "
if ($dirty.Trim()) { Release; if ($dirty.Length -gt 600) { $dirty = $dirty.Substring(0, 600) + " ..." }; Fail "tracked changes in ${Build}: $dirty" }
if (-not (Test-Path (Join-Path $Build "node_modules\.bin"))) { Release; Fail "no node_modules in $Build (run stage first)" }
Say "build clone $Build at $head; target $TargetDir; out $OutDir; Vulkan SDK $VulkanSdk"
DropList "before"
$toolchains = (cmd /c "rustup toolchain list 2>&1") -join " "
if ($toolchains -match "stable-aarch64-pc-windows-msvc") { $env:RUSTUP_TOOLCHAIN = "stable-aarch64-pc-windows-msvc" }
$script = Join-Path $Build "scripts\build-windows-arm64.ps1"
$ps = "C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe"
Say "start: build-windows-arm64.ps1 -SkipNpmInstall -Priority BelowNormal (hidden)"
cmd /c "$ps -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File $script -VulkanSdk $VulkanSdk -TargetDir $TargetDir -OutDir $OutDir -SkipNpmInstall -Priority BelowNormal >> $log 2>&1"
$code = $LASTEXITCODE
Say "build-windows-arm64.ps1 exit $code"
# what was built, with what, and anything fetched from outside (a few lines, not the log)
$nComp = @(Select-String -Path $log -Pattern '^\s*Compiling ').Count
Select-String -Path $log -Pattern 'rustc: |cmake: |building .* with --features|Compiling yames|Finished .release|Download|Bundling|makensis|done in ' |
  Select-Object -First 25 | ForEach-Object { Write-Output ("  | " + $_.Line.Trim()) }
Say "crates compiled in this build: $nComp"
DropList "after"
Release
$mins = [Math]::Round(((Get-Date) - $t0).TotalMinutes, 1)
$done = Select-String -Path $log -Pattern 'done in [0-9.,]+ min: (.+\.exe) \(' | Select-Object -Last 1
$exe = if ($done) { $done.Matches[0].Groups[1].Value.Trim() } else { "" }
if ($code -eq 0 -and $exe -and (Test-Path $exe)) {
  $it = Get-Item $exe
  $h = (Get-FileHash -Algorithm SHA256 $exe).Hash
  Write-Output "log: $log"
  $line = "PASS installer $head $($it.Name) $($it.Length) $h ($mins min)"
  Add-Content $log $line
  Write-Output $line
  exit 0
}
# the first line that matters and its context, never the whole log
$all = @(Get-Content $log)
$first = -1
for ($i = 0; $i -lt $all.Count; $i++) {
  if ($all[$i] -cmatch '^error(\[E\d+\])?:|error TS\d+|panicked at|^Error |^\s*Error:|failed to run custom build command|error MSB|LINK : fatal|fatal error|CMake Error|tauri build failed|Vulkan SDK incomplete|not found under|not found in '){ $first = $i; break }
}
if ($first -ge 0) {
  $from = [Math]::Max(0, $first - 5)
  $to = [Math]::Min($all.Count - 1, $first + 34)
  Write-Output "---- log lines $($from + 1)-$($to + 1) of $($all.Count) (the first error and its context)"
  $all[$from..$to] | ForEach-Object { Write-Output $_ }
} else {
  Write-Output "---- the last 40 lines of $($all.Count)"
  $all | Select-Object -Last 40 | ForEach-Object { Write-Output $_ }
}
$why = if ($code -ne 0) { "build-windows-arm64.ps1 exit $code" } else { "no installer named in the log" }
Fail $why
