Unicode true
RequestExecutionLevel user
Name "下班了吗？"
Icon "src-tauri/icons/icon.ico"
!include MUI2.nsh
!include x64.nsh
!include WinVer.nsh
!define WV "Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
!define UN "Software\Microsoft\Windows\CurrentVersion\Uninstall\OffCat"
!ifdef PORTABLE
OutFile "stage/下班了吗.exe"
SilentInstall silent
!insertmacro MUI_PAGE_INSTFILES
!else
OutFile "下班了吗_安装版.exe"
InstallDir "$LOCALAPPDATA\Programs\OffCat"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\offcat.exe"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!endif
!insertmacro MUI_LANGUAGE "SimpChinese"
Function .onInit
 ${IfNot} ${RunningX64}
 ${OrIfNot} ${AtLeastWin10}
 MessageBox MB_OK "请使用 Windows 10 或 11 的 64 位系统。"
 Abort
 ${EndIf}
FunctionEnd
Function CheckRuntime
 SetRegView 32
 ReadRegStr $0 HKLM "${WV}" "pv"
 StrCmp $0 "0.0.0.0" 0 +2
 StrCpy $0 ""
 StrCmp $0 "" 0 done
 ReadRegStr $0 HKCU "${WV}" "pv"
 StrCmp $0 "0.0.0.0" 0 done
 StrCpy $0 ""
 done:
FunctionEnd
Section
 Call CheckRuntime
 ${If} $0 == ""
 !ifdef PORTABLE
 MessageBox MB_YESNO "需要 Microsoft WebView2 才能运行。现在安装随附的离线运行环境吗？" IDYES +2
 Abort
 ExecWait '"$EXEDIR\WebView2.exe" /silent /install' $1
 !else
 InitPluginsDir
 SetOutPath "$PLUGINSDIR"
 SetCompress off
 File "stage/WebView2.exe"
 SetCompress auto
 ExecWait '"$PLUGINSDIR\WebView2.exe" /silent /install' $1
 !endif
 Call CheckRuntime
 ${If} $0 == ""
 MessageBox MB_OK "WebView2 安装未完成。请安装微软 WebView2 运行时后再试。"
 Abort
 ${EndIf}
 ${EndIf}
 !ifdef PORTABLE
 SetOutPath "$EXEDIR"
 ClearErrors
 Exec '"$EXEDIR\offcat.exe"'
 IfErrors 0 +2
 MessageBox MB_OK "启动失败，请完整解压后再运行。"
 !else
 SetOutPath "$INSTDIR"
 File "stage/offcat.exe"
 !ifdef GNU
 File "stage/WebView2Loader.dll"
 !endif
 WriteUninstaller "$INSTDIR\uninstall.exe"
 CreateShortcut "$DESKTOP\下班了吗.lnk" "$INSTDIR\offcat.exe"
 CreateShortcut "$SMPROGRAMS\下班了吗.lnk" "$INSTDIR\offcat.exe"
 WriteRegStr HKCU "${UN}" "DisplayName" "下班了吗？"
 WriteRegStr HKCU "${UN}" "DisplayVersion" "1.0.0"
 WriteRegStr HKCU "${UN}" "UninstallString" '"$INSTDIR\uninstall.exe"'
 !endif
SectionEnd
!ifndef PORTABLE
Section "Uninstall"
 Delete "$DESKTOP\下班了吗.lnk"
 Delete "$SMPROGRAMS\下班了吗.lnk"
 Delete "$INSTDIR\offcat.exe"
 Delete "$INSTDIR\WebView2Loader.dll"
 Delete "$INSTDIR\uninstall.exe"
 RMDir "$INSTDIR"
 SetRegView 64
 ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "OffCat"
 StrCmp $0 '"$INSTDIR\offcat.exe"' 0 +2
 DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "OffCat"
 SetRegView 32
 DeleteRegKey HKCU "${UN}"
SectionEnd
!endif
