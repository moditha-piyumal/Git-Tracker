@echo off

REM === HARD-CODED PATH TO NODE 20 UNDER NVM ===
set NODE20="C:\Users\LENOVO\AppData\Local\nvm\v20.11.0\node.exe"

REM === PATH TO TRACKER DIRECTORY ===
set TRACKER_DIR="C:\Moditha_DevHub\1-Portfolio_Worthy_Projects\git-tracker-v2\tracker"

echo [%date% %time%] Starting Git-Tracker...

REM === GO TO THE TRACKER FOLDER ===
cd /d %TRACKER_DIR%

REM === RUN THE TRACKER USING NODE 20 ===
%NODE20% coreTracker.js

echo [%date% %time%] Git-Tracker finished with exit code %errorlevel%.

exit /b 0
