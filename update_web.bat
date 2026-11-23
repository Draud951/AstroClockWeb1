@echo off
rem Update the web app from the desktop project (..\AstroClock), see README step 5.
cd /d "%~dp0"
"..\AstroClock\.venv\Scripts\python.exe" tools\update_web.py
pause
