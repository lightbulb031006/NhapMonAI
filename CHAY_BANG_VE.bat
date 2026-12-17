@echo off
rem =====================================================================
rem  Bang ve AI - BAM DUP FILE NAY de chay tren may cua ban.
rem  Lan dau: tu cai Python + thu vien vao thu muc .runtime (can mang, ~2-5 phut).
rem  Tu lan sau: mo ngay. Dong cua so den nay la tat Bang ve.
rem =====================================================================
chcp 65001 >nul
setlocal
title Bang ve AI - dang chay tren may nay
cd /d "%~dp0"

if not exist "manage.py" (
  echo.
  echo  [LOI] Ban dang mo file nay ngay trong file ZIP.
  echo        Hay bam chuot phai vao file ZIP ^> "Extract All" / "Giai nen tat ca",
  echo        roi vao thu muc vua giai nen va bam dup lai CHAY_BANG_VE.bat
  echo.
  pause
  exit /b 1
)

set "PY=%~dp0.runtime\python\python.exe"
rem Khong chi kiem tra co python.exe: lan cai truoc bi ngat giua chung (dong cua so, mat mang) se de lai python.exe
rem ma chua co thu vien -> loi "No module named 'django'". Thieu Django / PyTorch / OpenCV thi cai lai.
set "NEED_INSTALL=0"
if not exist "%PY%" set "NEED_INSTALL=1"
if "%NEED_INSTALL%"=="0" (
  "%PY%" -c "import django, torch, cv2, scipy" >nul 2>&1
  if errorlevel 1 set "NEED_INSTALL=1"
)
if "%NEED_INSTALL%"=="1" (
  echo.
  echo  Dang cai dat Python + thu vien ^(Django, PyTorch ~200 MB^) vao .runtime, vui long doi 5-15 phut...
  echo  KHONG dong cua so nay khi dang cai.
  echo.
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\cai_dat_lan_dau.ps1"
  if errorlevel 1 (
    echo.
    echo  [LOI] Cai dat chua xong. Xem chi tiet trong file .runtime\cai_dat.log
    echo        Kiem tra mang Internet roi bam dup lai file nay.
    pause
    exit /b 1
  )
)

"%PY%" "%~dp0scripts\chay_tren_may.py"
if errorlevel 1 pause
endlocal
