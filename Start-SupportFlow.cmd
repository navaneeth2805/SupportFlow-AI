@echo off
cd /d "%~dp0"
node --env-file-if-exists=.env src/server/main.mjs
pause

