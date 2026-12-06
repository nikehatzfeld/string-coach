@echo off
rem Installation unique : environnement Python + Demucs + Whisper (~1 a 2 Go).
cd /d "%~dp0"
where ffmpeg >/dev/null 2>/dev/null || (echo Installe d abord ffmpeg : winget install Gyan.FFmpeg & pause & exit /b 1)
py -3 -m venv venv 2>/dev/null || python -m venv venv
venv\Scripts\python -m pip install --upgrade pip
venv\Scripts\python -m pip install demucs faster-whisper soundfile
echo.
echo Installation terminee. Glisse maintenant ton dossier de musiques sur lancer.bat
pause
