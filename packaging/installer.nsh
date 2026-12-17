!macro customInstall
  ClearErrors
  ExecWait '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --install-task' $0
  ${If} ${Errors}
  ${OrIf} $0 != 0
    MessageBox MB_ICONEXCLAMATION|MB_OK "Git Tracker is installed. Windows could not register daily tracking. Open Settings to save your schedule." /SD IDOK
  ${EndIf}
!macroend

!macro customUnInstall
  ${IfNot} ${isUpdated}
    ClearErrors
    ExecWait '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --remove-task' $0
    ${If} ${Errors}
    ${OrIf} $0 != 0
      MessageBox MB_ICONEXCLAMATION|MB_OK "Windows could not confirm removal of the Git Tracker daily task. Check Task Scheduler." /SD IDOK
    ${EndIf}
  ${EndIf}
!macroend
