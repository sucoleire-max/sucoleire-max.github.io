@echo off
title Crear acceso directo de FGX Strategy Library
cd /d "%~dp0"
echo.
echo Creando el acceso directo "FGX Strategy Library" en el escritorio...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$d=[Environment]::GetFolderPath('Desktop'); $s=(New-Object -ComObject WScript.Shell).CreateShortcut($d+'\FGX Strategy Library.lnk'); $s.TargetPath='%~dp0iniciar.bat'; $s.WorkingDirectory='%~dp0'; $s.IconLocation='%~dp0fgx.ico,0'; $s.Description='FGX Strategy Library'; $s.Save()"
if errorlevel 1 (
  echo.
  echo No se pudo crear el acceso directo.
) else (
  echo.
  echo Listo. Ya tienes "FGX Strategy Library" con tu logo en el escritorio.
  echo Si no ves el icono nuevo enseguida, pulsa F5 en el escritorio.
)
echo.
pause
