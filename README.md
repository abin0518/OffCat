# 下班了吗？ · 打工人桌面伴侣 1.0.0

适用于 Windows 10/11 x64。首次发布候选版，应用及安装程序尚未代码签名。分发前请完成下方实机检查。安装前可用 PowerShell 的 Get-FileHash 核对 SHA256.txt。

## 安装与使用

- 安装版双击安装，按当前用户安装到 %LOCALAPPDATA%\Programs\OffCat，生成桌面及开始菜单快捷方式。更新或卸载前先右键托盘退出程序。卸载保留数据。
- 便携版先完整解压到本地文件夹，再双击「下班了吗.exe」。请保持目录内文件完整。移动前先关闭开机启动，在新路径运行后重新开启。
- 两版都包含微软 WebView2 x64 离线运行时安装程序。如果电脑没有 WebView2，安装版会执行运行时安装，便携版会询问。便携版免安装应用本身，缺少运行时时仍需要安装系统组件。已经有 WebView2 时请保持它更新。
- 拖动顶栏移动窗口，拖动边缘调整大小。图钉切换置顶，减号隐藏到托盘，左键托盘图标恢复，右键菜单退出。窗口位置及尺寸在正常退出时保存。
- 从右上角进入设置，先填月薪并保存。排班、工时、午休、临时休假和调休补班可自行设置。午休起止相同表示不午休。大小周请选择任意一个单休周内的日期，周一为每周首日。节假日由用户手动录入，指定日期优先于每周规则。
- 「加班续命」输入当天总分钟数，重复保存会替换，选取消加班再保存可清零。休息日加班请先设置补班。统计使用计划时长。V1 只支持当天结束的班次。

## 计算规则

使用电脑本地日期和时间。倒计时为距离下班的实际钟表时间，包含午休，进度按有效工时计算。工资估算为月薪除以当月排班天数，再按当天有效工时比例计算。本月累计包含当月此前的工作日及今天已赚金额。午休和加班不增加工资，没有排班时收入为零。改变月薪、班次或排班会重新计算当月估算值。发薪日为自然月最后一天，按日历天计，发薪当天显示今天发薪。未计算税费、奖金、考勤扣款及加班费。

## 本地数据

数据库在 %LOCALAPPDATA%\cn.offcat.companion\offcat.sqlite，首次启动自动创建。不同 Windows 账户各自独立。同一账户的安装版和便携版共用数据，同时只运行一个实例。设置页可导出和恢复 JSON，恢复前先备份当前数据，确认后覆盖。数据库和备份是明文，包含工资，请勿随软件分发。自启动与窗口几何信息为本机状态，不随备份迁移。删除本地数据前请先正常退出并备份。

## Windows 构建

使用 Windows 10/11 x64、Node.js 24、Rust stable MSVC x64（建议 1.93 或更新）、Visual Studio 2022 C++ 桌面开发工具、Windows SDK、Python 3.11+、NSIS 3.11 Unicode 与 WebView2。将 makensis 和 python 加入 PATH。首次构建需网络获取依赖。解压源码至可写目录，在项目根目录的 PowerShell 执行：

    .\build.ps1

脚本按锁文件安装依赖，运行前端测试、前端构建、Rust 测试及正式编译，下载并检查微软运行时的签名，再用 NSIS 和 Python 打包。输出位于 release 目录。运行时也可预放在 stage/WebView2.exe。Windows 构建脚本尚待实机运行验证。

本次交叉构建使用 Linux、Rust 1.93、MinGW-w64、NSIS 和 Python。需预装对应的 mingw-w64 gcc、windres、NSIS，配置 WebView2 离线安装程序。执行：

    npm ci
    npm test
    npm run build
    rustup target add x86_64-pc-windows-gnu
    cargo build --locked --release --target x86_64-pc-windows-gnu --manifest-path src-tauri/Cargo.toml
    mkdir -p stage
    curl -fL 'https://go.microsoft.com/fwlink/?linkid=2124701' -o stage/WebView2.exe
    python3 release.py src-tauri/target/x86_64-pc-windows-gnu/release

GNU 构建需一起分发 x64 WebView2Loader.dll，MSVC 默认静态链接加载器。源码包不含依赖缓存、数据库、备份或运行时二进制文件。

## 实机验收清单（待执行）

1. 分别在 Windows 10、11 x64 测试安装和完整卸载，在有和没有 WebView2 的环境断网启动。检查系统安全提示。
2. 在第二台电脑上完整解压便携版运行，验证缺运行时提示、中文路径、缩放及屏幕边缘拖动。
3. 用测试月薪验证上班、午休、下班前后读数。增加 60 分钟加班，确认下班时间与记录，清零后检查恢复。
4. 更改窗口位置、大小和置顶，开启自启动，退出后重启系统。检查登录启动、设置、托盘、数据库与窗口恢复，再关闭自启动。
5. 换 Windows 账户首次启动应为零工资和空记录。导出 JSON 到另一台电脑恢复，确认错误备份被拒绝且原数据完好。
