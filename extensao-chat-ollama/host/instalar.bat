@echo off
rem Instala o host nativo da extensao "Chat MedGemma (Ollama)" no Windows.
setlocal
set NAME=com.chat_ollama.launcher
set EXT_ID=bkdpocabhlahoabnmlndabelgmpheieb
set DIR=%~dp0
set MANIFEST=%DIR%%NAME%.json

where python >nul 2>nul
if errorlevel 1 (
  where py >nul 2>nul
  if errorlevel 1 (
    echo Python 3 nao encontrado. Instale em https://www.python.org/downloads/ marcando "Add python.exe to PATH".
    pause
    exit /b 1
  )
)

set "HOSTPATH=%DIR%ollama_host.bat"
set "HOSTPATH=%HOSTPATH:\=\\%"
> "%MANIFEST%" (
  echo {
  echo   "name": "%NAME%",
  echo   "description": "Liga o servidor do Ollama para a extensao Chat MedGemma",
  echo   "path": "%HOSTPATH%",
  echo   "type": "stdio",
  echo   "allowed_origins": ["chrome-extension://%EXT_ID%/"]
  echo }
)

reg add "HKCU\Software\Google\Chrome\NativeMessagingHosts\%NAME%" /ve /t REG_SZ /d "%MANIFEST%" /f >nul
reg add "HKCU\Software\Microsoft\Edge\NativeMessagingHosts\%NAME%" /ve /t REG_SZ /d "%MANIFEST%" /f >nul
reg add "HKCU\Software\BraveSoftware\Brave-Browser\NativeMessagingHosts\%NAME%" /ve /t REG_SZ /d "%MANIFEST%" /f >nul

echo Pronto! Host instalado. Feche e reabra a janela de chat da extensao.
pause
