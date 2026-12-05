@echo off
cd /d "%~dp0"
call npm exec --yes --package=wrangler@4.171.0 --package=firebase-tools@15.38.1 -- node setup.mjs
if errorlevel 1 echo Setup did not finish. You can run this file again.
pause
