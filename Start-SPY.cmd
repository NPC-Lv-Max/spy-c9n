@echo off
setlocal
pushd "%~dp0" || exit /b 1
node -e "process.exit(parseInt(process.versions.node,10)<20 ? 1 : 0)" 2>nul
if errorlevel 1 (
  echo Install Node.js 20 or newer from https://nodejs.org/ and start again.
  goto done
)
node -e "require('socket.io');require('qrcode')" 2>nul
if errorlevel 1 (
  call npm ci --omit=dev --no-fund --no-audit
  if errorlevel 1 goto done
)
echo Use the LAN address on your computer and phones on the same Wi-Fi. Leave this window open.
node server.cjs
:done
popd
pause
