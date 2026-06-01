@echo off
echo Starting 3D Model Catalog server...
echo.
echo Opening http://localhost:3000 in your browser...
echo Close this window to stop the server.
echo.
start "" /B node "D:\mygame\server.js"
timeout /t 2 /nobreak >nul
start http://localhost:3000
echo.
echo Server is running. Press any key to stop...
pause >nul
taskkill /f /im node.exe >nul 2>&1
