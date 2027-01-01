# Installs OpenEtude for Windows for real, and checks that it runs, updates, stops and uninstalls without losing a profile.
# For a spare Windows computer (GitHub's), never your own:
#     pwsh tests/windows-installer.ps1 -HomeSetup <file> -ClassroomSetup <file> [-Pictures <folder>]
param([string]$HomeSetup, [string]$ClassroomSetup, [string]$Pictures = "")
$ErrorActionPreference = "Stop"; $ProgressPreference = "SilentlyContinue"
$script:checks = 0; $script:failures = 0
function Ok($good, $what) { $script:checks++; if (-not $good) { $script:failures++; Write-Host "  FAIL $what" } }
function Ask($port, $path, $body = $null) {
  try {
    $o = @{ Uri = "http://localhost:$port$path"; TimeoutSec = 10; Headers = @{ "X-Music-Tutor" = "1" }; NoProxy = $true }
    if ($null -ne $body) { $o.Method = "Post"; $o.ContentType = "application/json"; $o.Body = ($body | ConvertTo-Json -Depth 6 -Compress) }
    Invoke-RestMethod @o
  } catch { $null }
}
function Until([scriptblock]$f, $secs) { $end = (Get-Date).AddSeconds($secs); do { $v = & $f; if ($v) { return $v }; Start-Sleep -Milliseconds 300 } while ((Get-Date) -lt $end); return $null }
function Run($file, $words) { $p = Start-Process -FilePath $file -ArgumentList $words -PassThru; if (-not $p.WaitForExit(240000)) { $p.Kill(); return 999 }; return $p.ExitCode }
function Ours($folder) { @(Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($folder, "OrdinalIgnoreCase") }) }
function Picture($name) {
  if (-not $Pictures) { return }
  try {
    Add-Type -AssemblyName System.Windows.Forms, System.Drawing
    New-Item -ItemType Directory -Force $Pictures | Out-Null
    $b = [System.Windows.Forms.SystemInformation]::VirtualScreen; $i = New-Object System.Drawing.Bitmap $b.Width, $b.Height; $g = [System.Drawing.Graphics]::FromImage($i)
    $g.CopyFromScreen($b.Left, $b.Top, 0, 0, $i.Size); $i.Save((Join-Path $Pictures "$name.png")); $g.Dispose(); $i.Dispose()
  } catch { Write-Host "  (no picture of $name`: $($_.Exception.Message))" }
}
# Updating and uninstalling delete the folders "app" and "python", so a folder where somebody else has one of those is left alone.
function Refused($setup, $key) {
  $other = "$env:SystemDrive\Somebody else's tools"; foreach ($n in "app", "python") {
    New-Item -ItemType Directory -Force "$other\$n" | Out-Null; Set-Content "$other\$n\mine.txt" "mine"
    $code = Run $setup "/S /D=$other"; Ok ($code -eq 4 -and (Test-Path "$other\$n\mine.txt") -and @(Get-ChildItem $other -Recurse -File).Count -eq 1 -and -not (Test-Path $key)) "a folder with somebody else's `"$n`" in it is refused (code $code) and left alone"
    Remove-Item -Recurse -Force $other
  }
}
function Item($link) { $s = (New-Object -ComObject WScript.Shell).CreateShortcut($link); @{ To = $s.TargetPath; With = $s.Arguments; In = $s.WorkingDirectory } }

function Test-HomeApp {
  Write-Host "OpenEtude Home"
  $dir = "$env:LOCALAPPDATA\Programs\OpenEtude Home"; $data = "$env:LOCALAPPDATA\OpenEtude Home"; $menu = [Environment]::GetFolderPath("Programs") + "\OpenEtude Home"; $icon = [Environment]::GetFolderPath("Desktop") + "\OpenEtude Home.lnk"
  $key = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\OpenEtudeHome"; $py = "$dir\python\python.exe"; $run = "$dir\openetude-home.py"
  if ($Pictures) {                                     # the pages, as somebody sees them
    $p = Start-Process $HomeSetup -PassThru; Start-Sleep 5; Picture "home-1-welcome"
    foreach ($n in "2-license") { [System.Windows.Forms.SendKeys]::SendWait("{ENTER}"); Start-Sleep 2; Picture "home-$n" }
    [System.Windows.Forms.SendKeys]::SendWait("%a"); Start-Sleep 1; [System.Windows.Forms.SendKeys]::SendWait("{ENTER}"); Start-Sleep 2; Picture "home-3-who"      # (not ticked: for one person)
    [System.Windows.Forms.SendKeys]::SendWait("{ENTER}"); Start-Sleep 2; Picture "home-3b-remote"      # (not ticked, and it stays so)
    [System.Windows.Forms.SendKeys]::SendWait("{ENTER}"); Start-Sleep 25; Picture "home-4-finished"
    if (-not $p.HasExited) { Stop-Process -Id $p.Id -Force }
  }
  Refused $HomeSetup $key
  New-Item -ItemType Directory -Force "$dir\python" | Out-Null; Set-Content "$dir\openetude-home.py" ""; Set-Content "$dir\python\half.txt" ""      # (an installation that was cut off)
  Ok ((Run $HomeSetup "/S") -eq 0 -and -not (Test-Path "$dir\python\half.txt")) "the installer runs without questions, also after one that was cut off"
  Ok ((Test-Path "$dir\app\server.py") -and (Test-Path $py) -and (Test-Path "$dir\app\LICENSE") -and -not (Test-Path "$dir\app\editions\classroom")) "the home app and its Python are there"
  Ok ((Get-ItemProperty $key).DisplayName -eq "OpenEtude Home" -and (Get-ItemProperty $key).DisplayVersion -match '^\d+\.\d+') "Settings > Apps lists it: $((Get-ItemProperty $key).DisplayVersion)"
  foreach ($n in "OpenEtude Home", "Phones, backups and settings", "Stop OpenEtude Home", "Reset the admin password", "Home guide", "Uninstall OpenEtude Home") { Ok (Test-Path "$menu\$n.lnk") "the Start menu has $n" }
  $i = Item $icon; Ok ((Test-Path $icon) -and $i.To -eq "$dir\python\pythonw.exe" -and $i.With -eq "`"$run`" open" -and $i.In -eq $dir) "the desktop icon opens it: $($i.To) $($i.With) in $($i.In)"

  $t = Get-Date; Start-Process $icon
  $store = Until { Ask 8790 "/api/store" } 60; Ok ($store.mode -eq "home") "double-clicking the icon starts OpenEtude"; Write-Host ("  (it answered after {0:n1} s)" -f ((Get-Date) - $t).TotalSeconds)
  $s = Ask 8798 "/api/status"; Ok ($s.host.python -eq (& $py -c "import sys; print(sys.version.split()[0])") -and $s.data.folder -eq $data -and $s.release) "with its own Python $($s.host.python), profiles in $($s.data.folder), release $($s.release)"
  Ok (-not (Ours $dir | ForEach-Object { Get-Process -Id $_.ProcessId } | Where-Object { $_.MainWindowHandle -ne 0 })) "no black window stays open"
  Ok (-not $s.config.remote -and -not $s.access.remote -and -not (Test-Path "$data\cloudflared")) "nobody chose remote connectivity: no address on the internet, and nothing was fetched for it"
  Ok ($store.session.one -eq "ask") "installed without questions, the first page asks for how many people it is: $($store.session.one)"
  Start-Sleep 12; Picture "home-5-running"
  Ok ($null -ne (Ask 8790 "/api/join" @{ first = "Ada"; username = "ada"; password = "ada-secret" })) "somebody makes a profile"
  $lan = Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $_.LocalPort -in 8790, 8791, 8798 }; Ok (-not ($lan | Where-Object { $_.LocalAddress -notin "127.0.0.1", "::1" })) "only this computer can reach it: $($lan.LocalAddress -join ', ')"

  # a tablet on the home network, switched on in the control panel. An ordinary PC has no openssl, so this computer's are put aside meanwhile.
  $ssl = @(@(Get-Command openssl -All -ErrorAction SilentlyContinue | ForEach-Object Source) + "C:\Program Files\Git\usr\bin\openssl.exe" + "C:\Program Files\OpenSSL-Win64\bin\openssl.exe" | Where-Object { $_ -and (Test-Path $_) } | Select-Object -Unique)
  $ssl | ForEach-Object { Rename-Item $_ "openssl.aside" }
  try {
    $s = Ask 8798 "/api/config" @{ lan = $true }; $at = Until { (Ask 8798 "/api/status").access.lan } 20; $page = try { Invoke-WebRequest "$at" -SkipCertificateCheck -NoProxy -TimeoutSec 10 } catch { $null }
    Ok ($page.StatusCode -eq 200 -and $page.Content -match "<title>OpenEtude") "a tablet on the home network gets the page at $at"
    Ok ((Get-Content "$data\lan-key.pem" -TotalCount 1) -match "BEGIN EC PRIVATE KEY") "with a certificate that OpenEtude made itself, without openssl"
  } finally { $ssl | ForEach-Object { Rename-Item (Join-Path (Split-Path $_) "openssl.aside") "openssl.exe" } }
  Ask 8798 "/api/config" @{ lan = $false } | Out-Null

  # an update while it runs
  Remove-Item $icon; Ok ((Run $HomeSetup "/S") -eq 0) "an update installs over a running copy"
  Ok (-not (Ours $dir) -and $null -eq (Ask 8790 "/api/store")) "the old copy was ended first"; Ok (-not (Test-Path $icon)) "a desktop icon that somebody removed stays away"
  $said = & $py $run start | ConvertFrom-Json; Ok ($said.url -eq "http://localhost:8790/") "the new one starts: $($said.url)"
  Ok ($null -ne (Ask 8790 "/api/login" @{ username = "ada"; password = "ada-secret" })) "and the profile is still there"

  # stopping it from the Start menu
  Start-Process "$menu\Stop OpenEtude Home.lnk"; $w = Until { Get-Process pythonw -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle -eq "OpenEtude Home" } } 30; Ok $w "the Start menu's Stop says that it has stopped"; Picture "home-6-stopped"
  Ok ($null -eq (Ask 8790 "/api/store")) "and it has"; if ($w) { $w | Stop-Process -Force }; Ok (Until { -not (Ours $dir) } 10) "nothing is left running"

  & $py $run start | Out-Null; Start-Process "$dir\Uninstall.exe" "/S"; Ok (Until { -not (Test-Path $key) -and -not (Test-Path $dir) } 60) "uninstalling a running copy removes the program: $(if (Test-Path $dir) { (Get-ChildItem $dir -Recurse -File | Select-Object -First 5 -ExpandProperty FullName) -join ', ' })"
  Ok (-not (Test-Path $menu) -and (Test-Path "$data\profiles.json")) "and its Start-menu items, but no profile"
  Remove-Item -Recurse -Force $data

  # With remote connectivity. A stand-in plays Cloudflare's program: OpenEtude finds it like one that somebody has installed (it takes no MUSIC_TUTOR_ settings
  # from outside). Nothing here may be opened to the internet, so until the end this computer also takes itself for the place that gives out the addresses:
  # not even the real program would get one.
  $play = "$env:TEMP\cloudflared-stand-in"; New-Item -ItemType Directory -Force $play | Out-Null; $path = $env:PATH; $names = "$env:SystemRoot\System32\drivers\etc\hosts"; $known = Get-Content $names -Raw
  Set-Content "$play\cloudflared.cmd" "@echo off`r`necho INF ^|  https://made-up-words-7.trycloudflare.com  ^|`r`nping -n 900 127.0.0.1 >nul"
  function Playing { @(Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match "cloudflared.*tunnel|ping.* -n 900 " }) }
  try {
    Add-Content $names "`r`n127.0.0.1 api.trycloudflare.com`r`n::1 api.trycloudflare.com"; $env:PATH = "$play;$path"
    if ([System.Net.Dns]::GetHostAddresses("api.trycloudflare.com") | Where-Object { -not [System.Net.IPAddress]::IsLoopback($_) }) { throw "Cloudflare can still be reached from here, so remote connectivity isn't tried." }
    Ok ((Run $HomeSetup "/S /MULTI") -eq 0 -and (Get-Content "$data\server-config.json" -Raw | ConvertFrom-Json).people -eq "several") "for several people, without questions"
    Start-Process "$dir\Uninstall.exe" "/S"; Ok (Until { -not (Test-Path $key) -and -not (Test-Path $dir) } 60) "and away with it"; if (Test-Path $data) { Remove-Item -Recurse -Force $data }
    Ok ((Run $HomeSetup "/S /AWAY") -eq 0) "the installer runs without questions with remote connectivity, too"
    $s = Until { $x = Ask 8798 "/api/status"; if ($x.access.remote) { $x } } 60; Ok ($s.config.remote -and $s.access.remote -eq "https://made-up-words-7.trycloudflare.com/") "OpenEtude runs, and the control panel shows the address: $($s.access.remote) $($s.access.trouble)"
    Ok ((Get-Content "$data\remote-address.txt" -TotalCount 1) -eq "https://made-up-words-7.trycloudflare.com") "the installer finds it where it reads it for its last page"
    Ok ((Playing) -and -not (Test-Path "$data\cloudflared")) "it takes the Cloudflare program that is on the computer already, and fetches none"
    Ok ((Run $HomeSetup "/S") -eq 0) "an update that doesn't mention it"; & $py $run start | Out-Null
    $s = Until { $x = Ask 8798 "/api/status"; if ($x.access.remote) { $x } } 60; Ok $s.config.remote "keeps what was chosen"
    $n = @(Playing | Where-Object Name -eq "PING.EXE").Count; Ok ($n -eq 1) "and Cloudflare's program runs once, not twice: $n"
    $s = Ask 8798 "/api/config" @{ remote = $false }; Ok (Until { $x = Ask 8798 "/api/status"; $x.server.answering -and -not $x.config.remote -and -not $x.access.remote } 30) "and it can be switched off in the control panel"
    Ok (Until { -not (Playing) } 15) "which ends Cloudflare's program, too: $((Playing).CommandLine -join ', ')"
    New-Item -ItemType Directory -Force "$data\cloudflared\1" | Out-Null; Set-Content "$data\cloudflared\1\cloudflared.exe" "x"
    Start-Process "$dir\Uninstall.exe" "/S"; Ok (Until { -not (Test-Path $key) -and -not (Test-Path $dir) } 60) "uninstalling works as before"; Ok (-not (Test-Path "$data\cloudflared")) "and takes Cloudflare's program with it"
  } finally {
    $env:PATH = $path; [IO.File]::WriteAllText($names, "$known"); Playing | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    Remove-Item -Recurse -Force $play -ErrorAction SilentlyContinue; if (Test-Path $data) { Remove-Item -Recurse -Force $data }
  }
}

function Test-Classroom {
  Write-Host "OpenEtude Classroom"
  $dir = "$env:ProgramFiles\OpenEtude Classroom"; $data = "$env:ProgramData\OpenEtude Classroom"; $task = "OpenEtude Classroom"; $py = "$dir\python\python.exe"; $key = "HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\OpenEtudeClassroom"
  if ($Pictures) {                                     # every page, then away with it again, so the checks begin on a clean computer
    $p = Start-Process $ClassroomSetup -PassThru; Start-Sleep 5; Picture "classroom-1-welcome"; [System.Windows.Forms.SendKeys]::SendWait("{ENTER}"); Start-Sleep 2; Picture "classroom-2-license"
    [System.Windows.Forms.SendKeys]::SendWait("%a"); Start-Sleep 2; Picture "classroom-3-folder"; [System.Windows.Forms.SendKeys]::SendWait("{ENTER}"); Start-Sleep 2; Picture "classroom-4-who"
    [System.Windows.Forms.SendKeys]::SendWait("%i"); Start-Sleep 25; Picture "classroom-5-finished"; if (-not $p.HasExited) { Stop-Process -Id $p.Id -Force }
    Start-Process "$dir\Uninstall.exe" "/S"; Until { -not (Test-Path $dir) } 60 | Out-Null; Remove-Item -Recurse -Force $data
  }
  Refused $ClassroomSetup $key
  New-Item -ItemType Directory -Force "$dir\python" | Out-Null; Set-Content "$dir\OpenEtude tools.cmd" ""; Set-Content "$dir\python\half.txt" ""      # (an installation that was cut off)
  Ok ((Run $ClassroomSetup "/S") -eq 0 -and -not (Test-Path "$dir\python\half.txt")) "the installer runs without questions, also after one that was cut off"
  $store = Until { Ask 8790 "/api/store" } 60; Ok ($store.mode -eq "classroom") "it runs in the background as the classroom edition"
  $t = Get-ScheduledTask -TaskName $task; Ok ($t.Principal.UserId -in "LOCAL SERVICE", "S-1-5-19" -and $t.State -eq "Running") "as the low-privilege account, from start-up on: $($t.Principal.UserId), $($t.State)"
  $code = (& $py "$dir\app\openetude-tools.py" code --plain); Ok ($code -match '^[0-9A-F]{4}-[0-9A-F]{4}$') "its set-up code can be shown"
  Ok ($null -ne (Ask 8790 "/api/setup" @{ code = $code; admin = @{ username = "head"; password = "head-secret" }; settings = @{ passwords = $true; providers = @() }; roster = "Name,Email,Role,Teacher,Class,Courses,Username,Password`nTess,,teacher,,,,tess,tess-secret" })) "a school can be set up"
  $acl = icacls $data; Ok (($acl -join " ") -notmatch "Everyone|BUILTIN\\Users|Authenticated Users") "other people on the computer can't read its data: $($acl[0])"

  Ok ((Run $ClassroomSetup "/S") -eq 0) "a newer release installs over a running one"
  Ok ((Until { Ask 8790 "/api/store" } 60).mode -eq "classroom") "and runs again by itself"
  $old = Get-ChildItem "$dir\python" | Where-Object Name -Match "^python3\d+\.dll$" | Select-Object -ExpandProperty Name; Ok (@($old).Count -eq 1) "with one Python, not two: $old"; Write-Host "  (release $((Get-ItemProperty $key).DisplayVersion), with $(& $py --version))"
  Ok ($null -ne (Ask 8790 "/api/login" @{ username = "tess"; password = "tess-secret" })) "and the school is still there"; Ok (Ask 8799 "/api/session").setup_done "the control panel answers and knows the school"
  if ($Pictures) { Start-Process "http://localhost:8790/"; Start-Sleep 10; Picture "classroom-8-running" }

  Start-Process "$dir\Uninstall.exe" "/S"; Ok (Until { -not (Test-Path $key) -and -not (Test-Path $dir) } 60) "uninstalling removes the program: $(if (Test-Path $dir) { (Get-ChildItem $dir -Recurse -File | Select-Object -First 5 -ExpandProperty FullName) -join ', ' })"
  Ok (-not (Get-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue) -and $null -eq (Ask 8790 "/api/store")) "and stops it for good"; Ok (Test-Path "$data\profiles.json") "but keeps the school's data"
}

Write-Host "Windows installer checks"
if ($Pictures) {                                       # (the browser's own welcome would cover the app)
  $edge = "HKLM:\SOFTWARE\Policies\Microsoft\Edge"; New-Item $edge -Force | Out-Null; New-ItemProperty $edge -Name HideFirstRunExperience -Value 1 -PropertyType DWord -Force | Out-Null
}
foreach ($one in @(@($HomeSetup, "Test-HomeApp"), @($ClassroomSetup, "Test-Classroom"))) {
  if ($one[0]) { try { & $one[1] } catch { Ok $false "the checks crashed: $($_.Exception.Message) at $($_.InvocationInfo.PositionMessage)" } }
}
foreach ($log in "$env:LOCALAPPDATA\OpenEtude Home\start.log", "$env:LOCALAPPDATA\OpenEtude Home\server.log", "$env:ProgramData\OpenEtude Classroom\server.log") { if ($script:failures -and (Test-Path $log)) { Write-Host "--- $log"; Get-Content $log -Tail 15 } }
Write-Host $(if ($script:failures) { "$($script:failures) failure(s) in $($script:checks) checks" } else { "$($script:checks) checks, 0 failures" })
exit $(if ($script:failures) { 1 } else { 0 })
