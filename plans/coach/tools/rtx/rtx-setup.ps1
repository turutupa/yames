<#
  One-off set-up steps for the coach's own clone on the RTX (leg rtx3). Started by rtx-job.sh (WSL)
  through jobq; hidden, BelowNormal. Writes only under C:\yt-coach\ (and, for owner-undo, exactly the
  refs and the worktree registration named below in the owner's repository).
    -Step look         read-only: bun / npm / node, how the owner's tree was installed, disk, git config
    -Step owner-look   read-only snapshot of the owner's repository (git --no-optional-locks, so not even
                       the index's stat cache is refreshed): status, branches, worktrees, refs/remotes/dgx
    -Step clone        C:\yt-coach\repo: clone --no-hardlinks --no-checkout of the owner's repository, then
                       its refs/remotes/dgx/* (the thin bundles' base), origin removed, detached checkout of
                       refs/remotes/dgx/coach. Reads the owner's repository, writes nothing there.
    -Step eol          the clone keeps LF (core.autocrlf false, core.eol lf) and rewrites its tracked files
    -Step owner-undo   in the owner's repository: `git worktree remove C:\yt-coach\wt` (refused unless that
                       tree is clean) and `git update-ref -d refs/remotes/dgx/coach` (-CoachRefs). Nothing
                       else: refs/remotes/dgx/win-mmcss and C:/yt-mmcss/wt are not the coach's.
    -Step npm-install  npm install --no-save --no-package-lock in C:\yt-coach\repo (cache and temp under
                       C:\yt-coach\); nothing global
    -Step pw-install   Playwright's headless Chromium into PLAYWRIGHT_BROWSERS_PATH=C:\yt-coach\pw
    -Step versions     the resolved versions of the packages the gates depend on
  Log: C:\yt-coach\logs\gates\setup-<step>.log; the output's last line is PASS/FAIL with the minutes.
#>
param(
  [Parameter(Mandatory = $true)][ValidateSet("look", "owner-look", "clone", "eol", "procs", "procs-stop", "owner-undo", "npm-install", "pw-install", "versions")][string]$Step,
  [string]$Owner = "C:\Users\delgado\src\yames",
  [string]$Repo = "C:\yt-coach\repo",
  [string]$OldWt = "C:\yt-coach\wt",
  [string]$CoachRefs = "refs/remotes/dgx/coach"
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
$log = Join-Path $logs "setup-$Step.log"
Set-Content -Path $log -Value ("[{0:HH:mm:ss}] setup {1}" -f (Get-Date), $Step)
$t0 = Get-Date
function Done($ok, $m) {
  $mins = [Math]::Round(((Get-Date) - $t0).TotalMinutes, 1)
  $line = if ($ok) { "PASS setup-$Step ($m; $mins min)" } else { "FAIL setup-$Step ($m; $mins min)" }
  Add-Content -Path $log -Value $line
  Write-Output $line
  exit ([int](-not $ok))
}
function Say($s) { Add-Content -Path $log -Value $s; Write-Output $s }
# Printed straight to the console, so it never becomes part of a function's return value.
function Note($s) { Add-Content -Path $log -Value $s; [Console]::Out.WriteLine($s) }
# A native command, its output to the log and to the job's output; returns the exit code only.
function Run($cmdline) {
  Note ("[{0:HH:mm:ss}] {1}" -f (Get-Date), $cmdline)
  $out = cmd /c "$cmdline 2>&1"
  $code = $LASTEXITCODE
  foreach ($l in $out) { Note "  $l" }
  return $code
}
# Read-only git in the owner's repository: never takes the optional index lock.
function OwnerGit($argline) { return (cmd /c "git --no-optional-locks -C `"$Owner`" $argline 2>&1") }

if (-not (Get-Command git -ErrorAction SilentlyContinue)) { Done $false "git is not on PATH" }

switch ($Step) {
  "look" {
    foreach ($t in "node", "npm", "npx", "bun", "pnpm", "yarn", "git") {
      $c = Get-Command $t -ErrorAction SilentlyContinue
      Say ("{0}: {1}" -f $t, $(if ($c) { $c.Source } else { "none" }))
    }
    Say ("bun in profile: " + (Test-Path "$env:USERPROFILE\.bun\bin\bun.exe"))
    Say ("node " + (cmd /c "node --version 2>&1") + " arch " + (cmd /c "node -p process.arch 2>&1"))
    Say ("npm " + (cmd /c "npm --version 2>&1") + " registry " + (cmd /c "npm config get registry 2>&1"))
    Say ("git " + (cmd /c "git --version 2>&1") + "; core.autocrlf=" + (cmd /c "git config --global --get core.autocrlf 2>&1") + "; core.longpaths=" + (cmd /c "git config --global --get core.longpaths 2>&1"))
    $nm = Join-Path $Owner "node_modules"
    Say ("owner's node_modules: " + (Test-Path $nm))
    foreach ($f in "node_modules\.package-lock.json", "node_modules\.bun", "node_modules\.yarn-integrity", "node_modules\.modules.yaml", "package-lock.json", "bun.lock", "bun.lockb") {
      $p = Join-Path $Owner $f
      if (Test-Path $p) { Say ("  {0}: yes, {1:yyyy-MM-dd HH:mm}" -f $f, (Get-Item $p -Force).LastWriteTime) } else { Say "  ${f}: no" }
    }
    foreach ($pkg in "typescript", "vite", "vitest", "@playwright\test", "react", "happy-dom") {
      $pj = Join-Path $nm "$pkg\package.json"
      if (Test-Path $pj) { Say ("  owner's {0} {1}" -f $pkg, (Get-Content $pj -Raw | ConvertFrom-Json).version) }
    }
    Say ("owner's repo objects: " + ((OwnerGit "count-objects -vH") -join " | "))
    Say ("owner's HEAD: " + ((OwnerGit "rev-parse --abbrev-ref HEAD") -join " "))
    Say ("C:\yt-coach: " + ((Get-ChildItem C:\yt-coach -Name) -join ", "))
    Say ("C:\yt-coach\wt HEAD " + (cmd /c "git -C C:\yt-coach\wt rev-parse HEAD 2>&1") + "; tracked changes: " + ((cmd /c "git --no-optional-locks -C C:\yt-coach\wt status --porcelain --untracked-files=no 2>&1") -join " | "))
    Say ("C:\yt-coach\repo exists: " + (Test-Path $Repo))
    Say ("ms-playwright in profile: " + (Test-Path "$env:LOCALAPPDATA\ms-playwright") + "; C:\yt-coach\pw: " + (Test-Path "C:\yt-coach\pw"))
    $d = Get-PSDrive C
    Say ("C: free GB " + [int]($d.Free / 1GB))
    Say ("free RAM MB: " + [int]((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory / 1024))
    Done $true "read-only look"
  }
  "owner-look" {
    Say "== git status --short | head"
    OwnerGit "status --short" | Select-Object -First 10 | ForEach-Object { Say $_ }
    Say "== git branch -vv"
    OwnerGit "branch -vv" | ForEach-Object { Say $_ }
    Say "== git worktree list"
    OwnerGit "worktree list" | ForEach-Object { Say $_ }
    Say "== git for-each-ref refs/remotes/dgx"
    OwnerGit "for-each-ref refs/remotes/dgx" | ForEach-Object { Say $_ }
    Say "== HEAD"
    OwnerGit "rev-parse HEAD" | ForEach-Object { Say $_ }
    OwnerGit "symbolic-ref -q HEAD" | ForEach-Object { Say $_ }
    Done $true "read-only snapshot of $Owner"
  }
  "clone" {
    if (Test-Path (Join-Path $Repo ".git")) {
      Say "$Repo is already a repository; not cloned again"
    } else {
      if (Run "git clone --no-hardlinks --no-checkout `"$Owner`" `"$Repo`"") { Done $false "git clone" }
    }
    if (Run "git -C `"$Repo`" config core.longpaths true") { Done $false "config core.longpaths" }
    # LF as on the DGX (see the eol step): set before the first checkout below
    if (Run "git -C `"$Repo`" config core.autocrlf false") { Done $false "config core.autocrlf" }
    if (Run "git -C `"$Repo`" config core.eol lf") { Done $false "config core.eol" }
    if (Run "git -C `"$Repo`" fetch --no-tags `"$Owner`" +refs/remotes/dgx/*:refs/remotes/dgx/*") { Done $false "fetch of refs/remotes/dgx/* from the owner's repository" }
    $remotes = (cmd /c "git -C `"$Repo`" remote 2>&1") -join " "
    if ($remotes -match "origin") { if (Run "git -C `"$Repo`" remote remove origin") { Done $false "remote remove origin" } }
    $head = (cmd /c "git -C `"$Repo`" rev-parse -q --verify HEAD 2>&1") -join ""
    if (-not (Test-Path (Join-Path $Repo "package.json"))) {
      if (Run "git -C `"$Repo`" checkout --detach refs/remotes/dgx/coach") { Done $false "checkout of refs/remotes/dgx/coach" }
    }
    Run "git -C `"$Repo`" count-objects -vH" | Out-Null
    Run "git -C `"$Repo`" for-each-ref --format=`"%(objectname:short) %(refname)`"" | Out-Null
    $alt = Join-Path $Repo ".git\objects\info\alternates"
    if (Test-Path $alt) { Done $false "the clone has an alternates file: it would borrow the owner's objects" }
    $head = (cmd /c "git -C `"$Repo`" rev-parse HEAD 2>&1") -join ""
    $tracked = (cmd /c "git -C `"$Repo`" status --porcelain --untracked-files=no 2>&1") -join " | "
    Say "tracked changes after checkout: [$tracked]"
    Done $true "HEAD $head"
  }
  "owner-undo" {
    # 1. the worktree registration, only if that tree is clean (tracked and untracked: git refuses otherwise)
    $wts = (OwnerGit "worktree list --porcelain") -join "`n"
    if ($wts -match [regex]::Escape("worktree C:/yt-coach/wt")) {
      $dirty = (cmd /c "git --no-optional-locks -C `"$OldWt`" status --porcelain --untracked-files=no 2>&1") -join " | "
      if ($dirty.Trim()) { Done $false "C:\yt-coach\wt has changes to tracked files: [$dirty]; nothing removed" }
      $untracked = (cmd /c "git --no-optional-locks -C `"$OldWt`" status --porcelain 2>&1") -join " | "
      Say "C:\yt-coach\wt untracked (git worktree remove refuses these without --force, which is not used): [$untracked]"
      if (Run "git -C `"$Owner`" worktree remove `"$OldWt`"") { Done $false "git worktree remove refused; nothing else done" }
    } else {
      Say "no worktree C:/yt-coach/wt registered (already removed?)"
    }
    # 2. the coach's own ref only. refs/remotes/dgx/win-mmcss (with its worktree C:/yt-mmcss/wt) was
    #    found there too on 2026-11-21; it is not the coach's (rtx1.md never made it) and is left alone.
    foreach ($r in $CoachRefs -split ",") {
      $r = $r.Trim()
      if (-not $r.StartsWith("refs/remotes/dgx/")) { Done $false "refusing a ref outside refs/remotes/dgx: $r" }
      $exists = (OwnerGit "rev-parse --verify --quiet $r") -join ""
      if (-not $exists) { Say "${r}: not there"; continue }
      if (Run "git -C `"$Owner`" update-ref -d $r $exists") { Done $false "update-ref -d $r" }
    }
    $left = (OwnerGit "for-each-ref refs/remotes/dgx") -join " | "
    Say "refs/remotes/dgx now: [$left]"
    Done $true "worktree registration C:/yt-coach/wt and $CoachRefs removed"
  }
  { $_ -in "procs", "procs-stop" } {
    # A cancelled RTX job ends its WSL side; the Windows processes it started (powershell, node, cargo)
    # may outlive it. List every process whose command line names C:\yt-coach; procs-stop ends those
    # (by PID, the coach's own only), never anything else.
    $all = Get-CimInstance Win32_Process
    $mine = @($all | Where-Object { $_.CommandLine -and $_.CommandLine -match 'yt-coach' -and $_.ProcessId -ne $PID })
    # and their descendants (vitest's main node.exe names only relative paths)
    do {
      $ids = @($mine | ForEach-Object { $_.ProcessId })
      $kids = @($all | Where-Object { $ids -contains $_.ParentProcessId -and $ids -notcontains $_.ProcessId -and $_.ProcessId -ne $PID })
      $mine += $kids
    } while ($kids.Count -gt 0)
    foreach ($p in $mine) {
      $cl = $p.CommandLine; if ($cl.Length -gt 160) { $cl = $cl.Substring(0, 160) }
      Say ("{0} {1} parent {2} started {3}: {4}" -f $p.ProcessId, $p.Name, $p.ParentProcessId, $p.CreationDate, $cl)
    }
    if ($Step -eq "procs-stop") {
      foreach ($p in $mine) {
        if ($p.Name -in "node.exe", "esbuild.exe", "cmd.exe", "chrome-headless-shell.exe", "cargo.exe", "rustc.exe") {
          # never this job's own chain: only processes older than this job
          if ($p.CreationDate -lt $t0.AddSeconds(-30)) { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue; Say "stopped $($p.ProcessId) $($p.Name)" }
        }
      }
    }
    Done $true ("{0} processes name C:\yt-coach" -f @($mine).Count)
  }
  "eol" {
    # Git for Windows' system config has core.autocrlf=true: the clone's checkout then has CRLF, and the
    # vitest files that compare a checked-in file byte for byte (or by hash) with what the code generates
    # fail on that alone (20 of them, 2026-11-21). The DGX and the repository's blobs are LF: the clone is
    # set to keep them, and every tracked file is written again from the index. Refused on tracked changes.
    Set-Location $Repo
    $dirty = (cmd /c "git status --porcelain --untracked-files=no 2>&1") -join " | "
    if ($dirty.Trim()) {
      # A vitest run on a CRLF checkout rewrites three snapshot files' line endings and nothing else
      # (AGENTS.md says the same of the owner's laptop). Only that kind of change is written over.
      cmd /c "git diff --ignore-cr-at-eol --quiet 2>&1" | Out-Null
      if ($LASTEXITCODE -ne 0) { Done $false "tracked changes in ${Repo} beyond line endings: [$dirty]; nothing done" }
      Say "tracked changes that are line endings only (a vitest run's snapshots): [$dirty]"
    }
    Run "git ls-files --eol package.json src/coach/ask/grammar.test.ts" | Out-Null
    if (Run "git config core.autocrlf false") { Done $false "config core.autocrlf" }
    if (Run "git config core.eol lf") { Done $false "config core.eol" }
    # checkout-index skips a file whose stat matches the index, even with --force: read-tree first drops
    # the index's stat data (the index = HEAD's tree, which it already was), so every file is written again
    if (Run "git read-tree HEAD") { Done $false "read-tree HEAD" }
    if (Run "git checkout-index --all --force -u") { Done $false "checkout-index" }
    Run "git ls-files --eol package.json src/coach/ask/grammar.test.ts" | Out-Null
    $dirty = (cmd /c "git status --porcelain --untracked-files=no 2>&1") -join " | "
    Say "tracked changes after: [$dirty]"
    Done (-not $dirty.Trim()) "LF checkout"
  }
  "npm-install" {
    if (-not (Test-Path (Join-Path $Repo "package.json"))) { Done $false "no package.json in $Repo" }
    Set-Location $Repo
    # bun is not on the RTX and bun.lock's URLs are a registry it cannot reach. The owner's tree was
    # installed by npm from an (untracked, gitignored) package-lock.json whose versions equal the DGX's:
    # a copy of it, read only, makes `npm ci` reproduce them. If npm ci refuses it (package.json moved
    # on), the fallback is the brief's `npm install --no-save --no-package-lock`, and the log says so.
    $ownerLock = Join-Path $Owner "package-lock.json"
    $lock = Join-Path $Repo "package-lock.json"
    if ((Test-Path $ownerLock) -and -not (Test-Path $lock)) {
      Copy-Item $ownerLock $lock
      Say ("copied the owner's package-lock.json (read only), sha256 " + (Get-FileHash $lock -Algorithm SHA256).Hash)
    }
    $code = 1
    if (Test-Path $lock) {
      $code = Run "npm ci --no-audit --no-fund --loglevel=warn"
      if ($code -eq 0) { Done $true "npm ci with the owner's lockfile, exit 0" }
      Say "npm ci exit ${code}: falling back to npm install --no-save --no-package-lock"
      Move-Item -Force $lock (Join-Path $tmp "package-lock.refused.json")
    }
    $code = Run "npm install --no-save --no-package-lock --no-audit --no-fund --loglevel=warn"
    Done ($code -eq 0) "npm install --no-save --no-package-lock, exit $code"
  }
  "pw-install" {
    Set-Location $Repo
    $cli = Join-Path $Repo "node_modules\@playwright\test\cli.js"
    if (-not (Test-Path $cli)) { Done $false "no node_modules\@playwright\test (run npm-install first)" }
    $code = Run "node `"$cli`" install --only-shell chromium"
    Say ("C:\yt-coach\pw: " + ((Get-ChildItem "C:\yt-coach\pw" -Name -ErrorAction SilentlyContinue) -join ", "))
    Done ($code -eq 0) "exit $code"
  }
  "versions" {
    foreach ($pkg in "typescript", "vite", "vitest", "@playwright\test", "playwright-core", "react", "react-dom", "happy-dom", "esbuild", "rollup", "@vitejs\plugin-react", "@testing-library\react") {
      $pj = Join-Path $Repo "node_modules\$pkg\package.json"
      $v = if (Test-Path $pj) { (Get-Content $pj -Raw | ConvertFrom-Json).version } else { "missing" }
      Say ("{0} {1}" -f ($pkg -replace "\\", "/"), $v)
    }
    Say ("node " + (cmd /c "node --version 2>&1") + "; npm " + (cmd /c "npm --version 2>&1"))
    Done $true "versions"
  }
}
