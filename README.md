# FlyCraft 0.8.0

FlyCraft 是一个方块世界模拟器。智能体以一只果蝇的大脑连接组为基础，接收虚拟身体的感觉输入，通过神经网络控制移动、进食、繁殖和工具操作。可运行单体模拟、种群演化或三条独立训练路线。

[使用手册](docs/manual/README.md) · [安装与构建](docs/manual/build.md) · [训练与统计](docs/manual/training.md) · [English](docs/manual/overview.md)

## 训练与观察

三条路线各有 32 个智能体，支持按 100 轮分批接续至第 300 轮。探索路线提供四级自然过渡场景。打开[训练面板](runs/training/behaviors/index.html)可分别查看各世界的行为曲线、个体分布与投放结果，导出逐轮或逐个体 CSV。详见[训练命令和数据准备](docs/manual/training.md)。

## 快速开始

安装 Node.js 22 或更高版本，在仓库根目录运行以下命令。

~~~sh
npm run setup -- --download
npm test
~~~

打开根目录的 **index.html** 运行单只 CPU 版。使用 CUDA 版前请先完成 [Windows 构建](docs/manual/build.md)。数据、官方神经元注释、编译产物和模型需另行准备。

![FlyCraft 模拟界面](docs/assets/world.png)

## 使用许可

**源码可见，禁止闭源。任何商用须事先取得 Lordawn 书面批准。** 获准商用仍须公开源码及模型。内部修改版与保存的训练检查点同样受公开要求约束。

Source available. No closed source or closed models. Prior written approval required for all commercial use.

[FCL-1.0](LICENSE) · [中文许可](LICENSE.zh-CN.md) · [模型许可](MODEL_LICENSE.md) · [商用申请](COMMERCIAL.md) · [贡献规则](CONTRIBUTING.md) · [第三方来源](THIRD_PARTY.md)
