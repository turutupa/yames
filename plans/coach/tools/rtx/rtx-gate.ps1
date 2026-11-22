<#
  One gate of the coach build in C:\yt-coach\repo (the coach's own clone), on the RTX (Windows 11
  ARM64). Started by rtx-job.sh (WSL) through jobq; hidden, BelowNormal.
    -Step check        read-only: tools, versions, HEAD, node_modules, browsers
    -Step tsc          tsc --noEmit
    -Step vitest       vitest run (the whole suite, 6 workers)
    -Step build        npm run build (tsc + vite build)
    -Step paths-check  npm run paths -- check
    -Step layout       Playwright, headless Chromium from C:\yt-coach\pw, 2 workers. -Extra: spec names
                       ("ask" = tests/layout/ask.spec.ts) and/or "--shard i/n"; none = the whole suite
    -Step rust-lib     node scripts\rust-test.mjs --lib --no-default-features (= npm run test:rust, the Windows way)
  -Sha: the commit the job was given. If HEAD is not it, it is checked out (detached) when the clone has
  it and no changes to tracked files; otherwise the gate refuses (run a sync first).
  Log: C:\yt-coach\logs\gates\<step>-<sha8>[-<time>].log; the output's last line is PASS/FAIL with the minutes.
  Temp, npm's cache and the browsers live under C:\yt-coach\ (nothing in the profile).
  Toolchain set-up for Rust copied from the relay's yames-coach-test.ps1 (vcvarsarm64, clang-cl,
  LLVM's libclang, Ninja, CARGO_TARGET_DIR=C:\yt-coach\target).
#>
param(
  [Parameter(Mandatory = $true)][ValidateSet("check", "tsc", "vitest", "build", "paths-check", "layout", "rust-lib")][string]$Step,
  [string]$Sha = "",
  [string]$Extra = "",
  [string]$Wt = "C:\yt-coach\repo",
  [string]$LlvmBin = "C:\Program Files\LLVM\bin"
)
$ErrorActionPreference = "Continue"
try { (Get-Process -Id $PID).PriorityClass = "BelowNormal" } catch {}
$env:PATH = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
$logs = "C:\yt-coach\logs\gates"
$tmp = "C:\yt-coach\tmp"
New-Item -ItemType Directory -Force -Path $logs, $tmp | Out-Null
$env:TEMP = $tmp; $env:TMP = $tmp
$env:npm_config_cache = "C:\yt-coach\npm-cache"
$env:PLAYWRIGHT_BROWSERS_PATH = "C:\yt-coach\pw"
# plain logs: vitest's summary lines carry colour codes otherwise, and the PASS/FAIL line could not quote them
$env:NO_COLOR = "1"; $env:FORCE_COLOR = "0"
Set-Location $Wt
$t0 = Get-Date
$moved = ""
if ($Sha) {
  $head = (cmd /c "git rev-parse HEAD 2>&1").Trim()
  if (-not $head.StartsWith($Sha)) {
    # git.exe directly, as rtx-probe.ps1 does: through `cmd /c` PowerShell 5.1 dropped the inner
    # quotes and cmd then ate `^` as its escape, so this came back empty and no gate ever moved HEAD.
    $full = "$(& git.exe rev-parse --verify --quiet "$Sha^{commit}" 2>$null)".Trim()
    $dirty = (cmd /c "git status --porcelain --untracked-files=no 2>&1") -join " | "
    if ($full -and -not $dirty.Trim()) {
      cmd /c "git checkout --quiet --detach $full 2>&1" | Out-Null
      $moved = " (checked out from $($head.Substring(0, [Math]::Min(8, $head.Length))))"
    }
  }
}
$head = (cmd /c "git rev-parse HEAD 2>&1").Trim()
$suffix = if ($Step -eq "layout") { "-{0:HHmmss}" -f (Get-Date) } else { "" }
$log = Join-Path $logs ("{0}-{1}{2}.log" -f $Step, $head.Substring(0, [Math]::Min(8, $head.Length)), $suffix)
function Done($ok, $m) {
  $mins = [Math]::Round(((Get-Date) - $t0).TotalMinutes, 1)
  $line = if ($ok) { "PASS $Step $head ($m; $mins min)" } else { "FAIL $Step $head ($m; $mins min)" }
  Add-Content -Path $log -Value $line
  Write-Output $line
  exit ([int](-not $ok))
}
function Run($cmdline) {
  Add-Content -Path $log -Value ("[{0:HH:mm:ss}] {1}" -f (Get-Date), $cmdline)
  cmd /c "$cmdline >> `"$log`" 2>&1"
  return $LASTEXITCODE
}
function Grep($pattern, $n) {
  Select-String -CaseSensitive -Path $log -Pattern $pattern | Select-Object -Last $n | ForEach-Object { $_.Line }
}
Set-Content -Path $log -Value ("[{0:HH:mm:ss}] {1} {2} at {3}{4} in {5}" -f (Get-Date), $Step, $Extra, $head, $moved, $Wt)
if ($Sha -and -not $head.StartsWith($Sha)) { Done $false "HEAD is not $Sha and it cannot be checked out here; run sync first" }

$nm = Join-Path $Wt "node_modules"
if ($Step -in "tsc", "vitest", "build", "paths-check", "layout") {
  if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Done $false "node is not on PATH" }
  if (-not (Test-Path $nm)) { Done $false "no node_modules in $Wt (rtx-setup.ps1 npm-install)" }
}

switch ($Step) {
  "check" {
    Write-Output "arch $env:PROCESSOR_ARCHITECTURE  HEAD $head"
    Write-Output ("tracked changes: " + ((cmd /c "git status --porcelain --untracked-files=no 2>&1") -join " | "))
    foreach ($t in "git", "node", "npm", "cargo", "rustc", "rustup", "cmake", "ninja", "clang-cl") {
      $c = Get-Command $t -ErrorAction SilentlyContinue
      Write-Output ("{0}: {1}" -f $t, $(if ($c) { $c.Source } else { "none" }))
    }
    Write-Output ("node " + (cmd /c "node --version 2>&1"))
    Write-Output ("rustup: " + ((cmd /c "rustup toolchain list 2>&1") -join " | "))
    Write-Output ("libclang: " + (Test-Path "$LlvmBin\libclang.dll"))
    Write-Output ("node_modules: " + (Test-Path $nm))
    Write-Output ("VULKAN_SDK (machine/user): " + [Environment]::GetEnvironmentVariable("VULKAN_SDK", "Machine") + " / " + [Environment]::GetEnvironmentVariable("VULKAN_SDK", "User"))
    $pw = $env:PLAYWRIGHT_BROWSERS_PATH
    Write-Output ("playwright browsers ($pw): " + $(if (Test-Path $pw) { (Get-ChildItem $pw -Name) -join ", " } else { "none" }))
    Write-Output ("USERPROFILE=" + $env:USERPROFILE + "  profile=" + [Environment]::GetFolderPath("UserProfile"))
    Write-Output ("free RAM MB: " + [int]((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory / 1024))
    Done $true "read-only look"
  }
  "tsc" {
    $code = Run "node node_modules\typescript\bin\tsc --noEmit"
    Grep "error TS" 20
    Done ($code -eq 0) "exit $code"
  }
  "vitest" {
    $code = Run "node node_modules\vitest\vitest.mjs run --maxWorkers=6"
    Grep "^\s*(Test Files|Tests|Errors|Duration)\s" 4
    Grep "FAIL " 20
    # an "exit 1" with every file and test passing is an unhandled error after
    # teardown: name it and where it came from (pol3b)
    Grep "(Unhandled (Error|Rejection)|^\S*Error: |This error originated in|The latest test that might)" 12
    # a run that rewrote tracked files (snapshots) would make the next sync refuse: say so here
    $after = (cmd /c "git status --porcelain --untracked-files=no 2>&1") -join " | "
    if ($after.Trim()) { Write-Output "tracked files changed by the run: [$after]" }
    Done ($code -eq 0) ("exit $code; " + ((Grep "^\s*Tests\s" 1) -join "").Trim())
  }
  "build" {
    $code = Run "npm run build"
    Grep "error|built in" 20
    Done ($code -eq 0) "exit $code"
  }
  "paths-check" {
    $code = Run "node scripts\paths.mjs check"
    Get-Content $log -Tail 8
    Done ($code -eq 0) "exit $code"
  }
  "layout" {
    if (-not (Test-Path $env:PLAYWRIGHT_BROWSERS_PATH)) { Done $false "no browsers in $env:PLAYWRIGHT_BROWSERS_PATH (rtx-setup.ps1 pw-install)" }
    $files = @(); $opts = @()
    $words = @($Extra -split "\s+" | Where-Object { $_ })
    for ($i = 0; $i -lt $words.Count; $i++) {
      $w = $words[$i]
      if ($w -eq "--shard") { $opts += "--shard=$($words[$i + 1])"; $i++ }
      elseif ($w -like "--*") { $opts += $w }
      elseif ($w -match '^[A-Za-z0-9._-]+$' -and -not $w.EndsWith(".ts")) { $files += "tests/layout/$w.spec.ts" }
      else { $files += $w }
    }
    foreach ($f in $files) { if (-not (Test-Path (Join-Path $Wt $f))) { Done $false "no spec $f" } }
    $code = Run ("node node_modules\@playwright\test\cli.js test " + ($files -join " ") + " " + ($opts -join " ") + " --workers=2 --reporter=list")
    Grep "^\s+\d+ (passed|failed|flaky|skipped|did not run)" 6
    Grep "^\s+\d+\) |Error:" 20
    $sum = ((Grep "^\s+\d+ (passed|failed|flaky)" 3) | ForEach-Object { $_.Trim() }) -join ", "
    Done ($code -eq 0) "exit $code; $sum"
  }
  "rust-lib" {
    $vswhere = "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe"
    if (-not (Test-Path $vswhere)) { Done $false "vswhere.exe not found" }
    $isArm = ($env:PROCESSOR_ARCHITECTURE -eq "ARM64")
    if ($isArm) {
      $vs = & $vswhere -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.ARM64 -property installationPath
      if (-not $vs) { $vs = & $vswhere -latest -products * -property installationPath }
      $vcvars = Join-Path $vs "VC\Auxiliary\Build\vcvarsarm64.bat"
    } else {
      $vs = & $vswhere -latest -products * -property installationPath
      $vcvars = Join-Path $vs "VC\Auxiliary\Build\vcvars64.bat"
    }
    if (-not (Test-Path $vcvars)) { Done $false "vcvars not found under $vs" }
    cmd /c "`"$vcvars`" >nul && set" | ForEach-Object {
      if ($_ -match '^([^=]+)=(.*)$') { Set-Item -Path "env:$($Matches[1])" -Value $Matches[2] }
    }
    if (-not (Test-Path "$LlvmBin\libclang.dll")) { Done $false "libclang.dll not found in $LlvmBin" }
    $env:PATH = "$LlvmBin;$env:PATH"
    $env:LIBCLANG_PATH = $LlvmBin
    $env:CMAKE_GENERATOR = "Ninja"
    $env:CMAKE_POLICY_VERSION_MINIMUM = "3.5"
    $env:CARGO_TARGET_DIR = "C:\yt-coach\target"
    if ($isArm) {
      $link = Get-Command link.exe -All | Where-Object { $_.Source -like '*\VC\Tools\MSVC\*' } |
        Select-Object -First 1 -ExpandProperty Source
      if (-not $link) { Done $false "MSVC link.exe not on PATH after vcvars" }
      $env:CARGO_TARGET_AARCH64_PC_WINDOWS_MSVC_LINKER = $link
      $env:CC_aarch64_pc_windows_msvc = "clang-cl"
      $env:CXX_aarch64_pc_windows_msvc = "clang-cl"
      $env:CXXFLAGS_aarch64_pc_windows_msvc = "/EHsc"
      $toolchains = (cmd /c "rustup toolchain list 2>&1") -join " "
      if ($toolchains -match "stable-aarch64-pc-windows-msvc") { $env:RUSTUP_TOOLCHAIN = "stable-aarch64-pc-windows-msvc" }
    }
    $code = Run "node scripts\rust-test.mjs --lib --no-default-features"
    Grep "^test result|FAILED|panicked|^error" 30
    $res = ((Grep "^test result" 1) -join "").Trim()
    Done ($code -eq 0) "exit $code; $res"
  }
}
