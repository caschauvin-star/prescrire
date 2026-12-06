; Icône propre aux fichiers de projet .caz (page bleue avec un grand « P » et la main « OK »)
!macro NSIS_HOOK_POSTINSTALL
  WriteRegStr SHCTX "Software\Classes\Projet Prescrire\DefaultIcon" "" "$INSTDIR\caz.ico,0"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend
