<#
  Leg rtx4: the click-jitter probe on the RTX (Windows 11 ARM64). Started by rtx-probe.sh (WSL)
  through jobq; hidden. Writes only under C:\yt-coach\.
    -Step build  BelowNormal. A second checkout of the coach's clone, C:\yt-coach\probe-wt (`git worktree add
                 --detach` on first use, then `checkout --detach <sha>`; refuses on tracked changes), so the
                 clone C:\yt-coach\repo that the gate jobs use is never moved. Toolchain as rtx-gate.ps1's
                 rust-lib (vcvarsarm64, clang-cl, LLVM libclang, Ninja, CARGO_TARGET_DIR=C:\yt-coach\target).
                 `cargo build --release --bin click-jitter-probe`, no feature: no LLM in these runs.
                 Binary -> C:\yt-coach\bin\click-jitter-probe-<sha8>.exe.
    -Step run    One run of that binary: <ProbeArgs> --seconds <Seconds> --volume 0 (the smallest volume the
                 probe allows), the default output device, no Windows setting touched. NOT lowered in
                 priority (it measures the audio callback): the probe is started at Normal, the default.
                 Before it, the CPU (\Processor(_Total)\% Processor Time) must average under <MaxCpu> % over
                 10 s; up to <Tries> looks 20 s apart, else the run is SKIPPED (exit 3), never made busy.
                 The CPU is read again for 10 s after. Exit = the probe's (0 pass, 1 gate fail, 2 setup),
                 3 skipped, 4 timed out (killed after 10 min).
  Logs: C:\yt-coach\logs\probe\build-<sha8>.log, <label>-<sha8>-<HHmmss>.log (+ .out / .err, the probe's own).
#>
param(
  [Parameter(Mandatory = $true)][ValidateSet("build", "run")][string]$Step,
  [Parameter(Mandatory = $true)][string]$Sha,
  [string]$Label = "",
  [string]$ProbeArgs = "",
  [int]$Seconds = 60,
  [int]$MaxCpu = 25,
  [int]$Tries = 6,
  [string]$Repo = "C:\yt-coach\repo",
  [string]$Wt = "C:\yt-coach\probe-wt",
  [string]$LlvmBin = "C:\Program Files\LLVM\bin"
)
$ErrorActionPreference = "Continue"
$env:PATH = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
$logs = "C:\yt-coach\logs\probe"
$tmp = "C:\yt-coach\tmp\probe"
New-Item -ItemType Directory -Force -Path $logs, $tmp, "C:\yt-coach\bin" | Out-Null
# the probe's Takes (--jam-take / --song-take / --hear-take) go to the temp folder: keep it under C:\yt-coach
$env:TEMP = $tmp; $env:TMP = $tmp
$t0 = Get-Date
$sha8 = $Sha.Substring(0, [Math]::Min(8, $Sha.Length))
$bin = "C:\yt-coach\bin\click-jitter-probe-$sha8.exe"
if ($Step -eq "build") {
  $log = Join-Path $logs "build-$sha8.log"
} else {
  if (-not ($Label -match '^[a-z0-9-]+$')) { Write-Output "FAIL run: label must be [a-z0-9-]+"; exit 2 }
  $log = Join-Path $logs ("{0}-{1}-{2:HHmmss}.log" -f $Label, $sha8, (Get-Date))
}
function Done($code, $m) {
  $mins = [Math]::Round(((Get-Date) - $t0).TotalMinutes, 1)
  $word = if ($code -eq 0) { "PASS" } elseif ($code -eq 3) { "SKIP" } else { "FAIL" }
  $line = "$word $Step $Label $sha8 ($m; $mins min)"
  Add-Content -Path $log -Value $line
  Write-Output $line
  exit $code
}
# git called directly (no cmd /c: PowerShell 5.1 mangles the quotes cmd would need); paths hold no spaces
# (not named "Git": a function shadows git.exe and would call itself)
function GitOut { return (& git.exe @args 2>&1 | ForEach-Object { "$_" }) }
Set-Content -Path $log -Value ("[{0:HH:mm:ss}] {1} {2} at {3} {4}" -f (Get-Date), $Step, $Label, $Sha, $ProbeArgs)

if ($Step -eq "build") {
  try { (Get-Process -Id $PID).PriorityClass = "BelowNormal" } catch {}
  $full = "$(& git.exe -C $Repo rev-parse --verify --quiet "$Sha^{commit}" 2>$null)".Trim()
  if (-not $full) { Done 1 "the clone has no $Sha; sync it first (rtx-job.sh sync)" }
  if (-not (Test-Path (Join-Path $Wt ".git"))) {
    $wa = (GitOut -C $Repo worktree add --quiet --detach $Wt $full) -join " | "
    Add-Content $log "worktree add: $wa"
    Write-Output "worktree add: $wa"
  } else {
    $dirty = (GitOut -C $Wt status --porcelain --untracked-files=no) -join " | "
    if ($dirty.Trim()) { Done 1 "tracked changes in ${Wt}: $dirty" }
    Add-Content $log ("checkout: " + ((GitOut -C $Wt checkout --quiet --detach $full) -join " | "))
  }
  $head = "$(GitOut -C $Wt rev-parse HEAD)".Trim()
  if ($head -ne $full) { Done 1 "$Wt is at [$head], not $full" }
  $repoHead = "$(GitOut -C $Repo rev-parse HEAD)".Trim()
  Add-Content $log "probe-wt HEAD $head; repo HEAD $repoHead (not touched)"
  Set-Location $Wt
  $vswhere = "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe"
  if (-not (Test-Path $vswhere)) { Done 1 "vswhere.exe not found" }
  $isArm = ($env:PROCESSOR_ARCHITECTURE -eq "ARM64")
  if ($isArm) {
    $vs = & $vswhere -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.ARM64 -property installationPath
    if (-not $vs) { $vs = & $vswhere -latest -products * -property installationPath }
    $vcvars = Join-Path $vs "VC\Auxiliary\Build\vcvarsarm64.bat"
  } else {
    $vs = & $vswhere -latest -products * -property installationPath
    $vcvars = Join-Path $vs "VC\Auxiliary\Build\vcvars64.bat"
  }
  if (-not (Test-Path $vcvars)) { Done 1 "vcvars not found under $vs" }
  cmd /c "`"$vcvars`" >nul && set" | ForEach-Object {
    if ($_ -match '^([^=]+)=(.*)$') { Set-Item -Path "env:$($Matches[1])" -Value $Matches[2] }
  }
  if (-not (Test-Path "$LlvmBin\libclang.dll")) { Done 1 "libclang.dll not found in $LlvmBin" }
  $env:PATH = "$LlvmBin;$env:PATH"
  $env:LIBCLANG_PATH = $LlvmBin
  $env:CMAKE_GENERATOR = "Ninja"
  $env:CMAKE_POLICY_VERSION_MINIMUM = "3.5"
  $env:CMAKE_DISABLE_FIND_PACKAGE_OpenSSL = "TRUE"
  $env:CMAKE_DISABLE_FIND_PACKAGE_OpenMP = "TRUE"
  $env:CARGO_TARGET_DIR = "C:\yt-coach\target"
  if ($isArm) {
    $link = Get-Command link.exe -All | Where-Object { $_.Source -like '*\VC\Tools\MSVC\*' } |
      Select-Object -First 1 -ExpandProperty Source
    if (-not $link) { Done 1 "MSVC link.exe not on PATH after vcvars" }
    $env:CARGO_TARGET_AARCH64_PC_WINDOWS_MSVC_LINKER = $link
    $env:CC_aarch64_pc_windows_msvc = "clang-cl"
    $env:CXX_aarch64_pc_windows_msvc = "clang-cl"
    $env:CXXFLAGS_aarch64_pc_windows_msvc = "/EHsc"
    $toolchains = (cmd /c "rustup toolchain list 2>&1") -join " "
    if ($toolchains -match "stable-aarch64-pc-windows-msvc") { $env:RUSTUP_TOOLCHAIN = "stable-aarch64-pc-windows-msvc" }
  }
  Add-Content $log ("toolchain: " + ((cmd /c 'rustc -vV 2>&1' | Select-String host) -join ''))
  cmd /c "cargo build --release --manifest-path src-tauri\Cargo.toml --bin click-jitter-probe >> `"$log`" 2>&1"
  $code = $LASTEXITCODE
  Select-String -CaseSensitive -Path $log -Pattern "^error|Finished|Compiling yames" | Select-Object -Last 20 | ForEach-Object { $_.Line }
  if ($code -ne 0) { Done 1 "cargo exit $code" }
  Copy-Item -Force (Join-Path $env:CARGO_TARGET_DIR "release\click-jitter-probe.exe") $bin
  Done 0 "cargo exit 0; $bin sha256 $((Get-FileHash -Algorithm SHA256 $bin).Hash)"
}

# run
function CpuAvg {
  try {
    $s = Get-Counter '\Processor(_Total)\% Processor Time' -SampleInterval 1 -MaxSamples 10 -ErrorAction Stop
    return [Math]::Round(($s.CounterSamples | Measure-Object -Property CookedValue -Average).Average, 1)
  } catch {
    $v = foreach ($i in 1..10) { (Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average; Start-Sleep -Seconds 1 }
    return [Math]::Round(($v | Measure-Object -Average).Average, 1)
  }
}
function TopCpu {
  try {
    $s = Get-Counter '\Process(*)\% Processor Time' -ErrorAction Stop
    return (($s.CounterSamples | Where-Object { $_.InstanceName -notin "_total", "idle" } |
      Sort-Object CookedValue -Descending | Select-Object -First 5 |
      ForEach-Object { "{0} {1:N0}%" -f $_.InstanceName, $_.CookedValue }) -join ", ")
  } catch { return "(no per-process counter)" }
}
if (-not (Test-Path $bin)) { Done 2 "no $bin; build first" }
$cpu = 100
for ($i = 1; $i -le $Tries; $i++) {
  $cpu = CpuAvg
  Add-Content $log "CPU look $i of ${Tries}: $cpu %"
  if ($cpu -lt $MaxCpu) { break }
  if ($i -lt $Tries) { Start-Sleep -Seconds 20 }
}
if ($cpu -ge $MaxCpu) { Done 3 "machine busy: CPU $cpu % >= $MaxCpu % on $Tries looks; top: $(TopCpu)" }
$before = $cpu
$plist = @($ProbeArgs -split "\s+" | Where-Object { $_ }) + @("--seconds", "$Seconds", "--volume", "0")
$out = "$log.out"; $err = "$log.err"
Add-Content $log ("run: $bin " + ($plist -join " "))
$p = Start-Process -FilePath $bin -ArgumentList $plist -WorkingDirectory "C:\yt-coach" -NoNewWindow -PassThru `
  -RedirectStandardOutput $out -RedirectStandardError $err
$null = $p.Handle  # keeps ExitCode readable after exit
# this script is not lowered, but a child takes a BelowNormal parent's class: make sure it is the default
try { $p.PriorityClass = "Normal" } catch {}
$prio = "?"
try { $prio = "$($p.PriorityClass)" } catch {}
if (-not $p.WaitForExit(600000)) {
  try { $p.Kill() } catch {}
  $code = 4
} else {
  $p.WaitForExit()
  $code = $p.ExitCode
}
$after = CpuAvg
Add-Content $log "probe exit $code; priority $prio; CPU before $before %, after $after %"
$sum = Get-Content $out | Select-String -CaseSensitive -Pattern '^(mode|hear-backs|start to click|stream|window|arena|ticks|p50|p95|p99|max|dropouts|missed beats|allocations|frees|dropped beats|seeks watched|silent seeks|callback heap|starts as fresh)'
$sum | ForEach-Object { $_.Line }
Get-Content $err | Select-String -Pattern 'panick|error|Error' | Select-Object -Last 5 | ForEach-Object { "stderr: " + $_.Line }
Done $code "probe exit $code; priority $prio; CPU before $before %, after $after %"
