# 三世界训练与监控

[使用手册](README.md) · [安装与构建](build.md) · [模型许可](../../MODEL_LICENSE.md)

## 启动条件

使用 Windows x64、Node.js 22 或更高版本、兼容的 NVIDIA GPU 与驱动。按构建说明准备连接组、MSVC、Windows SDK 和 NVRTC。以下两个注释文件需要自行按上游许可取得，基础安装不会下载。请确认使用 [第三方来源](../../THIRD_PARTY.md) 所列连接组对应的版本和神经元索引。

| 文件位置 | 内容 |
|---|---|
| `data/connectome.bin.gz` | 连接组，可通过 `npm run setup -- --download` 准备 |
| `data/annotations/neurons.csv.gz` | 与连接组索引顺序一致的神经元表 |
| `data/annotations/Supplemental_file1_neuron_annotations.tsv` | 按神经元 ID 关联的 FlyWire 注释 |

训练输入和动作范围由 `training/config/wiring.json` 定义。保持文件及数组顺序不变。在构建说明已设置 `$compiler` 的 PowerShell 会话中执行以下命令。

~~~powershell
.\training\general\build-index.cmd $compiler.FullName
.\training\staged\build-index.cmd $compiler.FullName
npm test
~~~

## 按批次运行

一次只执行表中一条命令。第一批从连接组初始化。后两批需要同版本前一批的完整存档，包括个体映射、FP64 权重、结构、逐轮记录和投放结果。每批分别运行 100 轮，完成后停止。请勿在训练过程中更换代码、数据或编译产物。

| 命令 | 轮次 | 前置条件 |
|---|---:|---|
| `npm run train` | 1–100 | 已完成构建 |
| `npm run train:2` | 101–200 | 三个世界均完成第 100 轮及评估 |
| `npm run train:3` | 201–300 | 三个世界均完成第 200 轮及评估 |

每个世界为 64 × 64 格，32 个独立个体。每轮随机分配 16 雄、16 雌，轮内和复活时保持不变。每轮 240 模拟秒，含 4,800 个环境步，每步 5 个 10 毫秒神经子步。每脑保留 134,178 个神经元与 2,698,236 条原始连接，使用 FP64 神经计算。

| 世界 | 目录前缀 | 课程 |
|---|---|---|
| A 综合 | general | 自由生存、农业、水利、制造、建筑、繁殖、携卵、战斗、进食 |
| B 分阶段 | staged | 拾放训练，锁定体况，仅强化成功拾取和放下 |
| C 探索 | explore | 第一批自适应选课，第二批交替觅食、战斗、技能与自由活动，第三批使用四级自然过渡场景 |

自然过渡场景保持正常昼夜和自主移动。各级初始蝙蝠数依次为 4、8、12、16 只。前三档在部分出生点附近尝试放置果实，第四档不增加果实。每五轮包含两轮过渡、一轮移动觅食、一轮专项技能和一轮自由生存。

## 查看行为和投放结果

保持命令行进程运行，打开 [训练面板](../../runs/training/behaviors/index.html)。本地文件每 10 秒左右刷新。每 15 分钟记录一次统计。选项卡、图表和 CSV 均按世界分开，硬件数据为整机用量。

1. 用顶部标签切换世界。状态卡显示轮次、场景、当前步数和上一轮模拟倍速。冻结评估和投放结束后才增加已完成轮数。
2. 在趋势区选择批次和行为，可叠加最多四条曲线，查看逐轮值、近 5 或 10 轮均值。点按或悬停查看轮号和场景。按批次对齐时，表格只比较各批相同长度的区间。未完成轮次不补零。
3. 在个体区选择本批累计、近十轮或上一轮。均值含全部 32 只，覆盖为非零个体数。受孕次数按配对计，受孕参与按双方计。逐轮与逐脑 CSV 分别导出。
4. 每 10 轮执行冻结对照。每批末轮在自然世界分别投放未训练组和训练组，无补给、无复活，允许后代加入。每组最长 1,800 模拟秒，评估事件不计入训练曲线。

## 存档与恢复

存档位于 `runs/training/<前缀>-trio-<批号>/`，批号为 01、02、03。每个目录内的 `A/` 均表示该路线唯一的世界。`batch.json` 记录批次状态，`A/state.json` 指向轮换权重库。不要删除前一批的文件。

在目标路线目录创建名为 `pause` 的空文件可请求轮末暂停。等待状态变为 `paused` 且工作进程退出。恢复前移走标记，保持对应批次的监控进程运行。若已退出，先重新执行该批次的启动命令。只对仍处于暂停状态的路线执行恢复命令。

| 路线 | 第 1 批恢复命令 |
|---|---|
| A | `node training/general/start.cjs --resume` |
| B | `node training/staged/start.cjs --resume` |
| C | `node training/general/start.cjs --explore --resume` |

第二批使用 `node training/next/start.cjs general --resume`。第三批使用 `node training/next/start.cjs general --third --resume`。将 general 替换为 staged 或 explore 可恢复相应路线。若面板无读数，检查终端错误、输入文件和编译产物。
