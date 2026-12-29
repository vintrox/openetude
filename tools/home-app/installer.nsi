; OpenEtude Home - Windows installer (NSIS 3). Built by "tools/build_windows.py home", which passes:
;   /DRELEASE=1.14  /DVERSION=1.14.0  /DSTAGE=<folder holding app\, python\, openetude-home.py, icon.ico, side.bmp, licence.txt>  /DOUTFILE=<setup .exe>
;
; For one person, without administrator rights:
;   * the app and its own Python go to   %LOCALAPPDATA%\Programs\OpenEtude Home
;   * profiles are kept apart from it:   %LOCALAPPDATA%\OpenEtude Home      (neither an update nor uninstalling touches them, unless asked)
;   * "OpenEtude Home" in the Start menu and on the desktop starts it in the background and opens it in the web browser
; Nothing starts with Windows, and nothing is opened in the firewall. Updating: run the newer installer.
; Without any questions: OpenEtude-Home-Windows.exe /S

Unicode true
ManifestDPIAware true
RequestExecutionLevel user
SetCompressor /SOLID lzma

!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "WinVer.nsh"
!include "x64.nsh"

!define APPNAME "OpenEtude Home"
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\OpenEtudeHome"
!define SITE "https://github.com/vintrox/openetude"

Name "${APPNAME}"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\Programs\${APPNAME}"
BrandingText "${APPNAME} ${RELEASE}"

VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "${APPNAME}"
VIAddVersionKey "FileDescription" "${APPNAME} setup"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "CompanyName" "OpenEtude"
VIAddVersionKey "LegalCopyright" "OpenEtude"

Var New              ; "1" if it wasn't installed before

!define MUI_ICON "${STAGE}\icon.ico"
!define MUI_UNICON "${STAGE}\icon.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "${STAGE}\side.bmp"
!define MUI_FINISHPAGE_TEXT_LARGE
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Install ${APPNAME}"
!define MUI_WELCOMEPAGE_TEXT "OpenEtude teaches you to read music and to play an instrument, and listens while you practise.$\r$\n$\r$\nThis installs it on this computer for you and your family. You practise in your web browser. It needs about 70 MB of disk space and no administrator account.$\r$\n$\r$\nProfiles and progress stay on this computer.$\r$\n$\r$\nFor a school, use OpenEtude Classroom instead."
!insertmacro MUI_PAGE_WELCOME
!define MUI_LICENSEPAGE_TEXT_TOP "OpenEtude is free for learning, teaching and personal use, but not for commercial use."
!insertmacro MUI_PAGE_LICENSE "${STAGE}\licence.txt"
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_TITLE "${APPNAME} is installed"
!define MUI_FINISHPAGE_TEXT "To practise, open $\"OpenEtude Home$\" from the desktop or the Start menu. It opens in your web browser.$\r$\n$\r$\nIt keeps running in the background until you sign out of Windows, or choose $\"Stop OpenEtude Home$\" in the Start menu. $\"Phones, backups and settings$\" is there too."
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_TEXT "Open OpenEtude Home now"
!define MUI_FINISHPAGE_RUN_FUNCTION OpenApp
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "English"

; End a running copy and remove the program's files (never the profiles). $0 is "" if that worked.
!macro REMOVE_PROGRAM
  ${If} ${FileExists} "$INSTDIR\openetude-home.py"
    DetailPrint "Closing OpenEtude..."
    nsExec::Exec '"$INSTDIR\python\python.exe" "$INSTDIR\openetude-home.py" stop --quiet'
    Pop $0
  ${EndIf}
  StrCpy $1 0
  ${Do}                                        ; Windows can take a moment to let go of a program that has just ended
    RMDir /r "$INSTDIR\python"
    RMDir /r "$INSTDIR\app"
    ${IfNot} ${FileExists} "$INSTDIR\python\*.*"
    ${AndIfNot} ${FileExists} "$INSTDIR\app\*.*"
      ${Break}
    ${EndIf}
    Sleep 500
    IntOp $1 $1 + 1
  ${LoopUntil} $1 >= 20
  StrCpy $0 ""
  ${If} $1 >= 20
    StrCpy $0 "OpenEtude's files are in use. Close its page in your browser, restart the computer, and try again."
  ${EndIf}
!macroend

Function .onInit
  ${IfNot} ${RunningX64}
  ${OrIfNot} ${AtLeastWin10}
    MessageBox MB_ICONSTOP "${APPNAME} needs 64-bit Windows 10 or later." /SD IDOK
    SetErrorLevel 2
    Quit
  ${EndIf}
FunctionEnd

Section "${APPNAME}" SecMain
  SectionIn RO
  SetShellVarContext current
  ReadRegStr $0 HKCU "${UNINSTKEY}" "DisplayName"
  StrCpy $New "1"
  ${If} $0 != ""
    StrCpy $New "0"
  ${EndIf}

  ; Updating and uninstalling delete the folders "app" and "python" here. So a folder (given with /D=) where they are somebody else's is refused.
  ; openetude-home.py is there from the first file on, so an installation that was cut off can be repeated.
  ${IfNot} ${FileExists} "$INSTDIR\openetude-home.py"
    ${If} ${FileExists} "$INSTDIR\app\*.*"
    ${OrIf} ${FileExists} "$INSTDIR\python\*.*"
      MessageBox MB_ICONSTOP "$INSTDIR already has a folder called app or python that isn't OpenEtude's." /SD IDOK
      SetErrorLevel 4
      Abort "This folder is used by something else."
    ${EndIf}
  ${EndIf}

  !insertmacro REMOVE_PROGRAM
  ${If} $0 != ""
    MessageBox MB_ICONSTOP "$0" /SD IDOK
    SetErrorLevel 3
    Abort "$0"
  ${EndIf}

  DetailPrint "Copying OpenEtude..."
  SetOutPath "$INSTDIR"
  File "${STAGE}\openetude-home.py"            ; (the first file: see above)
  SetOutPath "$INSTDIR\app"
  File /r "${STAGE}\app\*.*"
  SetOutPath "$INSTDIR\python"
  File /r "${STAGE}\python\*.*"
  SetOutPath "$INSTDIR"                        ; (also the folder that the Start-menu items start in)
  File "${STAGE}\icon.ico"
  File "${STAGE}\licence.txt"

  CreateDirectory "$SMPROGRAMS\${APPNAME}"
  CreateShortCut "$SMPROGRAMS\${APPNAME}\OpenEtude Home.lnk" "$INSTDIR\python\pythonw.exe" '"$INSTDIR\openetude-home.py" open' "$INSTDIR\icon.ico" 0 SW_SHOWNORMAL "" "Practise in your web browser"
  CreateShortCut "$SMPROGRAMS\${APPNAME}\Phones, backups and settings.lnk" "$INSTDIR\python\pythonw.exe" '"$INSTDIR\openetude-home.py" panel' "$INSTDIR\icon.ico" 0 SW_SHOWNORMAL "" "OpenEtude Home's control panel"
  CreateShortCut "$SMPROGRAMS\${APPNAME}\Stop OpenEtude Home.lnk" "$INSTDIR\python\pythonw.exe" '"$INSTDIR\openetude-home.py" stop' "$INSTDIR\icon.ico" 0 SW_SHOWNORMAL "" "Stop it running in the background"
  CreateShortCut "$SMPROGRAMS\${APPNAME}\Reset the admin password.lnk" "$INSTDIR\python\python.exe" '"$INSTDIR\openetude-home.py" reset-admin' "$INSTDIR\icon.ico" 0 SW_SHOWNORMAL "" "For a lost admin password"
  CreateShortCut "$SMPROGRAMS\${APPNAME}\Home guide.lnk" "$INSTDIR\app\editions\home\web\guides\home.html"
  CreateShortCut "$SMPROGRAMS\${APPNAME}\Uninstall OpenEtude Home.lnk" "$INSTDIR\Uninstall.exe" "" "$INSTDIR\icon.ico"
  ${If} $New == "1"                            ; (after an update, a desktop icon that somebody removed stays away)
    CreateShortCut "$DESKTOP\OpenEtude Home.lnk" "$INSTDIR\python\pythonw.exe" '"$INSTDIR\openetude-home.py" open' "$INSTDIR\icon.ico" 0 SW_SHOWNORMAL "" "Practise in your web browser"
  ${EndIf}

  ; Settings > Apps
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayName" "${APPNAME}"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayVersion" "${RELEASE}"
  WriteRegStr HKCU "${UNINSTKEY}" "Publisher" "OpenEtude"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayIcon" "$INSTDIR\icon.ico"
  WriteRegStr HKCU "${UNINSTKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${UNINSTKEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegStr HKCU "${UNINSTKEY}" "URLInfoAbout" "${SITE}"
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoRepair" 1
  WriteRegDWORD HKCU "${UNINSTKEY}" "EstimatedSize" 70000
  DetailPrint "Done."
SectionEnd

Function OpenApp
  SetOutPath "$INSTDIR"
  Exec '"$INSTDIR\python\pythonw.exe" "$INSTDIR\openetude-home.py" open'
FunctionEnd

; ---------- uninstall ----------
Section "Uninstall"
  SetShellVarContext current
  !insertmacro REMOVE_PROGRAM
  ${If} $0 != ""
    MessageBox MB_ICONSTOP "$0" /SD IDOK
    SetErrorLevel 3
    Abort "$0"
  ${EndIf}
  Delete "$INSTDIR\openetude-home.py"
  Delete "$INSTDIR\icon.ico"
  Delete "$INSTDIR\licence.txt"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  RMDir /r "$SMPROGRAMS\${APPNAME}"
  Delete "$DESKTOP\OpenEtude Home.lnk"
  DeleteRegKey HKCU "${UNINSTKEY}"
  ${If} ${FileExists} "$LOCALAPPDATA\${APPNAME}\*.*"
    MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Also delete every profile and all progress?$\r$\n$\r$\nThey are in $LOCALAPPDATA\${APPNAME}. Choose No to keep them, for example to install OpenEtude again later." /SD IDNO IDNO keep
    RMDir /r "$LOCALAPPDATA\${APPNAME}"
    keep:
  ${EndIf}
SectionEnd
