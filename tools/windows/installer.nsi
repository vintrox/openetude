; OpenEtude Classroom - Windows installer (NSIS 3). Built by "tools/build_windows.py classroom", which passes:
;   /DRELEASE=1.4  /DVERSION=1.4.0  /DSTAGE=<folder holding app\, python\, icon.ico, side.bmp, licence.txt, OpenEtude tools.cmd>  /DOUTFILE=<setup .exe>
;
; What it does:
;   * installs the app and a private copy of Python to Program Files\OpenEtude Classroom
;   * keeps profiles in ProgramData\OpenEtude Classroom, readable only by administrators and the server's account
;   * runs OpenEtude in the background from start-up, as the low-privilege LOCAL SERVICE account (a scheduled task)
;   * optionally opens its port in Windows Firewall, for other computers or the school's reverse proxy
;   * adds Start-menu items, and an uninstaller in Settings > Apps (which keeps the profiles unless asked)
; Upgrading: run a newer installer over the old one. Settings and profiles are kept.

Unicode true
ManifestDPIAware true
RequestExecutionLevel admin
SetCompressor /SOLID lzma

!include "MUI2.nsh"
!include "nsDialogs.nsh"
!include "LogicLib.nsh"
!include "x64.nsh"
!include "WinMessages.nsh"

!define APPNAME "OpenEtude Classroom"
!define TASK "${APPNAME}"
!define REGKEY "Software\${APPNAME}"
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\OpenEtudeClassroom"

Name "${APPNAME}"
OutFile "${OUTFILE}"
InstallDir "$PROGRAMFILES64\${APPNAME}"
InstallDirRegKey HKLM "${REGKEY}" "InstallDir"
BrandingText "${APPNAME} ${RELEASE}"

VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "${APPNAME}"
VIAddVersionKey "FileDescription" "${APPNAME} setup"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "CompanyName" "OpenEtude"
VIAddVersionKey "LegalCopyright" "OpenEtude"

Var DataDir
Var Port
Var Access          ; "local" or "network"
Var Hosts
Var Firewall        ; "1" or "0"
Var SetupCode
Var SetupCodeText
Var hPort
Var hLocal
Var hNetwork
Var hHosts
Var hFirewall

!define MUI_ICON "${STAGE}\icon.ico"
!define MUI_UNICON "${STAGE}\icon.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "${STAGE}\side.bmp"
!define MUI_FINISHPAGE_TEXT_LARGE
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Install ${APPNAME}"
!define MUI_WELCOMEPAGE_TEXT "OpenEtude gives your students music lessons that listen to them play, with classes run by your teachers.$\r$\n$\r$\nThis installs OpenEtude on this computer and runs it in the background whenever the computer is on. Teachers and students use it in a web browser.$\r$\n$\r$\nYou'll need about 60 MB of disk space and an administrator account. Nothing is sent anywhere: profiles stay on this computer."
!insertmacro MUI_PAGE_WELCOME
!define MUI_LICENSEPAGE_TEXT_TOP "OpenEtude is free for schools, learning and teaching, but not for commercial use."
!insertmacro MUI_PAGE_LICENSE "${STAGE}\licence.txt"
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE FolderLeave
!insertmacro MUI_PAGE_DIRECTORY
Page custom AccessPage AccessLeave
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_TITLE "OpenEtude is installed and running"
!define MUI_FINISHPAGE_TEXT "$SetupCodeText"
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_TEXT "Open the server control panel"
!define MUI_FINISHPAGE_RUN_FUNCTION OpenApp
!define MUI_FINISHPAGE_SHOWREADME "$INSTDIR\app\editions\classroom\web\guides\admin.html"
!define MUI_FINISHPAGE_SHOWREADME_TEXT "Open the admin guide"
!define MUI_FINISHPAGE_SHOWREADME_NOTCHECKED
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "English"

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "OpenEtude Classroom needs 64-bit Windows 10 or later."
    Abort
  ${EndIf}
  SetRegView 64
  SetShellVarContext all
  StrCpy $DataDir "$APPDATA\${APPNAME}"
  ; earlier choices, when upgrading
  ReadRegStr $Port HKLM "${REGKEY}" "Port"
  ReadRegStr $Access HKLM "${REGKEY}" "Access"
  ReadRegStr $Hosts HKLM "${REGKEY}" "Hosts"
  ReadRegStr $Firewall HKLM "${REGKEY}" "Firewall"
  ${If} $Port == ""
    StrCpy $Port "8790"
  ${EndIf}
  ${If} $Access == ""
    StrCpy $Access "local"
  ${EndIf}
  ${If} $Firewall == ""
    StrCpy $Firewall "1"
  ${EndIf}
FunctionEnd

; Updating and uninstalling delete the folders "app" and "python" in the program's folder. So a folder where they are somebody else's is
; refused. "OpenEtude tools.cmd" is there from the first file on, so an installation that was cut off can be repeated. $0 is "" if it's fine.
!macro CHECK_FOLDER
  StrCpy $0 ""
  ${IfNot} ${FileExists} "$INSTDIR\OpenEtude tools.cmd"
    ${If} ${FileExists} "$INSTDIR\app\*.*"
    ${OrIf} ${FileExists} "$INSTDIR\python\*.*"
      StrCpy $0 "$INSTDIR already has a folder called app or python that isn't OpenEtude's. Please choose another folder."
    ${EndIf}
  ${EndIf}
!macroend

Function FolderLeave
  !insertmacro CHECK_FOLDER
  ${If} $0 != ""
    MessageBox MB_ICONEXCLAMATION "$0"
    Abort
  ${EndIf}
FunctionEnd

; ---------- who will use it ----------
Function AccessPage
  !insertmacro MUI_HEADER_TEXT "Who will use OpenEtude?" "Choose where people will open it from. You can change this later by running the installer again."
  nsDialogs::Create 1018
  Pop $0
  ${NSD_CreateLabel} 0 0 100% 12u "Port OpenEtude listens on (1024-65535):"
  ${NSD_CreateNumber} 0 13u 60u 12u "$Port"
  Pop $hPort
  ${NSD_CreateRadioButton} 0 34u 100% 12u "Only this computer (for trying it out)"
  Pop $hLocal
  ${NSD_CreateRadioButton} 0 48u 100% 12u "Other computers too: through our web server (reverse proxy) or the school network"
  Pop $hNetwork
  ${NSD_CreateLabel} 12u 63u 95% 30u "Browsers only allow the microphone on HTTPS pages, so for students on other devices put OpenEtude behind your HTTPS web server (IIS, nginx, Caddy...) and enter the web address(es) people will use, separated by commas:"
  ${NSD_CreateText} 12u 94u 95% 12u "$Hosts"
  Pop $hHosts
  ${NSD_CreateCheckbox} 12u 111u 95% 12u "Allow the port through Windows Firewall"
  Pop $hFirewall
  ${If} $Access == "network"
    ${NSD_Check} $hNetwork
  ${Else}
    ${NSD_Check} $hLocal
  ${EndIf}
  ${If} $Firewall == "1"
    ${NSD_Check} $hFirewall
  ${EndIf}
  ${NSD_OnClick} $hLocal AccessToggle
  ${NSD_OnClick} $hNetwork AccessToggle
  Push $hNetwork
  Call AccessToggle
  nsDialogs::Show
FunctionEnd

Function AccessToggle
  Pop $0                          ; the control that was clicked (unused)
  ${NSD_GetState} $hNetwork $1
  ${If} $1 == ${BST_CHECKED}
    EnableWindow $hHosts 1
    EnableWindow $hFirewall 1
  ${Else}
    EnableWindow $hHosts 0
    EnableWindow $hFirewall 0
  ${EndIf}
FunctionEnd

Function AccessLeave
  ${NSD_GetText} $hPort $Port
  ${If} $Port < 1024
  ${OrIf} $Port > 65535
    MessageBox MB_ICONEXCLAMATION "Please choose a port between 1024 and 65535 (8790 is usual)."
    Abort
  ${EndIf}
  ${NSD_GetState} $hNetwork $1
  ${If} $1 == ${BST_CHECKED}
    StrCpy $Access "network"
  ${Else}
    StrCpy $Access "local"
  ${EndIf}
  ${NSD_GetText} $hHosts $Hosts
  ${NSD_GetState} $hFirewall $1
  ${If} $1 == ${BST_CHECKED}
    StrCpy $Firewall "1"
  ${Else}
    StrCpy $Firewall "0"
  ${EndIf}
FunctionEnd

; ---------- the background task, as XML (lets it run for good, restart if it stops, and run without a log-on) ----------
Function WriteTaskXml
  FileOpen $0 "$PLUGINSDIR\task.xml" w
  FileWriteWord $0 0xFEFF          ; UTF-16 byte-order mark: schtasks expects UTF-16
  FileWriteUTF16LE $0 '<?xml version="1.0" encoding="UTF-16"?>$\r$\n'
  FileWriteUTF16LE $0 '<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">$\r$\n'
  FileWriteUTF16LE $0 '  <RegistrationInfo><Description>Runs OpenEtude Classroom in the background (installed by its setup program).</Description></RegistrationInfo>$\r$\n'
  FileWriteUTF16LE $0 '  <Triggers><BootTrigger><Enabled>true</Enabled></BootTrigger></Triggers>$\r$\n'
  FileWriteUTF16LE $0 '  <Principals><Principal id="Author"><UserId>S-1-5-19</UserId><RunLevel>LeastPrivilege</RunLevel></Principal></Principals>$\r$\n'
  FileWriteUTF16LE $0 '  <Settings>$\r$\n'
  FileWriteUTF16LE $0 '    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>$\r$\n'
  FileWriteUTF16LE $0 '    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>$\r$\n'
  FileWriteUTF16LE $0 '    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>$\r$\n'
  FileWriteUTF16LE $0 '    <ExecutionTimeLimit>PT0S</ExecutionTimeLimit>$\r$\n'
  FileWriteUTF16LE $0 '    <StartWhenAvailable>true</StartWhenAvailable>$\r$\n'
  FileWriteUTF16LE $0 '    <RestartOnFailure><Interval>PT1M</Interval><Count>999</Count></RestartOnFailure>$\r$\n'
  FileWriteUTF16LE $0 '    <IdleSettings><StopOnIdleEnd>false</StopOnIdleEnd><RestartOnIdle>false</RestartOnIdle></IdleSettings>$\r$\n'
  FileWriteUTF16LE $0 '    <Enabled>true</Enabled><Hidden>false</Hidden>$\r$\n'
  FileWriteUTF16LE $0 '  </Settings>$\r$\n'
  FileWriteUTF16LE $0 '  <Actions Context="Author"><Exec>$\r$\n'
  FileWriteUTF16LE $0 '    <Command>"$INSTDIR\python\python.exe"</Command>$\r$\n'
  FileWriteUTF16LE $0 '    <Arguments>"$INSTDIR\app\openetude-service.py"</Arguments>$\r$\n'
  FileWriteUTF16LE $0 '    <WorkingDirectory>$INSTDIR\app</WorkingDirectory>$\r$\n'
  FileWriteUTF16LE $0 '  </Exec></Actions>$\r$\n'
  FileWriteUTF16LE $0 '</Task>$\r$\n'
  FileClose $0
FunctionEnd

; Stop a running copy and remove the program's files (never the school's data). Stops here if they are still in use.
!macro REMOVE_PROGRAM
  DetailPrint "Stopping any running copy..."
  nsExec::Exec 'schtasks /end /tn "${TASK}"'
  Pop $0
  StrCpy $1 0
  ${Do}                                        ; Windows can take a moment to let go of a program that has just ended
    Sleep 500
    RMDir /r "$INSTDIR\python"
    RMDir /r "$INSTDIR\app"
    ${IfNot} ${FileExists} "$INSTDIR\python\*.*"
    ${AndIfNot} ${FileExists} "$INSTDIR\app\*.*"
      ${Break}
    ${EndIf}
    IntOp $1 $1 + 1
  ${LoopUntil} $1 >= 30
  ${If} $1 >= 30
    MessageBox MB_ICONSTOP "OpenEtude's files are in use. Restart the computer and run this again. The school's data is untouched." /SD IDOK
    SetErrorLevel 3
    Abort "Files in use"
  ${EndIf}
!macroend

Section "OpenEtude Classroom" SecMain
  SectionIn RO
  SetRegView 64
  SetShellVarContext all
  InitPluginsDir

  !insertmacro CHECK_FOLDER
  ${If} $0 != ""
    SetErrorLevel 4
    Abort "$0"
  ${EndIf}
  !insertmacro REMOVE_PROGRAM                  ; an earlier version, and its Python
  DetailPrint "Copying OpenEtude..."
  SetOutPath "$INSTDIR"
  File "${STAGE}\OpenEtude tools.cmd"          ; (the first file: see CHECK_FOLDER)
  SetOutPath "$INSTDIR\app"
  File /r "${STAGE}\app\*.*"
  SetOutPath "$INSTDIR\python"
  File /r "${STAGE}\python\*.*"
  SetOutPath "$INSTDIR"
  File "${STAGE}\icon.ico"
  File "${STAGE}\licence.txt"

  ; the choices from the "Who will use OpenEtude?" page (read by app\openetude-service.py)
  Delete "$INSTDIR\settings.ini"
  WriteINIStr "$INSTDIR\settings.ini" "server" "port" "$Port"
  WriteINIStr "$INSTDIR\settings.ini" "server" "access" "$Access"
  WriteINIStr "$INSTDIR\settings.ini" "server" "hosts" "$Hosts"
  WriteRegStr HKLM "${REGKEY}" "InstallDir" "$INSTDIR"
  WriteRegStr HKLM "${REGKEY}" "Port" "$Port"
  WriteRegStr HKLM "${REGKEY}" "Access" "$Access"
  WriteRegStr HKLM "${REGKEY}" "Hosts" "$Hosts"
  WriteRegStr HKLM "${REGKEY}" "Firewall" "$Firewall"

  ; the data folder: administrators and the server's own account (LOCAL SERVICE) only - it holds names, password
  ; hashes and the sign-in service's client secret
  DetailPrint "Preparing the data folder ($DataDir)..."
  CreateDirectory "$DataDir"
  nsExec::Exec 'icacls "$DataDir" /inheritance:r /grant:r "*S-1-5-18:(OI)(CI)F" "*S-1-5-32-544:(OI)(CI)F" "*S-1-5-19:(OI)(CI)M"'
  Pop $0

  ; Windows Firewall
  nsExec::Exec 'netsh advfirewall firewall delete rule name="${APPNAME}"'
  Pop $0
  ${If} $Access == "network"
  ${AndIf} $Firewall == "1"
    DetailPrint "Allowing port $Port through Windows Firewall..."
    nsExec::Exec 'netsh advfirewall firewall add rule name="${APPNAME}" dir=in action=allow protocol=TCP localport=$Port profile=domain,private'
    Pop $0
  ${EndIf}

  ; run it from start-up, and now
  DetailPrint "Setting OpenEtude to start with Windows..."
  Call WriteTaskXml
  nsExec::ExecToLog 'schtasks /create /tn "${TASK}" /xml "$PLUGINSDIR\task.xml" /f'
  Pop $0
  ${If} $0 != 0
    MessageBox MB_ICONEXCLAMATION "Windows didn't accept the start-up task (code $0). OpenEtude is installed; start it from the Start menu, and see the admin guide."
  ${EndIf}
  nsExec::Exec 'schtasks /run /tn "${TASK}"'
  Pop $0

  ; Start menu
  CreateDirectory "$SMPROGRAMS\${APPNAME}"
  WriteINIStr "$INSTDIR\OpenEtude Classroom.url" "InternetShortcut" "URL" "http://localhost:$Port/"
  WriteINIStr "$INSTDIR\OpenEtude Classroom.url" "InternetShortcut" "IconFile" "$INSTDIR\icon.ico"
  WriteINIStr "$INSTDIR\OpenEtude Classroom.url" "InternetShortcut" "IconIndex" "0"
  CopyFiles /SILENT "$INSTDIR\OpenEtude Classroom.url" "$SMPROGRAMS\${APPNAME}\OpenEtude Classroom.url"
  WriteINIStr "$SMPROGRAMS\${APPNAME}\Server control panel.url" "InternetShortcut" "URL" "http://localhost:8799/"
  WriteINIStr "$SMPROGRAMS\${APPNAME}\Server control panel.url" "InternetShortcut" "IconFile" "$INSTDIR\icon.ico"
  WriteINIStr "$SMPROGRAMS\${APPNAME}\Server control panel.url" "InternetShortcut" "IconIndex" "0"
  CreateShortCut "$SMPROGRAMS\${APPNAME}\Show the set-up code.lnk" "$INSTDIR\OpenEtude tools.cmd" "code" "$INSTDIR\icon.ico"
  CreateShortCut "$SMPROGRAMS\${APPNAME}\Start OpenEtude.lnk" "$INSTDIR\OpenEtude tools.cmd" "start" "$INSTDIR\icon.ico"
  CreateShortCut "$SMPROGRAMS\${APPNAME}\Stop OpenEtude.lnk" "$INSTDIR\OpenEtude tools.cmd" "stop" "$INSTDIR\icon.ico"
  CreateShortCut "$SMPROGRAMS\${APPNAME}\OpenEtude status.lnk" "$INSTDIR\OpenEtude tools.cmd" "status" "$INSTDIR\icon.ico"
  CreateShortCut "$SMPROGRAMS\${APPNAME}\OpenEtude server log.lnk" "$INSTDIR\OpenEtude tools.cmd" "log" "$INSTDIR\icon.ico"
  CreateShortCut "$SMPROGRAMS\${APPNAME}\Reset the admin password.lnk" "$INSTDIR\OpenEtude tools.cmd" "reset-admin" "$INSTDIR\icon.ico"
  CreateShortCut "$SMPROGRAMS\${APPNAME}\Admin guide.lnk" "$INSTDIR\app\editions\classroom\web\guides\admin.html"
  CreateShortCut "$SMPROGRAMS\${APPNAME}\Teacher guide.lnk" "$INSTDIR\app\editions\classroom\web\guides\teacher.html"
  CreateShortCut "$SMPROGRAMS\${APPNAME}\Uninstall OpenEtude Classroom.lnk" "$INSTDIR\Uninstall.exe" "" "$INSTDIR\icon.ico"

  ; Settings > Apps
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  WriteRegStr HKLM "${UNINSTKEY}" "DisplayName" "${APPNAME}"
  WriteRegStr HKLM "${UNINSTKEY}" "DisplayVersion" "${RELEASE}"
  WriteRegStr HKLM "${UNINSTKEY}" "Publisher" "OpenEtude"
  WriteRegStr HKLM "${UNINSTKEY}" "DisplayIcon" "$INSTDIR\icon.ico"
  WriteRegStr HKLM "${UNINSTKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKLM "${UNINSTKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKLM "${UNINSTKEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegStr HKLM "${UNINSTKEY}" "URLInfoAbout" "http://localhost:$Port/"
  WriteRegDWORD HKLM "${UNINSTKEY}" "NoModify" 1
  WriteRegDWORD HKLM "${UNINSTKEY}" "NoRepair" 1
  WriteRegDWORD HKLM "${UNINSTKEY}" "EstimatedSize" 60000

  ; wait for it to start, then show the set-up code on the last page
  DetailPrint "Starting OpenEtude..."
  StrCpy $1 0
  ${Do}
    Sleep 500
    IntOp $1 $1 + 1
    ${If} ${FileExists} "$DataDir\classroom-settings.json"
      ${Break}
    ${EndIf}
  ${LoopUntil} $1 >= 40
  Sleep 500
  nsExec::ExecToStack '"$INSTDIR\python\python.exe" "$INSTDIR\app\openetude-tools.py" code --plain'
  Pop $0
  Pop $SetupCode
  ; the output ends with a line break
  StrCpy $SetupCode $SetupCode 9
  ${If} $SetupCode == ""
    StrCpy $SetupCodeText "OpenEtude is running at http://localhost:$Port/.$\r$\n$\r$\nIt is already set up: sign in as the admin. (If it was never set up, choose Show the set-up code in the Start menu.)"
  ${Else}
    StrCpy $SetupCodeText "To finish, open http://localhost:$Port/ and choose Set up. It asks for this set-up code:$\r$\n$\r$\n        $SetupCode$\r$\n$\r$\nThe Start menu can show it again."
  ${EndIf}
  DetailPrint "Done."
SectionEnd

Function OpenApp
  ExecShell "open" "http://localhost:8799/"
FunctionEnd

; ---------- uninstall ----------
Function un.onInit
  SetRegView 64
  SetShellVarContext all
  StrCpy $DataDir "$APPDATA\${APPNAME}"
FunctionEnd

Section "Uninstall"
  SetRegView 64
  SetShellVarContext all
  !insertmacro REMOVE_PROGRAM
  nsExec::Exec 'schtasks /delete /tn "${TASK}" /f'
  Pop $0
  nsExec::Exec 'netsh advfirewall firewall delete rule name="${APPNAME}"'
  Pop $0
  RMDir /r "$SMPROGRAMS\${APPNAME}"
  Delete "$INSTDIR\icon.ico"
  Delete "$INSTDIR\licence.txt"
  Delete "$INSTDIR\OpenEtude tools.cmd"
  Delete "$INSTDIR\OpenEtude Classroom.url"
  Delete "$INSTDIR\settings.ini"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKLM "${UNINSTKEY}"
  IfSilent keep
  MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Also delete every profile and all progress?$\r$\n$\r$\nThey are in $DataDir (with 14 days of backups). Choose No to keep them, for example to reinstall later." IDYES wipe IDNO keep
  wipe:
    RMDir /r "$DataDir"
    DeleteRegKey HKLM "${REGKEY}"
    Goto done
  keep:
    DetailPrint "Profiles kept in $DataDir"
  done:
SectionEnd
