# Cai dat lan dau tren may hoc sinh (CHAY_BANG_VE.bat goi file nay khi chua co .runtime\python).
# Tai Python ban "embeddable" (khong can quyen admin, khong dung vao may), roi cai thu vien vao .runtime.
# Chi dung chu khong dau de PowerShell 5.1 doc dung tren moi may Windows.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'   # thanh tien trinh lam Invoke-WebRequest cham gap nhieu lan
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$PyVersion = '3.11.9'
$Root = Split-Path -Parent $PSScriptRoot
$Runtime = Join-Path $Root '.runtime'
$PyDir = Join-Path $Runtime 'python'
$Tmp = Join-Path $Runtime 'tai_ve'

function Step($msg) { Write-Host "  - $msg" }
$Log = Join-Path $Runtime 'cai_dat.log'

# Chay python/pip qua cmd va gop stderr vao stdout: PowerShell 5.1 + ErrorActionPreference=Stop coi MOI dong pip ghi ra
# stderr (canh bao) la loi va dung giua chung, de lai python.exe chua co thu vien. Toan bo dau ra ghi them vao cai_dat.log.
function Run($exe, $argline) {
    cmd /c "`"$exe`" $argline 2>&1" | Tee-Object -FilePath $Log -Append | Out-Host
    return $LASTEXITCODE
}

try {
    if (-not [Environment]::Is64BitOperatingSystem) { throw 'May nay la Windows 32-bit, chua ho tro.' }
    New-Item -ItemType Directory -Force -Path $Tmp | Out-Null
    Set-Content -Path $Log -Value "Cai dat luc $(Get-Date)" -Encoding UTF8
    $py = Join-Path $PyDir 'python.exe'
    # Lan cai truoc bi ngat giua chung (Ctrl+C, dong cua so, mat mang) ma Python + pip van con -> CAI TIEP, khong tai lai tu dau.
    $resume = (Test-Path $py) -and ((Run $py "-m pip --version") -eq 0)
    if ($resume) {
        Step 'Da co Python + pip tu lan truoc: cai tiep cac thu vien con thieu...'
    } else {
        if (Test-Path $PyDir) { Remove-Item -Recurse -Force $PyDir }

        Step "Tai Python $PyVersion (khoang 11 MB)..."
        $zip = Join-Path $Tmp "python-$PyVersion-embed-amd64.zip"
        Invoke-WebRequest -UseBasicParsing -Uri "https://www.python.org/ftp/python/$PyVersion/python-$PyVersion-embed-amd64.zip" -OutFile $zip
        Expand-Archive -Path $zip -DestinationPath $PyDir -Force

        # Ban embeddable chi tim thu vien theo file ._pth: them site-packages va thu muc goc du an (..\..).
        $pth = Get-ChildItem -Path $PyDir -Filter 'python*._pth' | Select-Object -First 1
        $zipName = ($pth.BaseName) + '.zip'
        Set-Content -Path $pth.FullName -Encoding Ascii -Value @($zipName, '.', 'Lib\site-packages', '..\..', 'import site')

        Step 'Tai trinh cai thu vien (pip)...'
        $getpip = Join-Path $Tmp 'get-pip.py'
        Invoke-WebRequest -UseBasicParsing -Uri 'https://bootstrap.pypa.io/get-pip.py' -OutFile $getpip
        if ((Run $py "`"$getpip`" --no-warn-script-location --disable-pip-version-check") -ne 0) { throw 'Khong cai duoc pip.' }
    }

    # PyTorch ban CPU (khong can card NVIDIA, nhe hon ban CUDA nhieu lan) cho model tu train.
    if ((Run $py "-c `"import torch`"") -eq 0) {
        Step 'PyTorch da co san, bo qua.'
    } else {
        Step 'Cai PyTorch ban CPU (khoang 200 MB, co the mat vai phut)...'
        if ((Run $py "-m pip install --no-warn-script-location --disable-pip-version-check torch --index-url https://download.pytorch.org/whl/cpu") -ne 0) { throw 'Khong cai duoc PyTorch.' }
    }

    Step 'Cai thu vien cho Bang ve (Django, OpenCV, SciPy...)...'
    $req = Join-Path $Root 'requirements.txt'
    if ((Run $py "-m pip install --no-warn-script-location --disable-pip-version-check -r `"$req`"") -ne 0) { throw 'Khong cai duoc thu vien.' }
    if ((Run $py "-c `"import django, torch, cv2, scipy; print('OK', torch.__version__)`"") -ne 0) { throw 'Cai xong nhung chua import duoc thu vien.' }

    Remove-Item -Recurse -Force $Tmp -ErrorAction SilentlyContinue
    Step 'Cai dat xong!'
    exit 0
}
catch {
    Write-Host ''
    Write-Host "  [LOI] $($_.Exception.Message)" -ForegroundColor Red
    Add-Content -Path $Log -Value "[LOI] $($_.Exception.Message)" -ErrorAction SilentlyContinue
    # Giu lai Python + thu vien da cai: lan sau CHAY_BANG_VE.bat se cai tiep phan con thieu.
    exit 1
}
