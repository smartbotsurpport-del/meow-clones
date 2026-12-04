@echo off
setlocal
cd /d "%~dp0"
echo MEOW CLONES
echo Main game: http://127.0.0.1:8080/index.html
echo Playtest:  http://127.0.0.1:8080/pretest.html
echo Press Ctrl+C to stop.
py -m http.server 8080 --bind 127.0.0.1
if errorlevel 1 pause
