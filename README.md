# 循迹 · Arduino 实验室

整个文件夹可一起复制或作为一个仓库使用。V1 和 V2 可以分别启动，也可以同时运行。

| 版本 | Windows 启动文件 | 本机地址 |
| --- | --- | --- |
| V1 引导式调试 | 启动循迹实验台.cmd | [打开 V1](http://127.0.0.1:8765/) |
| V2 自由搭建 | 启动循迹第二版.cmd | [打开 V2](http://127.0.0.1:8766/) |

双击 **启动循迹.cmd** 可选版本。若电脑上仍在运行旧目录的服务，先保存工程并停止对应服务，再启动此目录中的版本，否则浏览器会复用原来的端口。停止会清除该进程中的服务凭据。

## 换电脑运行

安装 Python 3.10 或以上版本及 AVR-GCC 工具链，无需安装 npm 依赖或额外 Python 包。默认编译器路径为 `D:\ProgramEnv\mind+\Arduino\hardware\tools\avr\bin`。若位置不同，在 PowerShell 中进入本目录，按实际路径修改第一行，再运行启动器。

```powershell
$env:AVR_BIN = 'C:\你的工具链目录\avr\bin'
& '.\启动循迹.cmd'
```

编译器目录应包含 avr-gcc.exe、avr-g++.exe 和 avr-objcopy.exe。启动后可在对应版本的 /setup 页面配置模型或 Wokwi CI。本机仿真无需令牌。浏览器内的个人工程和对话不会随文件夹迁移，V2 可通过工程菜单导出并导入工程。

## 文件结构

**复制或提交项目时，请保留整个根目录。** V2 可以单独启动，但仍会读取仓库根目录中的文件。下面列出项目源码、启动脚本和测试，第三方库只展开到主要目录。

```text
trace-live/
├── README.md                       # 两个版本的运行方法和项目结构
├── .gitignore                      # 忽略 Python 缓存、本地环境文件和临时输出
├── 启动循迹.cmd                    # 统一入口，按 1 启动 V1，按 2 启动 V2
├── 启动循迹实验台.cmd              # 直接启动 V1
├── 启动循迹第二版.cmd              # 直接启动 V2
├── 循迹-Arduino调试实验室.html     # V1 主页面，包含界面、样式和引导式实验逻辑
├── V1.md                           # V1 使用说明、仿真边界和测试方法
├── server.py                       # V1 服务入口，提供 HTTP 服务和模型接口
├── firmware.py                     # AVR 编译工具、V1 仿真流程和云端波形解析
├── setup.html                      # 两个版本共用的模型与 Wokwi CI 设置页
├── bridge.js                       # 将 V1 页面接入编译、仿真和助教服务
├── avr-worker.js                   # V1 在浏览器后台运行 Uno 固件
├── tools/
│   ├── dependencies.py             # 下载并校验共用的第三方依赖
│   └── wokwi-cli.exe               # Windows 版 Wokwi 命令行工具
├── vendor/
│   ├── arduino-avr/                # Arduino AVR 核心源码和开发板配置
│   │   ├── cores/arduino/          # 数字读写、串口、定时等核心函数
│   │   ├── variants/standard/      # Uno 引脚映射 pins_arduino.h
│   │   └── platform.txt            # Arduino AVR 平台配置
│   └── avr8js/                     # 浏览器端 AVR 仿真库，运行模块在 dist/esm/
├── tests/
│   ├── test_runtime.py             # 后端单元测试
│   ├── browser.cjs                 # V1 浏览器与本机仿真测试
│   └── cloud.cjs                   # 真实模型和 Wokwi CI 联调，可能消耗额度
├── trace-v2/                       # V2 自由搭建工作台
│   ├── README.md                   # V2 操作说明、快捷键和测试方法
│   ├── 工作台预览.png              # 工作台运行截图
│   ├── studio.py                   # V2 服务入口，处理自由编译、云端采样和助教请求
│   ├── deps.py                     # 下载并校验 V2 前端依赖
│   ├── web/                        # V2 浏览器界面
│   │   ├── index.html              # 页面布局和控件
│   │   ├── studio.css              # 样式和不同屏幕尺寸下的布局
│   │   ├── icons.js                # 界面图标
│   │   ├── app.js                  # 编辑器、工程保存、运行控制、串口和助教对话
│   │   ├── project.js              # 元件定义、示例工程和接线数据校验
│   │   ├── canvas.js               # 元件拖放、旋转、布线、撤销和重做
│   │   ├── nets.js                 # 面包板连通关系、电阻分压和 LED 亮度计算
│   │   ├── cpu.js                  # 在浏览器后台执行固件，处理串口、按钮和电位器
│   │   ├── scope.js                # 引脚波形绘制与采样读数
│   │   └── vendor/                 # CodeMirror 编辑器、Wokwi Elements 元件和许可文件
│   └── tests/
│       ├── smoke.cjs               # 检查页面启动和示例串口输出
│       ├── user-flow.cjs           # 测试接线、编译、串口和交互元件
│       ├── board.cjs               # 测试画布操作与工程导入导出，生成待检查的示例电路
│       ├── diagrams.py             # 用 Wokwi CLI 检查 board.cjs 生成的电路
│       └── electrical.mjs          # 测试面包板、分压、上拉和开关等电路行为
└── tmp/                            # 测试截图、示例电路和依赖下载临时文件
    └── .gitkeep                    # 让 Git 保留空目录
```

## 两个版本如何共用文件

- **V1** 启动 [server.py](server.py) 后，从仓库根目录读取 [主页面](循迹-Arduino调试实验室.html)，再注入 [bridge.js](bridge.js)。移动或重命名根目录中的 HTML 会影响 V1 启动。
- **V2** 启动 [studio.py](trace-v2/studio.py) 后，加载 [web/index.html](trace-v2/web/index.html)，并从仓库根目录 导入 `server.py` 和 `firmware.py`。无需先启动 V1。若要沿用 V1 已连接的模型，需保持 V1 服务运行。
- **编译与仿真** 两个版本都使用 `vendor/` 下的 Arduino 核心源码和 AVR8js。AVR-GCC 编译器需要在电脑上单独安装，路径见上方“换电脑运行”。

详细操作与测试步骤见 [V1 使用说明](V1.md) 和 [V2 使用说明](trace-v2/README.md)。
