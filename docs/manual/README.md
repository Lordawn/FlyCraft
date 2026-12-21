# FlyCraft 操作手册

[English](overview.md) · [安装与构建](build.md) · [训练与统计](training.md)

在仓库根目录运行命令。完成[数据准备](build.md)后，可用浏览器打开 `index.html`。下表中的 CUDA 模式需要先构建 Windows 程序。

| 模式 | 启动方式 |
|---|---|
| 单体 CPU | 打开 `index.html` |
| 单体 CUDA | `npm run single` |
| 十只果蝇演示 | `npm run demo` |
| 种群演化 | `npm start` |
| 冻结可塑性 | `npm run frozen` |

按空格开始或暂停，拖动旋转视角，用滚轮缩放。种群模式下点击个体编号切换跟随对象。刷新模拟页面会重开会话。

在个体面板查看感觉、生命值、饥饿和携卵状态。查看「谱系」了解亲代和子代，查看「物资与生态」了解物品和资源。果蝇一次持有一件物品，掉落的食物须先拾取才能吃。
