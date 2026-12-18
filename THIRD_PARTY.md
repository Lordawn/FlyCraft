# 第三方来源

- **Three.js r160** — [上游发行版](https://github.com/mrdoob/three.js/tree/r160)，本地副本为 web/vendor/three.min.js。[MIT 文本](third_party/three-LICENSE.txt)。
- **FlyWire FAFB v783** — [FlyWire Codex](https://codex.flywire.ai/)。相关论文为 Dorkenwald et al., [Neuronal wiring diagram of an adult brain](https://doi.org/10.1038/s41586-024-07558-y), Nature 634, 124–138 (2024)。
- **预处理数据** — 取自 [snedea/flybrain 固定版本](https://github.com/snedea/flybrain/tree/9191824d17871b7851645782d53d23f213ddb938)，原始路径为 data/connectome.bin.gz。保留[该仓库的上游许可文本](third_party/flybrain-LICENSE.md)。FlyCraft 未将这份许可作为项目自有代码或所有上游数据的统一许可。压缩文件、元数据和生成的 web/wiring.js 不纳入 Git。使用或再发布数据前，请核对上游项目及数据提供方的条款。

压缩文件 SHA-256 为 `fbf8d440ca1207c7573e1acdd2366f9d0beb9b533c1710f21681264f81b1cc49`。脚本只在显式指定 --download 且本地无文件时下载。

CUDA 驱动、编译器、浏览器及其他开发工具由运行环境提供。项目原创内容适用 [FCL-1.0](LICENSE) 和 [模型条款](MODEL_LICENSE.md)，不改变第三方许可。
