Unicode true
Name "Boss CLI"
OutFile "..\.client-build\BossCLI-win-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\BossCLI"
RequestExecutionLevel user
Icon "BossCLI.ico"
UninstallIcon "BossCLI.ico"
SetCompressor /SOLID lzma
!define REGKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\BossCLI"
!include "MUI2.nsh"
!define MUI_ICON "BossCLI.ico"
!define MUI_UNICON "BossCLI.ico"
!define MUI_ABORTWARNING
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\BossCLI.exe"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"

!include "WinMessages.nsh"
!macro UpdatePath action
  ClearErrors
  ExecWait '"$INSTDIR\BossCLI.exe" --${action}-path' $0
  IfErrors 0 +2
    Abort "无法运行 Boss CLI 更新用户 PATH"
  StrCmp $0 0 +2
    Abort "更新用户 PATH 失败 ($0)"
  SendMessage 0xffff 0x001A 0 "STR:Environment" /TIMEOUT=5000
!macroend

Section "Boss CLI"
  SetOutPath "$INSTDIR"
  ; Remove language packs left by earlier versions before replacing the runtime.
  Delete "$INSTDIR\chrome-win64\locales\*.pak"
  File /r "..\.client-build\BossCLI\*"
  ; Retire only the runtime files shipped by the previous client.
  Delete "$INSTDIR\cli\node.exe"
  Delete "$INSTDIR\cli\NODE-LICENSE.txt"
  Delete "$INSTDIR\cli\index.js"
  Delete "$INSTDIR\browser\cdp_browser.js"
  Delete "$INSTDIR\browser\tree.js"
  Delete "$INSTDIR\package.json"
  Delete "$INSTDIR\update.mjs"
  RMDir "$INSTDIR\cli"
  RMDir "$INSTDIR\browser"
  !insertmacro UpdatePath install
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\Boss CLI.lnk" "$INSTDIR\BossCLI.exe"
  CreateShortcut "$DESKTOP\Boss CLI.lnk" "$INSTDIR\BossCLI.exe"
  WriteRegStr HKCU "${REGKEY}" "DisplayName" "Boss CLI"
  WriteRegStr HKCU "${REGKEY}" "DisplayIcon" "$INSTDIR\BossCLI.exe"
  WriteRegStr HKCU "${REGKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd

Section "Uninstall"
  !insertmacro UpdatePath remove
  Delete "$INSTDIR\bin\boss.exe"
  RMDir "$INSTDIR\bin"
  Delete "$SMPROGRAMS\Boss CLI.lnk"
  Delete "$DESKTOP\Boss CLI.lnk"
  DeleteRegKey HKCU "${REGKEY}"
  Delete "$INSTDIR\Uninstall.exe"
  Delete "$INSTDIR\BossCLI.exe"
  Delete "$INSTDIR\GO-LICENSE.txt"
  Delete "$INSTDIR\WEBSOCKET-LICENSE.txt"
  Delete "$INSTDIR\LICENSE"
  Delete "$INSTDIR\README.md"
  RMDir /r "$INSTDIR\chrome-win64"
  RMDir /r "$INSTDIR\extension"
  RMDir "$INSTDIR"
SectionEnd
