"""Generate adaptive soundtrack tracks via Google Lyria (Gemini API v1beta).

Reads GEMINI_API_KEY from .env (never prints secrets). Supports --list-models to
discover live Lyria endpoints, and --ref to condition the music directly on game concept art!
"""
import argparse
import base64
import json
import mimetypes
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path


def load_api_key() -> str:
    key = os.environ.get("GEMINI_API_KEY", "").strip()
    if key:
        return key
    for env_path in (Path(".env"), Path(__file__).resolve().parents[2] / ".env"):
        if env_path.exists():
            for line in env_path.read_text(encoding="utf-8").splitlines():
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                if k.strip() == "GEMINI_API_KEY":
                    return v.strip().strip('"').strip("'")
    raise RuntimeError("GEMINI_API_KEY not found in environment or .env")


def list_lyria_models(api_key: str):
    url = f"https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key={api_key}"
    req = urllib.request.Request(url, method="GET")
    with urllib.request.urlopen(req, timeout=30) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    models = data.get("models", [])
    matched = [
        (m.get("name", ""), m.get("displayName", ""), m.get("supportedGenerationMethods", []))
        for m in models
        if any(tok in (m.get("name", "") + " " + m.get("displayName", "")).lower() for tok in ("lyria", "music", "audio"))
    ]
    for name, disp, methods in matched:
        print(f"{name} | {disp} | methods={methods}")
    if not matched:
        print(f"No lyria/music models matched among {len(models)} total models.")


def generate_track(api_key: str, model: str, prompt: str, out_path: Path, ref_path: Path | None):
    model_id = model.removeprefix("models/")
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_id}:generateContent?key={api_key}"

    parts = []
    if ref_path is not None:
        mime = mimetypes.guess_type(str(ref_path))[0] or "image/jpeg"
        b64 = base64.b64encode(ref_path.read_bytes()).decode("ascii")
        parts.append({"inlineData": {"mimeType": mime, "data": b64}})
    parts.append({"text": prompt})

    body = {
        "contents": [{"parts": parts}],
        "generationConfig": {"responseModalities": ["AUDIO"]},
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=300) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        err_body = e.read().decode("utf-8", errors="replace")[:800]
        # Retry without responseModalities in case Lyria endpoint doesn't accept that field
        if e.code == 400 and "responseModalities" in err_body:
            body.pop("generationConfig", None)
            req2 = urllib.request.Request(
                url,
                data=json.dumps(body).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req2, timeout=300) as resp:
                data = json.loads(resp.read().decode("utf-8"))
        else:
            raise RuntimeError(f"HTTP {e.code}: {err_body}") from e

    audio_bytes = None
    audio_mime = None
    text_notes = []
    for cand in data.get("candidates", []):
        for part in cand.get("content", {}).get("parts", []):
            inline = part.get("inlineData") or part.get("inline_data")
            if inline and inline.get("data"):
                mime = inline.get("mimeType") or inline.get("mime_type") or ""
                if mime.startswith("audio/") or audio_bytes is None:
                    audio_bytes = base64.b64decode(inline["data"])
                    audio_mime = mime
            elif "text" in part:
                text_notes.append(part["text"])

    if not audio_bytes:
        raise RuntimeError(f"No audio payload in response. Keys: {list(data.keys())}, notes={text_notes[:2]}")

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(audio_bytes)
    print(f"OK [{model_id}] -> {out_path} ({audio_mime}, {len(audio_bytes):,} bytes)")
    if text_notes:
        print("Notes:", " ".join(text_notes)[:240])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--list-models", action="store_true")
    ap.add_argument("--model", default="lyria-3-pro-preview")
    ap.add_argument("--prompt", default="")
    ap.add_argument("--ref", default="")
    ap.add_argument("--out", default="")
    args = ap.parse_args()

    api_key = load_api_key()
    if args.list_models:
        list_lyria_models(api_key)
        return
    if not args.prompt or not args.out:
        ap.error("--prompt and --out are required unless --list-models is set")
    ref = Path(args.ref) if args.ref else None
    generate_track(api_key, args.model, args.prompt, Path(args.out), ref)


if __name__ == "__main__":
    main()
