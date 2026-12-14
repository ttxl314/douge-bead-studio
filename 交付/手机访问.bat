@echo off
chcp 65001 >nul
cd /d "%~dp0"
copy /Y "豆格-拼豆图纸转换器.html" "index.html" >nul
where python >nul 2>nul
if errorlevel 1 (
  echo [豆格] 未找到 Python，请安装 Python 3，或按「手机访问说明.txt」用 npx serve。
  pause
  exit /b 1
)
echo [豆格] 正在启动本地预览服务...
echo 电脑本机：http://localhost:8080/
echo 手机（同一 Wi-Fi）：http://电脑局域网IP:8080/
echo 查 IP：在命令行运行 ipconfig，找 IPv4 地址；首次运行如弹出防火墙提示请允许。
echo 关闭服务：在此窗口按 Ctrl+C。
python -m http.server 8080
