# FlyCraft user guide

FlyCraft simulates agents in a voxel world using a fruit fly connectome, simplified spiking neurons and virtual bodies. It includes a single-agent simulation, population evolution and three independent training routes.

Install Node.js 22 or newer. Run `npm run setup -- --download` and `npm test` from the project root. Open index.html for the single-agent CPU version. For Windows CUDA builds see [Build](build.md). Start-Demo.cmd launches ten flies. Press Space to start or pause, drag to orbit, scroll to zoom and select a numbered fly to follow it.

For [training](training.md), prepare the two additional annotation files and build both training backends. Run `node scripts/trio.cjs` and open runs/training/behaviors/index.html. Choose A for general training, B for staged pickup and placement, or C for adaptive exploration. Each tab and CSV covers only its own 32 agents. Hardware readings are system-wide.

Read the [community license](../../LICENSE), [model terms](../../MODEL_LICENSE.md) and [third-party notices](../../THIRD_PARTY.md) before use.
