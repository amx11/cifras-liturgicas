@echo off
title Cifra Orante
rem Se ja esta aberto, so abre o navegador. Se a porta 8765 e de outro programa, avisa em vez de abrir o programa errado.
curl -s -m 3 http://localhost:8765/ 2>nul | findstr /C:"Cifra Orante" >nul && (start "" http://localhost:8765 & exit /b)
netstat -ano | findstr /R /C:":8765 .*LISTENING" >nul && (echo A porta 8765 esta sendo usada por outro programa. Feche esse programa e abra o Cifra Orante de novo. & pause & exit /b)
echo Iniciando o Cifra Orante... (feche esta janela para desligar)
start "" http://localhost:8765
wsl --cd "%~dp0" node server/servidor.mjs
pause
