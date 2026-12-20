; Jusqu'à la v1.1.1, l'appli s'installait sous le nom de produit « card-manager ».
; Le nouveau nom « CardManager » ouvre une autre entrée Windows : sans ce crochet,
; l'ancienne copie resterait installée à côté. On la désinstalle en silence avant
; d'installer. Les données ne bougent pas : elles suivent l'identifiant
; com.card-manager.app, et la désinstallation silencieuse ne les supprime pas.
!macro NSIS_HOOK_PREINSTALL
  Push $R9
  ReadRegStr $R9 SHCTX "Software\Microsoft\Windows\CurrentVersion\Uninstall\card-manager" "InstallLocation"
  ${If} $R9 != ""
    ; la valeur est écrite entre guillemets
    StrCpy $R9 $R9 -1 1
    ${If} ${FileExists} "$R9\uninstall.exe"
      ExecWait '"$R9\uninstall.exe" /S _?=$R9'
      Delete "$R9\uninstall.exe"
      RMDir "$R9"
    ${EndIf}
  ${EndIf}
  Pop $R9
!macroend
