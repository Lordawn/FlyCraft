# FlyCraft 0.9.0

[English](#english) · [简体中文](#简体中文)

## English

FlyCraft simulates a world built from blocks. Each agent’s neural network is based on the connectome of a single fruit fly, a map of the connections between neurons in its brain. The network receives sensory signals from a virtual body and controls movement, feeding, reproduction, and tool use.

You can follow a single fly, watch a population evolve, or run three independent training programs.

[English user guide](docs/manual/overview.md) · [Windows build guide (中文)](docs/manual/build.md) · [Training and monitoring (中文)](docs/manual/training.md)

### Training and observation

Each program runs in its own world with 32 agents. You can train for up to 400 rounds in four consecutive batches of 100. In the exploration program, four difficulty levels vary the number of bats and the availability of fruit near the flies’ starting positions. The fourth batch combines loose food pickup and feeding with survival and skill practice.

Each fly’s reinforcement depends on how often it completes the same action during a round. Gathering, mining, digging, logging and harvesting share one action. Collected items drop to the ground. Flies must pick up loose food before eating it. They can also eat fruit directly from a plant.

Open the [training dashboard](runs/training/behaviors/index.html) locally to track behavior over time, compare individual flies, and see how each population fares in a natural environment. You can export CSV files by round or by individual. See the [training guide (中文)](docs/manual/training.md) for commands and data requirements.

### Quick start

Install Node.js 22 or later. From the repository root, run the following commands.

~~~sh
npm run setup -- --download
npm test
~~~

Open **index.html** in the repository root to run the single-fly simulation on the CPU. For CUDA, follow the [Windows build instructions (中文)](docs/manual/build.md) first. The repository does not include datasets, official neuron annotations, compiled binaries, or trained models. The setup command downloads the connectome.

![FlyCraft simulation interface](docs/assets/world.png)

### License

**The source is available. Closed-source use and closed models are prohibited. All commercial use requires prior written approval from Lordawn.** Even with approval, you must make the source code and models publicly available. This requirement also applies to internal modifications and saved training checkpoints.

[Community license](LICENSE) · [Chinese translation](LICENSE.zh-CN.md) · [Model license](MODEL_LICENSE.md) · [Commercial inquiries](COMMERCIAL.md) · [Contributing](CONTRIBUTING.md) · [Third-party notices](THIRD_PARTY.md)

---

## 简体中文

[Back to English](#english)

FlyCraft 是一个方块世界模拟器。智能体以一只果蝇的大脑连接组为基础，接收虚拟身体的感觉输入，通过神经网络控制移动、进食、繁殖和工具操作。可运行单体模拟、种群演化或三条独立训练路线。

[使用手册](docs/manual/README.md) · [安装与构建](docs/manual/build.md) · [训练与统计](docs/manual/training.md) · [英文手册](docs/manual/overview.md)

### 训练与观察

三条路线各有 32 个智能体，支持按 100 轮分批接续至第 400 轮。探索路线设有四级自然过渡场景，各级的蝙蝠数量和出生点附近的果实供给不同。第四批结合落地食物拾取、进食、技能训练与自由生存。

强化幅度随每只果蝇本轮完成同一动作的次数调整。采摘、挖掘、采矿、伐木和收获共用采集动作。采集所得先落地，地上食物须拾取后才能吃，植株上的果实可直接吃。

打开[训练面板](runs/training/behaviors/index.html)可分别查看各世界的行为曲线、个体分布与投放结果，导出逐轮或逐个体 CSV。详见[训练命令和数据准备](docs/manual/training.md)。

### 快速开始

安装 Node.js 22 或更高版本，在仓库根目录运行以下命令。

~~~sh
npm run setup -- --download
npm test
~~~

打开根目录的 **index.html** 运行单只 CPU 版。使用 CUDA 版前请先完成 [Windows 构建](docs/manual/build.md)。仓库不含数据集、官方神经元注释、编译产物或训练模型。上面的 setup 命令会下载连接组。

![FlyCraft 模拟界面](docs/assets/world.png)

### 使用许可

**源码可见，禁止闭源。任何商用须事先取得 Lordawn 书面批准。** 获准商用仍须公开源码及模型。内部修改版与保存的训练检查点同样受公开要求约束。

[FCL-1.0](LICENSE) · [中文许可](LICENSE.zh-CN.md) · [模型许可](MODEL_LICENSE.md) · [商用申请](COMMERCIAL.md) · [贡献规则](CONTRIBUTING.md) · [第三方来源](THIRD_PARTY.md)
