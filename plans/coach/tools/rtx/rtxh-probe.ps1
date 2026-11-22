<#
  Leg rtxh (session 12): the click-jitter probe and coach-eval on Vulkan on the RTX (Windows 11 ARM64).
  Started by rtxh-rtx.sh (WSL) through jobq; hidden. Writes only under C:\yt-coach\. Made from
  rtx-probe.ps1 (rtx4: the checkout, the run, the CPU looks) and rtx-eval.ps1 (rtx2: the Vulkan toolchain);
  those two files are left as they are, and the --no-llm binary click-jitter-probe-<sha8>.exe is never written.
    -Step build  BelowNormal. The second checkout C:\yt-coach\probe-wt (rtx4's `git worktree` of the clone;
                 `checkout --detach <sha>`; refuses on tracked changes); C:\yt-coach\repo is never moved.
                 pv1 / rtx2's toolchain (vcvarsarm64, clang-cl, LLVM libclang, Ninja from VS, the Vulkan SDK
                 below), CARGO_TARGET_DIR=C:\yt-coach\target.
                 `cargo build --release --features coach-llm-vulkan --bin click-jitter-probe --bin coach-eval`
                 -> C:\yt-coach\bin\click-jitter-probe-vk-<sha8>.exe and C:\yt-coach\bin\coach-eval-vk-<sha8>.exe
                 (coach-eval-vk.exe, rtx2's b5170fca binary the b1d / b2d evals use, is not touched).
    -Step run    One run of click-jitter-probe-vk-<sha8>.exe: <ProbeArgs> --seconds <Seconds> --volume 0, default
                 output device, Normal priority (it measures the callback). -GpuLayers N sets
                 YAMES_LLM_GPU_LAYERS for it (0 = every layer on the CPU; the Vulkan backend is still there).
                 The CPU must average under <MaxCpu> % over 10 s first (up to <Tries> looks 20 s apart, else
                 SKIP, exit 3); read again for 10 s after; nvidia-smi memory.used before and after.
                 Exit: 0 PASS, 1 FAIL (a gate), 2 NOMEASURE (the probe's setup error: no model, no check
                 measured, no binary: the row says nothing about the click), 3 SKIP (busy), 4 TIMEOUT (10 min).
    -Step cold   coach-eval-vk-<sha8>.exe --gguf <Gguf> on C:\yt-coach\evals\checks\requests.jsonl: one load, then
                 the checks back to back; the first is the first check after a load (cold prefix).
                 Outcomes C:\yt-coach\evals\checks\<Label>\outcomes.jsonl.
  Logs: C:\yt-coach\logs\rtxh\build-<sha8>.log, <label>-<sha8>-<HHmmss>.log (+ .out / .err).
#>
param(
  [Parameter(Mandatory = $true)][ValidateSet("build", "run", "cold")][string]$Step,
  [Parameter(Mandatory = $true)][string]$Sha,
  [string]$Label = "",
  [string]$ProbeArgs = "",
  [string]$GpuLayers = "",
  [string]$Gguf = "",
  [int]$Seconds = 60,
  [int]$MaxCpu = 25,
  [int]$Tries = 6,
  [string]$Repo = "C:\yt-coach\repo",
  [string]$Wt = "C:\yt-coach\probe-wt",
  [string]$LlvmBin = "C:\Program Files\LLVM\bin",
  [string]$VulkanSdk = "C:\Users\delgado\src\yames-tools\VulkanSDK-1.4.313.0"
)
$ErrorActionPreference = "Continue"
$env:PATH = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
$logs = "C:\yt-coach\logs\rtxh"
$tmp = "C:\yt-coach\tmp\rtxh"
New-Item -ItemType Directory -Force -Path $logs, $tmp, "C:\yt-coach\bin" | Out-Null
$env:TEMP = $tmp; $env:TMP = $tmp
$t0 = Get-Date
$sha8 = $Sha.Substring(0, [Math]::Min(8, $Sha.Length))
$bin = "C:\yt-coach\bin\click-jitter-probe-vk-$sha8.exe"
$evalBin = "C:\yt-coach\bin\coach-eval-vk-$sha8.exe"
$smi = "C:\Windows\System32\nvidia-smi.exe"
if ($Step -eq "build") {
  $log = Join-Path $logs "build-$sha8.log"
} else {
  if (-not ($Label -match '^[a-z0-9-]+$')) { Write-Output "NOMEASURE ${Step}: label must be [a-z0-9-]+"; exit 2 }
  $log = Join-Path $logs ("{0}-{1}-{2:HHmmss}.log" -f $Label, $sha8, (Get-Date))
}
function Done($code, $m) {
  $mins = [Math]::Round(((Get-Date) - $t0).TotalMinutes, 1)
  $word = switch ($code) { 0 { "PASS" } 1 { "FAIL" } 2 { "NOMEASURE" } 3 { "SKIP" } 4 { "TIMEOUT" } default { "FAIL" } }
  $line = "$word $Step $Label $sha8 ($m; $mins min)"
  Add-Content -Path $log -Value $line
  Write-Output $line
  exit $code
}
function GitOut { return (& git.exe @args 2>&1 | ForEach-Object { "$_" }) }
function Smi { if (Test-Path $smi) { return ((& $smi "--query-gpu=memory.used,utilization.gpu" "--format=csv,noheader,nounits" 2>&1) -join " ") } else { return "(no nvidia-smi)" } }
Set-Content -Path $log -Value ("[{0:HH:mm:ss}] {1} {2} at {3} {4} GpuLayers={5} Gguf={6}" -f (Get-Date), $Step, $Label, $Sha, $ProbeArgs, $GpuLayers, $Gguf)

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
  $vs = & $vswhere -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.ARM64 -property installationPath
  if (-not $vs) { $vs = & $vswhere -latest -products * -property installationPath }
  $vcvars = Join-Path $vs "VC\Auxiliary\Build\vcvarsarm64.bat"
  if (-not (Test-Path $vcvars)) { Done 1 "vcvarsarm64.bat not found under $vs" }
  cmd /c "`"$vcvars`" >nul && set" | ForEach-Object {
    if ($_ -match '^([^=]+)=(.*)$') { Set-Item -Path "env:$($Matches[1])" -Value $Matches[2] }
  }
  $link = Get-Command link.exe -All | Where-Object { $_.Source -like '*\VC\Tools\MSVC\*' } | Select-Object -First 1 -ExpandProperty Source
  if (-not $link) { Done 1 "MSVC link.exe not on PATH after vcvars" }
  if (-not (Test-Path "$LlvmBin\libclang.dll")) { Done 1 "libclang.dll not found in $LlvmBin" }
  foreach ($f in "Include\vulkan\vulkan.h", "Lib\vulkan-1.lib", "Bin\glslc.exe") {
    if (-not (Test-Path (Join-Path $VulkanSdk $f))) { Done 1 "Vulkan SDK incomplete: $f missing in $VulkanSdk" }
  }
  # AGENTS.md: with CMAKE_GENERATOR=Ninja, VS's ninja.exe must be on PATH, or cmake caches
  # CMAKE_MAKE_PROGRAM-NOTFOUND and every later build fails even once ninja is there.
  $ninja = Get-Command ninja.exe -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty Source
  if (-not $ninja) {
    $cand = Join-Path $vs "Common7\IDE\CommonExtensions\Microsoft\CMake\Ninja"
    if (Test-Path (Join-Path $cand "ninja.exe")) { $env:PATH = "$cand;$env:PATH"; $ninja = Join-Path $cand "ninja.exe" }
  }
  if (-not $ninja) { Done 1 "ninja.exe not found (VS Build Tools' CMake\Ninja); not building, so no NOTFOUND gets cached" }
  $env:CARGO_TARGET_AARCH64_PC_WINDOWS_MSVC_LINKER = $link
  $env:PATH = "$LlvmBin;$VulkanSdk\Bin;$env:PATH"
  $env:CC_aarch64_pc_windows_msvc = "clang-cl"
  $env:CXX_aarch64_pc_windows_msvc = "clang-cl"
  $env:CXXFLAGS_aarch64_pc_windows_msvc = "/EHsc"
  $env:LIBCLANG_PATH = $LlvmBin
  $env:CMAKE_GENERATOR = "Ninja"
  $env:CMAKE_POLICY_VERSION_MINIMUM = "3.5"
  $env:CMAKE_DISABLE_FIND_PACKAGE_OpenSSL = "TRUE"
  $env:CMAKE_DISABLE_FIND_PACKAGE_OpenMP = "TRUE"
  $env:CARGO_TARGET_DIR = "C:\yt-coach\target"
  $env:VULKAN_SDK = $VulkanSdk
  $toolchains = (cmd /c "rustup toolchain list 2>&1") -join " "
  if ($toolchains -match "stable-aarch64-pc-windows-msvc") { $env:RUSTUP_TOOLCHAIN = "stable-aarch64-pc-windows-msvc" }
  Add-Content $log ("toolchain: " + ((cmd /c 'rustc -vV 2>&1' | Select-String host) -join '') + " VULKAN_SDK=$env:VULKAN_SDK ninja=$ninja")
  cmd /c "cargo build --release --manifest-path src-tauri\Cargo.toml --features coach-llm-vulkan --bin click-jitter-probe --bin coach-eval >> `"$log`" 2>&1"
  $code = $LASTEXITCODE
  Select-String -CaseSensitive -Path $log -Pattern "^error|Finished|Compiling yames|Compiling llama-cpp-sys" | Select-Object -Last 20 | ForEach-Object { $_.Line }
  if ($code -ne 0) {
    if (Select-String -Quiet -Path $log -Pattern "MAKE_PROGRAM-NOTFOUND|build tool execution failed") {
      Write-Output "stale CMake cache (ninja was missing once): delete C:\yt-coach\target\release\build\llama-cpp-sys-2-*\ and build again"
    }
    Done 1 "cargo exit $code"
  }
  Copy-Item -Force (Join-Path $env:CARGO_TARGET_DIR "release\click-jitter-probe.exe") $bin
  Copy-Item -Force (Join-Path $env:CARGO_TARGET_DIR "release\coach-eval.exe") $evalBin
  Done 0 "cargo exit 0; $bin sha256 $((Get-FileHash -Algorithm SHA256 $bin).Hash); $evalBin sha256 $((Get-FileHash -Algorithm SHA256 $evalBin).Hash)"
}

if ($GpuLayers -ne "") { $env:YAMES_LLM_GPU_LAYERS = $GpuLayers } else { Remove-Item Env:\YAMES_LLM_GPU_LAYERS -ErrorAction SilentlyContinue }

if ($Step -eq "cold") {
  if (-not (Test-Path $evalBin)) { Done 2 "no $evalBin; build first" }
  if (-not (Test-Path $Gguf)) { Done 2 "no $Gguf" }
  $req = "C:\yt-coach\evals\checks\requests.jsonl"
  if (-not (Test-Path $req)) { Done 2 "no $req" }
  $dir = "C:\yt-coach\evals\checks\$Label"
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  $outc = Join-Path $dir "outcomes.jsonl"
  $errf = Join-Path $dir "stderr.log"
  $before = Smi
  $p = Start-Process -FilePath $evalBin -ArgumentList @("--gguf", $Gguf, "--requests", $req, "--outcomes", $outc) `
    -WorkingDirectory "C:\yt-coach" -NoNewWindow -PassThru -RedirectStandardError $errf -RedirectStandardOutput (Join-Path $dir "stdout.log")
  $null = $p.Handle
  if (-not $p.WaitForExit(900000)) { try { $p.Kill() } catch {}; Done 4 "coach-eval still running after 15 min" }
  $p.WaitForExit()
  $code = $p.ExitCode
  Get-Content $errf | Select-String -CaseSensitive -Pattern "ggml_vulkan|offloaded|using device|compute buffer size|loaded .* in|requests in|error|panicked" |
    ForEach-Object { Add-Content $log $_.Line; $_.Line }
  $n = if (Test-Path $outc) { (Get-Content $outc | Measure-Object -Line).Lines } else { 0 }
  $res = if ($code -eq 0) { 0 } else { 2 }
  Done $res "coach-eval exit $code; $n outcomes; nvidia-smi before $before, after $(Smi)"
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
if (-not (Test-Path $bin)) { Done 2 "no $bin; build first (rtxh-probe.sh)" }
$cpu = 100
for ($i = 1; $i -le $Tries; $i++) {
  $cpu = CpuAvg
  Add-Content $log "CPU look $i of ${Tries}: $cpu %"
  if ($cpu -lt $MaxCpu) { break }
  if ($i -lt $Tries) { Start-Sleep -Seconds 20 }
}
if ($cpu -ge $MaxCpu) { Done 3 "machine busy: CPU $cpu % >= $MaxCpu % on $Tries looks; top: $(TopCpu)" }
$before = $cpu
$smiBefore = Smi
$plist = @($ProbeArgs -split "\s+" | Where-Object { $_ }) + @("--seconds", "$Seconds", "--volume", "0")
$out = "$log.out"; $err = "$log.err"
Add-Content $log ("run: $bin " + ($plist -join " "))
$p = Start-Process -FilePath $bin -ArgumentList $plist -WorkingDirectory "C:\yt-coach" -NoNewWindow -PassThru `
  -RedirectStandardOutput $out -RedirectStandardError $err
$null = $p.Handle  # keeps ExitCode readable after exit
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
$smiAfter = Smi
Add-Content $log "probe exit $code; priority $prio; CPU before $before %, after $after %; nvidia-smi before $smiBefore, after $smiAfter"
$sum = Get-Content $out | Select-String -CaseSensitive -Pattern '^(mode|stream|window|ticks|p50|p95|p99|max|dropouts|missed beats|allocations|frees|dropped beats|callback heap|model load|generations|ask turns|advice checks|check ms|RESULT)'
$sum | ForEach-Object { $_.Line }
Get-Content $err | Select-String -Pattern 'offloaded|using device|ggml_vulkan: [0-9]|advice checks from|panick|error|Error' | Select-Object -Last 8 | ForEach-Object { "stderr: " + $_.Line }
if ($code -gt 4 -or $code -lt 0) { $code = 1 }
Done $code "probe exit $code; priority $prio; CPU before $before %, after $after %; GPU mem MiB,util % before $smiBefore, after $smiAfter"
