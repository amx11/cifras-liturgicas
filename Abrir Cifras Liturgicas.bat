@echo off
title Cifra Orante
echo Iniciando o Cifra Orante... (feche esta janela para desligar)
start "" http://localhost:8765
wsl --cd "%~dp0" node server/servidor.mjs
pause
