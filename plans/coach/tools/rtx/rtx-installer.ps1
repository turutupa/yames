<#
  Leg win1: the Windows ARM64 installer of the coach build, made on the RTX through jobq.
  Started by rtx-installer.sh (WSL); hidden, BelowNormal. Writes only under C:\yt-coach\, plus the one
  installer file that scripts\build-windows-arm64.ps1 copies into the owner's drop folder (-OutDir).

    THE GATE CLONE C:\yt-coach\repo IS NEVER WRITTEN: not its HEAD, its working tree, its refs or its index
    (git --no-optional-locks for every read). It is read only to clone it once and to copy node_modules.
    -Step look   read-only: the gate clone's HEAD, its tracked changes, whether -Probe <sha> resolves there
                 (directly, and the way rtx-gate.ps1 asks through cmd /c); the build clone's HEAD.
    -Step prep   (under the queue lock coach-rtx-build, like the build; seconds)
                 1. the build clone C:\yt-coach\build-repo: on first use a `git clone --no-hardlinks
                    --no-checkout` of the gate clone (LF, longpaths, origin removed); then `git fetch` of
                    -Bundle (C:\yt-coach\bundles\build.bundle, the installer's own) into refs/remotes/dgx/*,
                    refuse on tracked changes, checkout --detach <Sha>
                 2. node_modules: robocopy of C:\yt-coach\repo\node_modules when missing or when package.json
                    differs from the one it was copied for (marker node_modules\.yt-coach-package.json)
                 Refuses while a build runs (C:\yt-coach\build-tools\BUILDING names a live PID). Prints the
                 gate clone's HEAD before and after.
    -Step build  (under the queue lock coach-rtx-build; the gate clone is not read)
                 scripts\build-windows-arm64.ps1 of the build clone: -TargetDir C:\yt-coach\tgt-inst,
                 -OutDir <OutDir>, -SkipNpmInstall, -Priority BelowNormal, the Vulkan SDK the probe build used.
                 Lists the drop folder before and after (read-only). Never starts the app.
                 -BetaVersion X.Y.Z-beta.N / -Stable: the channel build-windows-arm64.ps1 makes (see its header;
                 scripts/publish-beta-local.sh). -OwnScript: run C:\yt-coach\build-tools\build-windows-arm64.ps1
                 (the publisher's copy, with its beta-feed.mjs) against the build clone (-Repo) instead of the
                 build clone's own script, so a commit from before the beta mode can be built as a beta.
  Log: C:\yt-coach\logs\installer\<step>-<sha8>-<HHmmss>.log. Last line:
    PASS installer <sha> <file name> <bytes> <SHA-256> (<minutes> min)   or   FAIL installer <sha> <reason>
#>
param(
  [Parameter(Mandatory = $true)][ValidateSet("look", "prep", "build")][string]$Step,
  [Parameter(Mandatory = $true)][string]$Sha,
  [string]$Bundle = "C:\yt-coach\bundles\build.bundle",
  [string]$Probe = "",
  [string]$Repo = "C:\yt-coach\repo",
  [string]$Build = "C:\yt-coach\build-repo",
  [string]$TargetDir = "C:\yt-coach\tgt-inst",
  [string]$OutDir = "C:\Users\delgado\Desktop\yames-test",
  [string]$VulkanSdk = "C:\Users\delgado\src\yames-tools\VulkanSDK-1.4.313.0",
  [string]$BetaVersion = "",
  [switch]$Stable,
  [switch]$OwnScript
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

# read-only look at the gate clone (never written: --no-optional-locks keeps status from touching its index)
function GateLook($when) {
  $gh = "$(GitOut --no-optional-locks -C $Repo rev-parse HEAD)".Trim()
  $gd = @(GitOut --no-optional-locks -C $Repo status --porcelain --untracked-files=no)
  $gds = if ($gd.Count -gt 0 -and "$($gd -join '')".Trim()) { "$($gd.Count) tracked changes: " + (($gd | Select-Object -First 6) -join " | ") } else { "clean" }
  Say "gate clone $Repo, $when (read-only): HEAD $gh, $gds"
}

# ---------------------------------------------------------------------------------------------- look
if ($Step -eq "look") {
  GateLook "now"
  if ($Probe) {
    $direct = "$(& git.exe --no-optional-locks -C $Repo rev-parse --verify --quiet "$Probe^{commit}" 2>$null)".Trim()
    Say "rev-parse $Probe^{commit}, called directly: [$direct]"
    Set-Location $Repo
    $viaCmd = "$(cmd /c "git rev-parse --verify --quiet `"$Probe^{commit}`" 2>nul")".Trim()
    Say "the same through cmd /c as rtx-gate.ps1 asks it: [$viaCmd]"
    Set-Location "C:\yt-coach"
  }
  if (Test-Path (Join-Path $Build ".git")) { Say "build clone HEAD $("$(GitOut -C $Build rev-parse HEAD)".Trim())" }
  Write-Output "PASS look ($sha8)"
  exit 0
}

# ---------------------------------------------------------------------------------------------- prep
if ($Step -eq "prep") {
  $running = BuildRunning
  if ($running) { Fail "a build is running ($running); prepare again when it has ended" }
  GateLook "before"
  if (-not (Test-Path $Bundle)) { Fail "no bundle at $Bundle" }

  # 1. the build clone
  if (-not (Test-Path (Join-Path $Build ".git"))) {
    Say "clone $Repo -> $Build (--no-hardlinks --no-checkout, LF)"
    Add-Content $log ((GitOut -c core.autocrlf=false -c core.eol=lf clone --quiet --no-hardlinks --no-checkout $Repo $Build) -join " | ")
    if (-not (Test-Path (Join-Path $Build ".git"))) { Fail "git clone into $Build" }
    GitOut -C $Build config core.autocrlf false | Out-Null
    GitOut -C $Build config core.eol lf | Out-Null
    GitOut -C $Build config core.longpaths true | Out-Null
    GitOut -C $Build remote remove origin | Out-Null
  }
  $bv = (GitOut -C $Build bundle verify $Bundle) -join " | "
  if ($LASTEXITCODE) { Fail "bundle verify (a thin bundle whose base the build clone lacks?): $bv" }
  Add-Content $log ("fetch: " + ((GitOut -C $Build fetch --quiet --no-tags $Bundle "+refs/heads/*:refs/remotes/dgx/*") -join " | "))
  $full = "$(& git.exe -C $Build rev-parse --verify --quiet "$Sha^{commit}" 2>$null)".Trim()
  if (-not $full) { Fail "$Sha is not in the bundle" }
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
  GateLook "after"
  $mins = [Math]::Round(((Get-Date) - $t0).TotalMinutes, 1)
  $line = "PASS prep $full ($mins min)"
  Add-Content $log $line
  Write-Output $line
  exit 0
}

# ---------------------------------------------------------------------------------------------- build
$running = BuildRunning
if ($running) { Fail "another build is running ($running)" }
Set-Content -Path $marker -Value "pid $PID $Sha $((Get-Date).ToString('s'))"
function Release { Set-Content -Path $marker -Value "idle $((Get-Date).ToString('s'))" }
if (-not (Test-Path (Join-Path $Build ".git"))) { Release; Fail "no build clone at $Build (run prep first)" }
$head = "$(GitOut -C $Build rev-parse HEAD)".Trim()
if (-not $head.StartsWith($Sha)) { Release; Fail "$Build is at $head, not $Sha (run prep first)" }
$dirty = (GitOut -C $Build status --porcelain --untracked-files=no) -join " | "
if ($dirty.Trim()) { Release; if ($dirty.Length -gt 600) { $dirty = $dirty.Substring(0, 600) + " ..." }; Fail "tracked changes in ${Build}: $dirty" }
if (-not (Test-Path (Join-Path $Build "node_modules\.bin"))) { Release; Fail "no node_modules in $Build (run prep first)" }
Say "build clone $Build at $head; target $TargetDir; out $OutDir; Vulkan SDK $VulkanSdk"
GateLook "before the build"
DropList "before"
$toolchains = (cmd /c "rustup toolchain list 2>&1") -join " "
if ($toolchains -match "stable-aarch64-pc-windows-msvc") { $env:RUSTUP_TOOLCHAIN = "stable-aarch64-pc-windows-msvc" }
$script = Join-Path $Build "scripts\build-windows-arm64.ps1"
$chan = ""
if ($BetaVersion) {
  if ($BetaVersion -notmatch '^\d+\.\d+\.\d+-beta\.\d+$') { Release; Fail "-BetaVersion must be X.Y.Z-beta.N, got [$BetaVersion]" }
  if ($Stable) { Release; Fail "-BetaVersion and -Stable are exclusive" }
  $chan = " -BetaVersion $BetaVersion"
} elseif ($Stable) { $chan = " -Stable" }
if ($OwnScript) {
  $script = Join-Path $bt "build-windows-arm64.ps1"
  foreach ($f in $script, (Join-Path $bt "beta-feed.mjs")) { if (-not (Test-Path $f)) { Release; Fail "-OwnScript: no $f (the tools job copies it)" } }
  $chan += " -Repo $Build"
}
$ps = "C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe"
Say "start: $script$chan -SkipNpmInstall -Priority BelowNormal (hidden)"
cmd /c "$ps -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File $script -VulkanSdk $VulkanSdk -TargetDir $TargetDir -OutDir $OutDir -SkipNpmInstall -Priority BelowNormal$chan >> $log 2>&1"
$code = $LASTEXITCODE
Say "build-windows-arm64.ps1 exit $code"
# what was built, with what, and anything fetched from outside (a few lines, not the log)
$nComp = @(Select-String -Path $log -Pattern '^\s*Compiling ').Count
Select-String -Path $log -Pattern 'rustc: |cmake: |overlay: |building .* with --features|Compiling yames|Finished .release|Download|Bundling|makensis|done in ' |
  Select-Object -First 25 | ForEach-Object { Write-Output ("  | " + $_.Line.Trim()) }
Say "crates compiled in this build: $nComp"
DropList "after"
GateLook "after the build"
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
