# VieNeu — Audio Version

## Optional v3 Turbo CUDA and voice presets

The admin voice selector shows the built-in Nano CPU presets, including the configured
default, and seven Turbo voices when CUDA is configured. Existing saved audio and the configured
default voice ID remain usable. CPU and GPU share the same queue and run one worker per API process.
Choose a CPU voice to use Nano if CUDA is busy or unavailable.

Keep the existing Nano virtual environment. Create a separate CUDA environment so the CPU path
stays torch-free. For Windows with a CUDA 12.8-compatible driver and `uv`, from the project root:

```powershell
uv venv --python .runtime/vieneu/Scripts/python.exe .runtime/vieneu-gpu
uv pip install --python .runtime/vieneu-gpu/Scripts/python.exe --index https://download.pytorch.org/whl/cu128 --index-strategy unsafe-best-match "vieneu[cuda]==3.8.3" "transformers<5"
```

Download the pinned model and codec at setup using the existing Nano environment:

```powershell
@'
from huggingface_hub import snapshot_download
snapshot_download("pnnbao-ump/VieNeu-TTS-v3-Turbo", revision="b5daee790bf7f94da74232259b4d8388dd2b80a7", local_dir="var/tts/vieneu-turbo", allow_patterns=["config.json", "denoiser.onnx", "speaker_encoder.onnx", "update/*.json", "update/model.safetensors"])
snapshot_download("OpenMOSS-Team/MOSS-Audio-Tokenizer-Nano", revision="6aa02b01e445cc585582cf0ba480bc3ea6c8dd68", local_dir="var/tts/vieneu-turbo/moss", allow_patterns=["*.py", "*.json", "*.safetensors"])
'@ | .runtime/vieneu/Scripts/python.exe -
```

The codec includes Python modules loaded locally by Transformers. Keep the revisions pinned
and review replacements before updating them. Runtime uses local model directories with Hub
offline mode enabled. Verify synthesis with a short sample before exposing the options:

```powershell
.runtime/vieneu-gpu/Scripts/python.exe scripts/vieneu/runner.py --cuda --model-dir var/tts/vieneu-turbo --check
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)
'{"text":"Đây là bản thử giọng Mai Anh."}' | .runtime/vieneu-gpu/Scripts/python.exe scripts/vieneu/runner.py --cuda --model-dir var/tts/vieneu-turbo --voice "Mai Anh" --output tmp/vieneu-turbo-test.wav
```

Use a UTF-8 PowerShell pipe for Unicode sample text. After synthesis succeeds, set
`VIENEU_GPU_PYTHON` and `VIENEU_GPU_MODEL_DIR` to the absolute paths above, set
`VIENEU_GPU_MODEL_ID` to the installed model revision, and restart the API. Leave the three
unset on a CPU-only VPS. Only Nano uses `VIENEU_STEPS`. Turbo uses 48 kHz and a batch of at most
two chunks. Benchmark long text on the target host and check VRAM while Ollama is active.

## Warm model reuse

`VIENEU_KEEP_ALIVE_MS=30000` reuses one CPU model between sections and releases it after 30 seconds
idle (range 0–300000; 0 retains one-shot behavior). This supersedes the per-section process policy
below. Catalogue/status/playback do not start it. Only RAM for the model is retained; each output WAV
is read, validated and removed, with no cross-request text/audio cache.

Node launches `runner.py --session` using private JSONL pipes, not an HTTP service. The existing
FIFO still runs only one section at a time. Config changes, idle closure, timeout, crash or abort
must finish closing/cleaning the old worker before starting another. SDK diagnostics cannot enter
the protocol. API shutdown drains generation and closes the worker immediately.

Voice/model/seed/threads/steps remain unchanged. Update Node code and runner.py together, then
restart API. No package/model install or database migration is needed. The first section still
pays initialization cost; later sections benefit most, especially many short paragraphs.

The Nano CLI runtime is pinned to `vieneu==3.8.3` and uses the base package.
Constructor/catalogue/status/playback
do not load a model. Each Admin generation section starts a CPU process which exits afterward.
This trades model reload latency for releasing RAM between sections. One active process per Node
process; multiple API replicas need host resource limits or only one replica with VieNeu enabled.

## Long document generation

Keep the pinned SDK/model. The adapter now queues requests FIFO (4 waiting by default, 15-minute
wait limit), runs only one CPU child at a time, and retries process failure/timeout at most twice.
`VIENEU_MAX_ATTEMPTS=2` means two total attempts, including the first call (one retry).
Invalid input, missing runtime or invalid WAV are not retried. Queue cancellation and active-child
cancellation retain the slot until the earlier child exits and its temporary directory is cleaned.

Use `DOCUMENT_AUDIO_MAX_INPUT_CHARS=900`, `DOCUMENT_AUDIO_MAX_SECTIONS=1000`,
`DOCUMENT_AUDIO_MAX_BYTES=536870912`, `VIENEU_TIMEOUT_MS=300000`,
`VIENEU_MAX_OUTPUT_BYTES=16777216`, `VIENEU_MAX_ATTEMPTS=2`, `VIENEU_MAX_QUEUE=4`,
`VIENEU_QUEUE_TIMEOUT_MS=900000`, and `VIENEU_SEED=42`. The seed participates in model identity;
it reduces random differences on the same runtime, not a cross-platform bit-identical guarantee.
Sentence boundaries are preferred. Nano's internal short-chunk limit is unchanged.

The playlist has its own total byte limit, independent of each WAV. Metadata must also fit MongoDB:
the API rejects a planned record over 15 MiB before synthesis, retaining space below the 16 MiB
database limit. Delete unused audio versions if this guard is reached.

Heartbeat renews the generation lease during waiting/synthesis. Source and current Admin rights
are rechecked; lease loss or revocation aborts waiting/running synthesis. API shutdown aborts and
drains audio jobs before closing MongoDB. Restart does not automatically resume unfinished work.
Existing READY versions remain playable. A retained partial version is still explicitly labelled.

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
`VIENEU_THREADS=4`, `VIENEU_STEPS=8`, `VIENEU_TIMEOUT_MS=300000`, `VIENEU_SEED=42`, `VIENEU_TTS_ENABLED=true`.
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
