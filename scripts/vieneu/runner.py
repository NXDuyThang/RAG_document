"""On-demand CPU speech CLI. No HTTP server and no model loaded at import time."""
import argparse
import importlib.metadata
import json
import logging
import os
from pathlib import Path
import sys

ARTIFACTS = (
    "text_encoder.onnx", "duration_predictor.onnx", "vector_estimator.onnx",
    "codec_decoder.onnx", "config.json", "constants.npz",
)


def preset_data():
    package = importlib.metadata.distribution("vieneu")
    return json.loads(Path(package.locate_file("vieneu/assets/voices_v3_nano.json")).read_text(encoding="utf-8"))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--model-dir", required=True)
    parser.add_argument("--download-model", help="Hugging Face repo; downloads files only, never generates speech")
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--output")
    parser.add_argument("--voice", required=False)
    parser.add_argument("--threads", type=int, default=4)
    parser.add_argument("--steps", type=int, default=8)
    parser.add_argument("--max-input-chars", type=int, default=1800)
    args = parser.parse_args()
    directory = Path(args.model_dir).resolve()
    if args.download_model:
        from huggingface_hub import snapshot_download
        snapshot_download(args.download_model, local_dir=str(directory), allow_patterns=list(ARTIFACTS))
        return
    if not all((directory / name).is_file() and (directory / name).stat().st_size > 0 for name in ARTIFACTS):
        raise ValueError("Missing local model files")
    presets = preset_data()
    if args.check:
        packages = {d.metadata["Name"].lower() for d in importlib.metadata.distributions()}
        if "torch" in packages or "onnxruntime-gpu" in packages:
            raise ValueError("Expected the CPU-only environment")
        print(json.dumps({"version": importlib.metadata.version("vieneu"), "mode": "v3nano", "device": "cpu", "voices": list(presets["presets"]), "default_voice": presets.get("default_voice"), "model_loaded": False}, ensure_ascii=True))
        return
    if not args.output or not args.voice or args.voice not in presets["presets"]:
        raise ValueError("Invalid output or preset voice")
    if not 1 <= args.threads <= 12 or not 1 <= args.steps <= 32 or args.max_input_chars < 1:
        raise ValueError("Invalid CPU limits")
    payload = json.loads(sys.stdin.buffer.read(args.max_input_chars * 6 + 1024).decode("utf-8"))
    text = payload.get("text")
    if not isinstance(text, str) or not text.strip() or len(text) > args.max_input_chars:
        raise ValueError("Invalid text")
    # Downloads are setup-only. Document text never goes to a cloud TTS provider.
    os.environ["CUDA_VISIBLE_DEVICES"] = "-1"
    os.environ["HF_HUB_OFFLINE"] = "1"
    os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"
    os.environ["OMP_NUM_THREADS"] = str(args.threads)
    logging.disable(logging.CRITICAL)
    from vieneu import Vieneu
    import soundfile as sf
    engine = Vieneu(mode="v3nano", onnx_dir=str(directory), threads=args.threads, steps=args.steps)
    audio = engine.infer(text, voice=args.voice, steps=args.steps, sway=-1, apply_watermark=False)
    sf.write(args.output, audio, engine.sample_rate, subtype="PCM_16", format="WAV")


if __name__ == "__main__":
    try:
        main()
    except Exception:
        # Never print document text, environment values or upstream exceptions.
        print("VieNeu CPU operation failed", file=sys.stderr)
        sys.exit(1)
