@echo off
title FGX Strategy Library
cd /d "%~dp0"

if not exist node_modules (
    echo Instalando dependencias, un momento...
    call npm install
)

echo.
echo Arrancando FGX Strategy Library...
echo Se abrira sola en el navegador en unos segundos. NO cierres esta ventana mientras la uses.
echo.

start "" cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:3000"
call npm start

pause
