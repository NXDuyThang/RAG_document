"""On-demand local speech CLI. No HTTP server or model loaded at import time."""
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


def preset_data(cuda=False):
    package = importlib.metadata.distribution("vieneu")
    variant = "turbo" if cuda else "nano"
    return json.loads(Path(package.locate_file(f"vieneu/assets/voices_v3_{variant}.json")).read_text(encoding="utf-8"))


def load_engine(directory, args):
    from vieneu import Vieneu
    if args.cuda:
        import torch
        if not torch.cuda.is_available():
            raise RuntimeError("CUDA is not available")
        return Vieneu(mode="v3turbo", backend="pytorch", device="cuda",
                      backbone_repo=str(directory), moss_tokenizer=str(directory / "moss"),
                      max_batch_size=2)
    return Vieneu(mode="v3nano", onnx_dir=str(directory), threads=args.threads, steps=args.steps)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--model-dir", required=True)
    parser.add_argument("--download-model", help="Hugging Face repo; downloads files only, never generates speech")
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--cuda", action="store_true", help="Use the separately installed v3 Turbo CUDA runtime")
    parser.add_argument("--output")
    parser.add_argument("--session", action="store_true", help="Read bounded JSON lines, reusing one model")
    parser.add_argument("--voice", required=False)
    parser.add_argument("--threads", type=int, default=4)
    parser.add_argument("--steps", type=int, default=8)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--max-input-chars", type=int, default=900)
    args = parser.parse_args()
    directory = Path(args.model_dir).resolve()
    if args.download_model:
        if args.cuda:
            parser.error("Turbo setup requires the separate model and tokenizer snapshots")
        from huggingface_hub import snapshot_download
        snapshot_download(args.download_model, local_dir=str(directory), allow_patterns=list(ARTIFACTS))
        return
    artifacts = ("config.json", "update/config.json", "update/model.safetensors", "moss/config.json") if args.cuda else ARTIFACTS
    if not all((directory / name).is_file() and (directory / name).stat().st_size > 0 for name in artifacts):
        raise ValueError("Missing local model files")
    presets = preset_data(args.cuda)
    if args.check:
        packages = {d.metadata["Name"].lower() for d in importlib.metadata.distributions()}
        if args.cuda:
            import torch
            if not torch.cuda.is_available():
                raise RuntimeError("CUDA is not available")
        elif "torch" in packages or "onnxruntime-gpu" in packages:
            raise ValueError("Expected the CPU-only environment")
        print(json.dumps({"version": importlib.metadata.version("vieneu"), "mode": "v3turbo" if args.cuda else "v3nano", "device": "cuda" if args.cuda else "cpu", "voices": list(presets["presets"]), "default_voice": presets.get("default_voice"), "model_loaded": False}, ensure_ascii=True))
        return
    if not args.output or not args.voice or args.voice not in presets["presets"]:
        raise ValueError("Invalid output or preset voice")
    if not 1 <= args.threads <= 12 or not 1 <= args.steps <= 32 or args.max_input_chars < 1 or not 0 <= args.seed <= 2147483647:
        raise ValueError("Invalid runtime limits")
    def read_text(line):
        payload = json.loads(line.decode("utf-8-sig"))
        text = payload.get("text")
        if not isinstance(text, str) or not text.strip() or len(text) > args.max_input_chars:
            raise ValueError("Invalid text")
        return text

    text = None if args.session else read_text(sys.stdin.buffer.read(args.max_input_chars * 6 + 1024))
    # Downloads are setup-only. Document text never goes to a cloud TTS provider.
    if not args.cuda:
        os.environ["CUDA_VISIBLE_DEVICES"] = "-1"
    os.environ["HF_HUB_OFFLINE"] = "1"
    os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"
    os.environ["OMP_NUM_THREADS"] = str(args.threads)
    logging.disable(logging.CRITICAL)
    # Reserve stdout for protocol acknowledgements. Third-party diagnostics must
    # never be mistaken for a result or expose document text to the parent log.
    protocol = sys.stdout
    if args.session:
        sys.stdout = sys.stderr
    import soundfile as sf
    engine = load_engine(directory, args)
    def synthesize(value):
        if args.cuda:
            import torch
            torch.manual_seed(args.seed)
            audio = engine.infer(value, voice=args.voice, apply_watermark=False)
        else:
            audio = engine.infer(value, voice=args.voice, steps=args.steps, seed=args.seed, sway=-1, apply_watermark=False)
        sf.write(args.output, audio, engine.sample_rate, subtype="PCM_16", format="WAV")

    if not args.session:
        synthesize(text)
        return
    print('{"status":"ready"}', file=protocol, flush=True)
    while True:
        line = sys.stdin.buffer.readline(args.max_input_chars * 6 + 1025)
        if not line:
            return
        if not line.endswith(b"\n") or len(line) > args.max_input_chars * 6 + 1024:
            raise ValueError("Invalid session input")
        synthesize(read_text(line))
        print('{"status":"done"}', file=protocol, flush=True)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        # Never print document text, environment values or upstream exceptions.
        print("VieNeu operation failed", file=sys.stderr)
        sys.exit(1)
