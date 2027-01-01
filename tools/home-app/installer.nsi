; OpenEtude Home - Windows installer (NSIS 3). Built by "tools/build_windows.py home", which passes:
;   /DRELEASE=1.14  /DVERSION=1.14.0  /DSTAGE=<folder holding app\, python\, openetude-home.py, icon.ico, side.bmp, licence.txt>  /DOUTFILE=<setup .exe>
;
; For one person, without administrator rights:
;   * the app and its own Python go to   %LOCALAPPDATA%\Programs\OpenEtude Home
;   * profiles are kept apart from it:   %LOCALAPPDATA%\OpenEtude Home      (neither an update nor uninstalling touches them, unless asked)
;   * "OpenEtude Home" in the Start menu and on the desktop starts it in the background and opens it in the web browser
; Nothing starts with Windows, and nothing is opened in the firewall. Updating: run the newer installer.
; Away from home: whoever chooses it gets an address on the internet. The installer then fetches Cloudflare's program cloudflared, builds
; the connection, and shows the address on its last page (openetude-home.py away; see app\away.py).
; Without any questions: OpenEtude-Home-Windows.exe /S          (and with an address on the internet: /S /AWAY; for several people: /S /MULTI)

Unicode true
ManifestDPIAware true
RequestExecutionLevel user
SetCompressor /SOLID lzma

!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "nsDialogs.nsh"
!include "FileFunc.nsh"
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
Var Away             ; "1": an address on the internet, too; "0": only this computer; "": not asked (an update keeps what was chosen)
Var Address          ; that address, once there is one
Var FinishText
Var AwayButton
Var People           ; "--several" or "--one": whoever installs it was asked; "": not asked (then the first page asks, unless there are profiles)
Var PeopleButton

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
Page custom WhoPage WhoPageLeave
Page custom WherePage WherePageLeave
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_TITLE "${APPNAME} is installed"
!define MUI_FINISHPAGE_TEXT "$FinishText"
!define MUI_FINISHPAGE_LINK "$Address"
!define MUI_FINISHPAGE_LINK_LOCATION "$Address"
!define MUI_PAGE_CUSTOMFUNCTION_SHOW FinishPageShow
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
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/AWAY" $1
  ${IfNot} ${Errors}
    StrCpy $Away "1"
  ${EndIf}
  ClearErrors
  ${GetOptions} $0 "/MULTI" $1
  ${IfNot} ${Errors}
    StrCpy $People "--several"
  ${EndIf}
FunctionEnd

; ---------- who will use it? ----------
Function WhoPage
  ${If} ${FileExists} "$INSTDIR\openetude-home.py"           ; an update: nothing changes. (To choose anew, OpenEtude is removed and installed again.)
    Abort
  ${EndIf}
  ${If} $People == ""
  ${AndIf} ${FileExists} "$LOCALAPPDATA\OpenEtude Home\profiles.json"      ; the profiles were kept: the box is as it was, until somebody changes it
    StrCpy $People "--several"
    ClearErrors
    FileOpen $1 "$LOCALAPPDATA\OpenEtude Home\server-config.json" r
    ${IfNot} ${Errors}
      ${Do}
        FileRead $1 $2
        ${If} ${Errors}
          ${Break}
        ${EndIf}
        StrCpy $2 $2 16                        ; (a line of it, as Python writes them)
        ${If} $2 == ' "people": "one"'
          StrCpy $People "--one"
        ${EndIf}
      ${Loop}
      FileClose $1
    ${EndIf}
  ${EndIf}
  !insertmacro MUI_HEADER_TEXT "Who will use OpenEtude?" "To change this later, make a backup, remove OpenEtude and install it again."
  nsDialogs::Create 1018
  Pop $0
  ${NSD_CreateCheckbox} 0 0 100% 30u "Check this box for a multi-person installation. If selected, each person will need to create their own account when they log in the first time."
  Pop $PeopleButton
  ${If} $People == "--several"
    ${NSD_Check} $PeopleButton
  ${EndIf}
  ${NSD_CreateLabel} 12u 40u 285u 60u "If you leave the box empty, OpenEtude simply opens on this computer, without a login. Anybody who uses this computer can open it then.$\r$\n$\r$\nThere are no accounts and no passwords. To use it on your phone or tablet too, you open a private link there, which OpenEtude shows you."
  Pop $0
  nsDialogs::Show
FunctionEnd

Function WhoPageLeave
  StrCpy $People "--one"
  ${NSD_GetState} $PeopleButton $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $People "--several"
  ${EndIf}
FunctionEnd

; ---------- may it be reached over the internet? ----------
Function WherePage
  ${If} ${FileExists} "$INSTDIR\openetude-home.py"           ; an update: "Phones, backups and settings" is the place to change it
    Abort
  ${EndIf}
  !insertmacro MUI_HEADER_TEXT "Remote connectivity" "You can change this at any time under $\"Phones, backups and settings$\" in the Start menu."
  nsDialogs::Create 1018
  Pop $0
  ${NSD_CreateCheckbox} 0 0 100% 12u "&Allow remote connectivity"
  Pop $AwayButton
  ${NSD_CreateLabel} 12u 15u 285u 18u "Note: This uses a Cloudflare tunnel to connect to your system. Please review their privacy policy here:"
  Pop $0
  ${NSD_CreateLink} 12u 33u 285u 10u "https://www.cloudflare.com/privacypolicy/"
  Pop $0
  ${NSD_OnClick} $0 OpenPolicy
  StrCpy $3 "Anyone who has the address can open the sign-in page, so give every profile a good password."
  ${If} $People == "--one"
    StrCpy $3 "OpenEtude shows you a private link for your phone. Whoever has it can use your OpenEtude, so don't pass it on."
  ${EndIf}
  ${NSD_CreateLabel} 12u 50u 285u 84u "With it, you can use OpenEtude away from home, for example on your phone, while this computer is on. It is free and needs no Cloudflare account.$\r$\n$\r$\n-  $3$\r$\n-  The address is a new one each time OpenEtude starts. You will find it in $\"Phones, backups and settings$\".$\r$\n-  The installer downloads Cloudflare's program cloudflared (56 MB). Their terms of use apply, too: www.cloudflare.com/website-terms"
  Pop $0
  ${If} $Away == "1"
    ${NSD_Check} $AwayButton
  ${EndIf}
  nsDialogs::Show
FunctionEnd

Function OpenPolicy
  Pop $0                                                     ; (the link that was clicked)
  ExecShell "open" "https://www.cloudflare.com/privacypolicy/"
FunctionEnd

Function WherePageLeave
  StrCpy $Away "0"
  ${NSD_GetState} $AwayButton $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $Away "1"
  ${EndIf}
FunctionEnd

Function FinishPageShow
  ${If} $Address == ""
    ShowWindow $mui.FinishPage.Link ${SW_HIDE}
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

  StrCpy $FinishText "To practise, open $\"OpenEtude Home$\" from the desktop or the Start menu. It opens in your web browser.$\r$\n$\r$\nIt keeps running in the background until you sign out of Windows, or choose $\"Stop OpenEtude Home$\" in the Start menu. $\"Phones, backups and settings$\" is there too."
  StrCpy $Address ""
  ${If} $Away == "0"                           ; (chosen now; profiles from an earlier installation may still say otherwise)
    nsExec::Exec '"$INSTDIR\python\python.exe" "$INSTDIR\openetude-home.py" only-here $People'
    Pop $0
  ${ElseIf} $Away == "1"
    DetailPrint "Making an address on the internet. This can take a few minutes."
    Delete "$LOCALAPPDATA\${APPNAME}\remote-address.txt"
    nsExec::ExecToLog '"$INSTDIR\python\python.exe" -u "$INSTDIR\openetude-home.py" away $People'
    Pop $0
    ClearErrors
    FileOpen $1 "$LOCALAPPDATA\${APPNAME}\remote-address.txt" r
    ${IfNot} ${Errors}
      FileRead $1 $Address
      FileClose $1
      ${Do}                                    ; (the line's end)
        StrCpy $2 $Address 1 -1
        ${If} $2 != "$\r"
        ${AndIf} $2 != "$\n"
          ${Break}
        ${EndIf}
        StrCpy $Address $Address -1
      ${Loop}
    ${EndIf}
    ${If} $Address == ""
      StrCpy $FinishText "$FinishText$\r$\n$\r$\nThe address for remote connectivity isn't there yet. OpenEtude keeps trying: $\"Phones, backups and settings$\" shows it, or says what is wrong."
    ${Else}
      ${If} $People == "--one"
        StrCpy $FinishText "$FinishText$\r$\n$\r$\nFor remote connectivity, open the private link below on your phone, and don't pass it on. Its address is a new one each time OpenEtude starts; $\"Phones, backups and settings$\" shows it, also as a code for its camera."
      ${Else}
        StrCpy $FinishText "$FinishText$\r$\n$\r$\nFor remote connectivity, open the address below, for example on your phone. It is a new one each time OpenEtude starts; the current one is in $\"Phones, backups and settings$\"."
      ${EndIf}
    ${EndIf}
  ${ElseIf} $People != ""                      ; (/S /MULTI)
    nsExec::Exec '"$INSTDIR\python\python.exe" "$INSTDIR\openetude-home.py" status $People'
    Pop $0
  ${EndIf}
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
  RMDir /r "$LOCALAPPDATA\${APPNAME}\cloudflared"             ; Cloudflare's program, if it was fetched, goes in any case
  Delete "$LOCALAPPDATA\${APPNAME}\remote-address.txt"
  DeleteRegKey HKCU "${UNINSTKEY}"
  ${If} ${FileExists} "$LOCALAPPDATA\${APPNAME}\*.*"
    MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Also delete every profile and all progress?$\r$\n$\r$\nThey are in $LOCALAPPDATA\${APPNAME}. Choose No to keep them, for example to install OpenEtude again later." /SD IDNO IDNO keep
    RMDir /r "$LOCALAPPDATA\${APPNAME}"
    keep:
  ${EndIf}
SectionEnd
