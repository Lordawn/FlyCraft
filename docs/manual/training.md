# 三世界训练与统计

[使用手册](README.md) · [构建说明](build.md)

## 训练配置

每个世界为 64 × 64 格，独立初始化 32 个脑。每轮随机指定 16 雄、16 雌，轮内及复活时不变。每轮 240 模拟秒，包含 4,800 个环境步，每步 5 个 10 毫秒神经子步。训练使用 FP64、134,178 个神经元和 2,698,236 条原始连接。

| 标签 | 存档目录（位于 runs/training/） | 课程 |
|---|---|---|
| A 综合训练 | general-trio-01 | 自由、农业、水利、制造、建筑、繁殖、携卵、战斗、进食 |
| B 分阶段拾放 | staged-trio-01 | 前 100 轮仅强化成功拾取与放下，锁定生命和体能等状态 |
| C 自主探索 | explore-trio-01 | 首轮和每四轮自由生存，其余轮次动态选课 |

## 准备和启动

先按 [构建说明](build.md) 准备数据和编译环境。完整训练另需以下本地文件，基础 setup 不会自动下载这两份注释。

- data/annotations/neurons.csv.gz
- data/annotations/Supplemental_file1_neuron_annotations.tsv

确认两份注释与连接组的神经元 ID 和顺序匹配。接线配置位于 training/config/wiring.json，包含输入地址和动作读出数量范围。请保留文件和数组顺序。使用构建说明中的 PowerShell 会话执行下列命令。已有对应构建时跳过前两行。训练期间不要重新编译或更改训练源码。

~~~powershell
.\training\general\build-index.cmd $compiler.FullName
.\training\staged\build-index.cmd $compiler.FullName
npm run train
~~~

保持监控进程运行。每轮交替保存两份权重库中的一份。第 10 轮及其整数倍进行冻结对照，第 100 轮进行未训练组与训练组自然投放，无补给、无复活，最长各 1,800 模拟秒。评估完成后才更新已完成轮数。

## 查看统计

浏览器打开 runs/training/behaviors/index.html。点击顶部标签切换世界，可分别收藏带有 #general、#staged、#explore 后缀的地址。每次只显示一个世界，切换时保留本页各自的选择。

1. 查看当前阶段、进度、上一轮训练倍速和阶段内事件。冻结对照单次 1,800 步，自然投放上限 36,000 步。评估事件不计入训练统计。
2. 选择累计、近十轮或上一轮。各范围只包含本世界已完成轮次。选择行为计数、意图步、有效强化、读出放电或可执行时激活步。
3. 选择行为查看 01–32 号脑的分布。悬停读取精确数值。均值为总数除以 32，含零值个体。每脑每轮再除以所选轮数。覆盖为非零脑数。
4. 点击「导出本世界逐脑 CSV」下载该世界所选时间范围和指标下的全部行为，包含脑编号与接线摘要。
5. 页面约每 10 秒刷新。底部硬件数据为整机采样。超过 35 秒未更新时检查监控进程及 trio.err。打开过旧版页面时请刷新一次。

## 存档和暂停

各路线目录的 batch.json 为批次状态。每个目录内的 A/ 均指该路线唯一的世界。progress.json 为当前阶段，round-N.json 为单轮统计，funnel-N.json 为逐脑事件，state.json 指向有效权重库。请勿手动修改这些文件。

在目标路线目录创建名为 pause 的空文件可请求轮末暂停。等待 batch.json 显示 paused 且进程退出。移走该标记后，在监控进程运行时仅执行对应的一条恢复命令。

~~~powershell
node training/general/start.cjs --resume
node training/staged/start.cjs --resume
node training/general/start.cjs --explore --resume
~~~

以上依次对应 A、B、C。若监控已退出，先运行 node scripts/trio.cjs。不要重复启动正在运行的路线。
