# FlyCraft 构建与验证

所有命令在仓库根目录运行。需要 Node.js 22 或更高版本。CUDA 模式适用于 Windows x64。GPU 运行程序使用 Windows 驱动接口，未提供 Linux 和 macOS GPU 启动器。

## 数据与 CPU

~~~powershell
npm test
npm run setup -- --download
npm run test:control
~~~

数据准备前，npm test 会跳过需要真实连接组的用例。准备完成后再运行 npm test 以覆盖这些检查。下载步骤可选。已持有指定压缩数据时，将其放到 `data/connectome.bin.gz` 后运行 `npm run setup`。脚本拒绝覆盖校验失败的数据。双击根目录 index.html 即可打开单体 CPU 世界。不要用通用静态服务器代替 CUDA 服务。

## 从源码生成 CUDA 程序

安装 Visual Studio 2022 C++ x64 构建工具、Windows SDK、Python 3、含 NVRTC 和对应 builtins DLL 的 NVIDIA CUDA Toolkit 及兼容驱动。使用已配置 x64 MSVC 的终端或默认路径下的 Build Tools。以下示例适用于 PowerShell，先确认 CUDA_PATH 指向所选工具包。

~~~powershell
$compiler = Get-ChildItem -LiteralPath "$env:CUDA_PATH\bin" -Filter 'nvrtc64*.dll' -Recurse |
  Where-Object Name -NotMatch '\.alt\.' | Select-Object -First 1
if (!$compiler) { throw '找不到 NVRTC' }
python cuda/compile.py $compiler.FullName network
python cuda/compile.py $compiler.FullName evolution
python cuda/compile.py $compiler.FullName fast
python cuda/compile.py $compiler.FullName development
python cuda/compile.py $compiler.FullName pulse
.\cuda\build.cmd
npm run test:cuda
npm start
~~~

对应产物为 cuda/network.ptx、cuda/evolution.ptx、cuda/worker.exe、cuda/colony.exe、cuda/fast.ptx 、cuda/fast.exe、cuda/development.ptx 、cuda/development.exe、cuda/pulse.ptx 和 cuda/pulse.exe。使用 compute_80 目标和 FP64。运行前应确认驱动支持所生成的 PTX。仅有 nvidia-smi 的 CUDA 版本信息不能证明系统已安装编译器。

服务绑定 127.0.0.1 的随机端口，默认打开本地 Chrome 或 Edge。也可以在终端运行 `node cuda/server.cjs --evolution --seed=1 --no-open` 后访问打印的本地地址；该选项会把日志归到 runs/tests。一个服务只管理一个会话。打开新的会话会重置旧会话。

构建过程会用 cuda/dev-host.cjs 与 cuda/pulse-host.cjs 生成独立的 *.generated.* 文件。初次构建或更新底层接口后要重新运行 cuda/build.cmd。不要在活跃批次期间覆盖可执行文件。
