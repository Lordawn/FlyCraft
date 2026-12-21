# FlyCraft user guide

[中文](README.md) · [Build](build.md) · [Training](training.md)

Run commands from the repository root. After [preparing the data](build.md), open `index.html` in a browser. Build the Windows CUDA programs before using the other modes.

| Mode | Start |
|---|---|
| Single fly on CPU | Open `index.html` |
| Single fly on CUDA | `npm run single` |
| Ten-fly demo | `npm run demo` |
| Population evolution | `npm start` |
| Frozen plasticity | `npm run frozen` |

Press Space to start or pause. Drag to orbit and scroll to zoom. In population mode, select a numbered fly to follow it. Reloading the simulation starts a new session.

Inspect the selected fly’s sensory inputs, health, hunger and egg status. Use the lineage panel to view parents and offspring and the inventory and ecology panel to inspect resources. Each fly can carry one item and must pick up dropped food before eating it.
