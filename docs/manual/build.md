# Setup and build / 安装与构建

Use Node.js 22 or later. Run commands from the repository root.

安装 Node.js 22 或更高版本，所有命令在仓库根目录运行。

## CPU

~~~powershell
npm run setup -- --download
npm test
~~~

Open `index.html`. If you already have the [specified dataset](../../THIRD_PARTY.md), put it in `data/connectome.bin.gz` and run `npm run setup` without the download flag. Tests that need missing data are skipped.

打开 `index.html`。已有[指定数据](../../THIRD_PARTY.md)时，将文件放在 `data/connectome.bin.gz`，直接运行 `npm run setup`。缺少数据时会跳过依赖这些文件的测试。

## Windows CUDA

Install the NVIDIA driver, CUDA Toolkit with NVRTC, Visual Studio 2022 x64 C++ Build Tools, Windows SDK and Python 3. In PowerShell, locate the compiler.

安装 NVIDIA 驱动、包含 NVRTC 的 CUDA Toolkit、Visual Studio 2022 x64 C++ 构建工具、Windows SDK 和 Python 3。在 PowerShell 中定位编译器。

~~~powershell
$compiler = Get-ChildItem "$env:CUDA_PATH\bin" -Recurse -Filter 'nvrtc64*.dll' |
  Where-Object Name -NotMatch '\.alt\.' | Select-Object -First 1
if (!$compiler) { throw 'NVRTC not found' }
~~~

For headless training, continue with [training setup](training.md). For the interactive CUDA modes, run the following commands.

无头训练请转到[训练配置](training.md)。交互式 CUDA 模式请继续执行以下命令。

~~~powershell
python cuda/compile.py $compiler.FullName network
python cuda/compile.py $compiler.FullName evolution
python cuda/compile.py $compiler.FullName fast
python cuda/compile.py $compiler.FullName development
python cuda/compile.py $compiler.FullName pulse
.\cuda\build.cmd
npm run test:cuda
npm run demo
~~~
