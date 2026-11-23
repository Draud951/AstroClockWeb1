@echo off
rem Run the web app on this computer: http://localhost:8000  (README step 3)
rem Close this window to stop it.
cd /d "%~dp0"
start "" http://localhost:8000
"..\AstroClock\.venv\Scripts\python.exe" -m http.server 8000
