@echo off
chcp 65001 >nul
setlocal EnableExtensions
title CardioNote - Khoi dong Frontend va Backend

set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"
cd /d "%ROOT%"

echo ==========================================
echo   CardioNote - Khoi dong nhanh he thong
echo ==========================================
echo.

:: 1. Kiem tra node_modules
if exist "node_modules\" goto :has_node_modules
echo [1/3] Chua thay node_modules. Dang cai dat npm install...
call npm install
if errorlevel 1 goto :npm_failed
goto :check_backend

:npm_failed
echo [LOI] npm install that bai!
pause
exit /b 1

:has_node_modules
echo [1/3] Da co node_modules.

:check_backend
:: 2. Khoi dong Backend STT/NER neu da cai .venv-stt va cong 8765 chua ban
if not exist ".venv-stt\Scripts\python.exe" goto :skip_backend
netstat -ano | findstr /R /C:":8765 .*LISTENING" >nul 2>&1
if not errorlevel 1 goto :backend_running

if not exist ".tmp\" mkdir ".tmp"
if not exist "logs\" mkdir "logs"
echo [2/3] Dang mo Backend STT/NER tai http://127.0.0.1:8765 ...
start "CardioNote Backend" /D "%ROOT%" cmd /k "set PYTHONUTF8=1&& set HF_HUB_OFFLINE=1&& set TEMP=%ROOT%\.tmp&& set TMP=%ROOT%\.tmp&& .venv-stt\Scripts\python.exe -m uvicorn stt.api:app --host 127.0.0.1 --port 8765"
goto :check_frontend

:backend_running
echo [2/3] Backend STT/NER da dang chay tai http://127.0.0.1:8765.
goto :check_frontend

:skip_backend
echo [2/3] Chua co .venv-stt - Bo qua Backend STT/NER, chi chay Web mock/rule.
echo       Neu can STT/NER local, hay chay mot lan: npm run stt:setup

:check_frontend
:: 3. Khoi dong Frontend Next.js neu cong 3000 chua ban
netstat -ano | findstr /R /C:":3000 .*LISTENING" >nul 2>&1
if not errorlevel 1 goto :frontend_running

echo [3/3] Dang mo Frontend Next.js tai http://localhost:3000 ...
start "CardioNote Frontend" /D "%ROOT%" cmd /k "set STT_BACKEND_URL=http://127.0.0.1:8765&& npm run dev"
goto :wait_frontend

:frontend_running
echo [3/3] Frontend Next.js da dang chay tai http://localhost:3000.

:wait_frontend
echo.
echo Dang cho Frontend san sang tai http://localhost:3000 ...
powershell -NoProfile -Command "for ($i = 0; $i -lt 30; $i++) { try { $r = Invoke-WebRequest -Uri 'http://localhost:3000' -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -ge 200) { break } } catch {}; Start-Sleep -Milliseconds 1000 }"
start "" "http://localhost:3000"
echo Hoan tat! Ban co the dong cua so nay; cua so Frontend/Backend van tiep tuc chay.
pause
