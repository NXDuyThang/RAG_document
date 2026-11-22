# VieNeu v3 Nano CPU — Audio Version

Optional CLI for Express, never a Python web server. Runtime pinned to `vieneu==3.8.3`;
do not install CUDA, legacy, finetune or watermark extras. Constructor/catalogue/status/playback
do not load a model. Each Admin generation section starts a CPU process which exits afterward.
This trades model reload latency for releasing RAM between sections. One active process per Node
process; multiple API replicas need host resource limits or only one replica with VieNeu enabled.

## Install on the API host

From repository root, with Python 3.11 (or compatible Python >=3.10):

```powershell
py -3.11 -m venv .runtime/vieneu
.runtime/vieneu/Scripts/python.exe -m pip install -r scripts/vieneu/requirements.txt
.runtime/vieneu/Scripts/python.exe scripts/vieneu/runner.py --model-dir var/tts/vieneu-nano --download-model pnnbao-ump/VieNeu-TTS-v3-Nano
.runtime/vieneu/Scripts/python.exe scripts/vieneu/runner.py --model-dir var/tts/vieneu-nano --check
```

Linux uses `.runtime/vieneu/bin/python`. Setup needs network/disk access; inference uses only
local ONNX files and packaged presets. `--check` verifies files/CPU packages and lists preset
names without importing the engine or generating audio. Do not copy preset embedding arrays
or document text into logs. Model downloads are separate from server startup.

Configure `.env` with absolute paths for `VIENEU_PYTHON`, `VIENEU_SCRIPT`, `VIENEU_MODEL_DIR`;
set `VIENEU_MODEL_ID` to a deployment revision (change it whenever model files change),
`VIENEU_VOICE_ID=vi-nano`, `VIENEU_VOICE_NAME=Minh Quân`, `VIENEU_PRESET=Minh Quân`,
`VIENEU_THREADS=4`, `VIENEU_STEPS=8`, `VIENEU_TIMEOUT_MS=120000`, `VIENEU_TTS_ENABLED=true`.
`DOCUMENT_AUDIO_LEASE_MS` must exceed this timeout. Threads accept 1–12; steps accept 1–32.
The preset must exactly match a name listed by `--check`. Changing preset/steps/model identity
invalidates reuse for new generation; saved audio remains playable.

Restart API; Admin → READY document → Âm thanh → select **VieNeu Nano CPU · Minh Quân** →
create Audio Version. Only this action synthesizes document text. USER/public cannot create;
public playback still requires the existing share grant. There is no fallback to another engine.
Cloud hosts default to disabled; install runtime/model on the Express host before enabling.
Keep runtime and models private and outside source control. No npm dependency, API or schema change.

Sources: [SDK](https://docs.vieneu.io/docs/sdk/standard-mode/),
[pinned package](https://pypi.org/project/vieneu/3.8.3/),
[model](https://huggingface.co/pnnbao-ump/VieNeu-TTS-v3-Nano).
Nano prioritizes weak CPUs; actual voice quality and latency need listening acceptance on the host.
