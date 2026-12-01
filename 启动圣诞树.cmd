@echo off
setlocal
cd /d "%~dp0"
title Particle Noel
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo 未找到 Node.js，正在尝试使用 Python...
  echo.
  start "" powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Milliseconds 800; Start-Process 'http://localhost:4173/'"
  where py >nul 2>nul
  if not errorlevel 1 (
    py -m http.server 4173 --bind 127.0.0.1
    goto :end
  )
  python -m http.server 4173 --bind 127.0.0.1
  goto :end
)
node server.mjs
:end
echo.
echo 本地服务器已停止。按任意键关闭窗口。
pause >nul
