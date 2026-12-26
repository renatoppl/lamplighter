"""Generate isolated 3D-asset studio reference images using GEMINI_API_KEY from repo .env.

Reads GEMINI_API_KEY from .env without ever printing it. Accepts an optional visual style
reference image (e.g. art/panorama.jpeg) and saves the generated image directly to --out.
"""
import argparse
import base64
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path


def load_gemini_key() -> str:
    if os.environ.get("GEMINI_API_KEY"):
        return os.environ["GEMINI_API_KEY"].strip()
    env_path = Path(__file__).resolve().parents[2] / ".env"
    if env_path.exists():
        for line in env_path.read_text().splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            if k.strip() == "GEMINI_API_KEY":
                return v.strip().strip('"').strip("'")
    raise SystemExit("GEMINI_API_KEY not found in environment or .env")


def call_gemini_image(api_key: str, model: str, prompt: str, ref_path: Path | None) -> tuple[bytes, str]:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    parts = []
    if ref_path:
        mime = "image/jpeg" if ref_path.suffix.lower() in (".jpg", ".jpeg") else "image/png"
        parts.append({
            "inlineData": {
                "mimeType": mime,
                "data": base64.b64encode(ref_path.read_bytes()).decode("ascii"),
            }
        })
    parts.append({"text": prompt})
    body = {
        "contents": [{"parts": parts}],
        "generationConfig": {"responseModalities": ["IMAGE", "TEXT"]},
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json", "x-goog-api-key": api_key},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=120) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    for cand in data.get("candidates", []):
        for part in cand.get("content", {}).get("parts", []):
            inline = part.get("inlineData") or part.get("inline_data")
            if inline and inline.get("data"):
                mime = inline.get("mimeType") or inline.get("mime_type") or "image/png"
                return base64.b64decode(inline["data"]), mime
    raise RuntimeError(f"No image returned by {model}: {json.dumps(data)[:400]}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--prompt", required=True)
    ap.add_argument("--ref", default=None)
    ap.add_argument("--out", required=True)
    ap.add_argument("--model", default="gemini-2.5-flash-image")
    args = ap.parse_args()

    api_key = load_gemini_key()
    ref_path = Path(args.ref) if args.ref else None
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)

    models_to_try = [args.model, "gemini-3.1-flash-image-preview", "gemini-3-pro-image-preview", "gemini-2.5-flash-image"]
    seen = set()
    last_err = None
    for m in models_to_try:
        if m in seen:
            continue
        seen.add(m)
        try:
            img_bytes, mime = call_gemini_image(api_key, m, args.prompt, ref_path)
            # Save cleanly as PNG via Pillow so Meshy always gets exact PNG
            from PIL import Image
            import io
            im = Image.open(io.BytesIO(img_bytes)).convert("RGB")
            im.save(out_path, "PNG")
            print(f"OK [{m}] -> {out_path} ({im.size[0]}x{im.size[1]}, {out_path.stat().st_size} bytes)")
            return
        except urllib.error.HTTPError as e:
            err_body = e.read().decode("utf-8", errors="ignore")[:300]
            print(f"WARN [{m}] HTTP {e.code}: {err_body}", file=sys.stderr)
            last_err = e
        except Exception as e:
            print(f"WARN [{m}] {e}", file=sys.stderr)
            last_err = e
    raise SystemExit(f"All Gemini image models failed. Last error: {last_err}")


if __name__ == "__main__":
    main()
