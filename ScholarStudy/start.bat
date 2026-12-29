@echo off
title ScholarStudy - Personal Study Companion
cd /d "%~dp0"
echo Starting ScholarStudy on http://localhost:4173 ...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1" -Port 4173
pause
