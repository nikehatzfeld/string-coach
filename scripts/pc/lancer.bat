@echo off
rem Glisse un dossier de musiques sur ce fichier (ou double-clique et colle le chemin).
cd /d "%~dp0"
rem ffmpeg installe par winget : son dossier n est connu de l Explorateur qu apres une reconnexion.
set "PATH=%PATH%;%LOCALAPPDATA%\Microsoft\WinGet\Links"
if "%~1"=="" (set /p "DOSSIER=Glisse ici le dossier de tes musiques puis Entree : ") else (set "DOSSIER=%~1")
set "DOSSIER=%DOSSIER:"=%"
venv\Scripts\python prepare_songs.py "%DOSSIER%" %2 %3 %4 %5
pause
