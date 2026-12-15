@echo off
setlocal
title Paçoca Manager - Inicializador

set "PASTA_FRONTEND=%~dp0frontend"
set "URL=http://127.0.0.1:5501/login.html"
set "PORTA=5501"

:: Verifica se o frontend existe
if not exist "%PASTA_FRONTEND%\login.html" (
    echo ERRO: Nao encontrei frontend\login.html.
    echo Coloque este arquivo .bat na pasta principal do Paçoca Manager.
    echo.
    pause
    exit /b 1
)

:: Verifica se o Python esta instalado
where python >nul 2>nul
if errorlevel 1 (
    echo ERRO: Python nao foi encontrado no PATH.
    echo Instale o Python ou ajuste o comando deste arquivo.
    echo.
    pause
    exit /b 1
)

:: Verifica se a porta ja esta em uso
netstat -ano | findstr /r /c:":%PORTA% .*LISTENING" >nul

if not errorlevel 1 (
    echo O servidor ja esta em execucao.
    echo Abrindo o Paçoca Manager...
    start "" "%URL%"
    exit /b 0
)

:: Inicia o servidor
echo.
echo ==========================================
echo       INICIANDO O PACOCA MANAGER
echo ==========================================
echo.
echo Iniciando servidor local...

start "Paçoca Manager - Servidor local" cmd /k python -m http.server %PORTA% --bind 127.0.0.1 --directory "%PASTA_FRONTEND%"

:: Aguarda o servidor ficar disponivel
echo Aguardando o servidor iniciar...

set "TENTATIVAS=0"

:AGUARDAR
timeout /t 1 /nobreak >nul

set /a TENTATIVAS+=1

powershell -NoProfile -Command "try { $r = Invoke-WebRequest -Uri '%URL%' -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>nul

if not errorlevel 1 goto ABRIR

if %TENTATIVAS% GEQ 15 goto ERRO_SERVIDOR

goto AGUARDAR

:ABRIR
echo.
echo Servidor iniciado com sucesso!
echo Abrindo o Paçoca Manager...
start "" "%URL%"
echo.
echo Paçoca Manager pronto para uso.
exit /b 0

:ERRO_SERVIDOR
echo.
echo ERRO: O servidor nao respondeu dentro do tempo esperado.
echo Verifique a janela do servidor local.
echo.
pause
exit /b 1