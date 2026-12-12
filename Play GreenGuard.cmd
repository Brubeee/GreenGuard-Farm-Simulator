@echo off
setlocal
cd /d "%~dp0"
title GreenGuard - Local farm simulator
python serve.py %1
if errorlevel 1 pause
