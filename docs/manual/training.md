# Training / 训练

Use a fresh checkout for a new population. Training and interactive simulation use separate interfaces.

请在独立的干净目录中开始新种群训练。无头训练与交互模拟分别运行。

Complete [setup](build.md) through the NVRTC step. Use the same PowerShell session. Obtain the two annotation files under their upstream terms. Keep the original neuron order.

按[构建手册](build.md)准备数据并定位 NVRTC，继续使用同一 PowerShell 会话。请按上游许可取得以下两个文件并保留原神经元顺序。

| Source / 来源 | Local path / 放置路径 |
|---|---|
| [Flybrain](https://github.com/snedea/flybrain/tree/9191824d17871b7851645782d53d23f213ddb938/data) | `data/annotations/neurons.csv.gz` |
| [FlyWire v783](https://github.com/flyconnectome/flywire_annotations/tree/main/supplemental_files) | `data/annotations/Supplemental_file1_neuron_annotations.tsv` |

~~~powershell
.\training\general\build-index.cmd $compiler.FullName
.\training\staged\build-index.cmd $compiler.FullName
.\training\independent\fast.cmd $compiler.FullName sparse
npm test
npm run train
~~~

Each batch runs 100 rounds of 300 simulated seconds. Routes A (general), B (pickup and placement) and C (adaptive) each use four 64 × 64 worlds with eight flies per world. Each round reshuffles the 32 flies within each route. Every world has four males and four females.

每批 100 轮，每轮 300 模拟秒。A 综合、B 拾取与放下、C 自适应各有 4 个 64 × 64 世界。每轮在路线内重新分配 32 只果蝇，每世界 4 雄 4 雌。

In the training panel, choose the current or previous batch, select up to four behaviors and use the individual bars to inspect counts. Hand processing requires a held stone, log or board. Finished items must be picked up.

面板可切换本批和上一批，最多对比四种行为。用柱状图查看每只果蝇的次数。初级加工需要手持石块、木头或木板，完成后须另行拾取成品。

Open `runs/independent/panel/index.html` locally and select a route to view trends or export CSV. In a second terminal, run `npm run status` to check progress. Every ten rounds the program evaluates frozen models. At batch end it runs each route’s 32 flies together in a natural world and evaluates an untrained control. Run `npm run review` after completion.

在本地打开 `runs/independent/panel/index.html`，选择路线查看趋势或导出 CSV。可在另一终端用 `npm run status` 查看进度。每十轮进行冻结评估，批末每路线 32 只同场自然投放，另测未训练对照。结束后运行 `npm run review`。

## Pause and resume / 暂停与恢复

Create the stop file and wait for the process to exit at a round boundary.

创建停止标记，等程序在轮末退出。

~~~powershell
New-Item -ItemType File -Path runs/independent/STOP
~~~

After the process exits, remove the stop file and repeat the same batch command to resume. Keep the same source, binaries and data.

进程退出后移除停止标记，重复原批次命令续跑。保持代码、编译产物和输入数据一致。

~~~powershell
Remove-Item -LiteralPath runs/independent/STOP
~~~

Start another batch only after reviewing the completed one. For example, run `npm run train:2` for rounds 101–200. Use `npm run train:3`, `npm run train:4` and `npm run train:5` for the next three batches.

完成本批复核后再开始下一批。例如，运行 `npm run train:2` 执行第 101–200 轮。其后三批依次使用 `npm run train:3`、`npm run train:4` 和 `npm run train:5`。

Keep `runs/independent/initial/` and `live/` together for resuming. Retain `history` and `checkpoints` under the same directory for full reports. Back up the entire directory before starting a new population.

续训需同时保留 `runs/independent/` 下的 `initial` 和 `live`。完整报告还需保留同目录的 `history` 和 `checkpoints`。新建种群前备份整个目录。
