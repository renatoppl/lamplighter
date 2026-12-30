#!/usr/bin/env python3
"""Generate mobile-optimized character GLBs with resized JPEG textures.

Desktop GLBs in public/assets/characters/ remain untouched at full 2048x2048
resolution. Mobile variants go into public/assets/characters/mobile/ using
standard glTF 2.0 JPEG textures (no extra extensions required on iOS Safari),
with 4:4:4 chroma subsampling on normal maps to preserve surface detail.
"""

import io
import json
import os
import struct
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent / "public" / "assets" / "characters"
OUT_DIR = ROOT / "mobile"

TARGETS = [
    ("lamplighter.glb", 1024),
    ("pip.glb", 1024),
    ("staff.glb", 512),
]


def pad4(data: bytes, pad_byte: bytes = b"\x00") -> bytes:
    rem = len(data) % 4
    return data if rem == 0 else data + pad_byte * (4 - rem)


def is_normal_image(gltf: dict, img_idx: int) -> bool:
    for mat in gltf.get("materials", []):
        nt = mat.get("normalTexture")
        if nt is not None:
            tex = gltf.get("textures", [])[nt["index"]]
            if tex.get("source") == img_idx:
                return True
    return False


def optimize_glb(src: Path, dst: Path, max_dim: int) -> tuple[int, int]:
    raw = src.read_bytes()
    magic, version, _total_len = struct.unpack_from("<4sII", raw, 0)
    if magic != b"glTF" or version != 2:
        raise ValueError(f"Not a glTF 2.0 binary: {src}")

    json_len, json_type = struct.unpack_from("<I4s", raw, 12)
    assert json_type == b"JSON"
    gltf = json.loads(raw[20 : 20 + json_len].decode("utf-8"))

    bin_header_off = 20 + json_len
    bin_len, bin_type = struct.unpack_from("<I4s", raw, bin_header_off)
    assert bin_type == b"BIN\x00"
    bin_data = raw[bin_header_off + 8 : bin_header_off + 8 + bin_len]

    buffer_views = gltf.get("bufferViews", [])
    images = gltf.get("images", [])

    # Map bufferView index -> image index for image bufferViews
    bv_to_img = {}
    for idx, im in enumerate(images):
        if "bufferView" in im:
            bv_to_img[im["bufferView"]] = idx

    # Rebuild the BIN buffer cleanly, replacing only image bufferViews
    new_bin = bytearray()
    for bv_idx, bv in enumerate(buffer_views):
        old_off = bv.get("byteOffset", 0)
        old_len = bv["byteLength"]
        chunk = bin_data[old_off : old_off + old_len]

        if bv_idx in bv_to_img:
            img_idx = bv_to_img[bv_idx]
            im = images[img_idx]
            pil_img = Image.open(io.BytesIO(chunk))
            has_alpha = pil_img.mode in ("RGBA", "LA") and pil_img.getextrema()[-1][0] < 255
            w, h = pil_img.size
            if max(w, h) > max_dim:
                scale = max_dim / max(w, h)
                new_size = (max(1, round(w * scale)), max(1, round(h * scale)))
                pil_img = pil_img.resize(new_size, Image.Resampling.LANCZOS)

            buf = io.BytesIO()
            if has_alpha:
                pil_img.save(buf, format="PNG", optimize=True)
                im["mimeType"] = "image/png"
            else:
                if pil_img.mode != "RGB":
                    pil_img = pil_img.convert("RGB")
                normal = is_normal_image(gltf, img_idx)
                pil_img.save(
                    buf,
                    format="JPEG",
                    quality=90 if normal else 86,
                    subsampling=0 if normal else 2,
                    optimize=True,
                )
                im["mimeType"] = "image/jpeg"
            chunk = buf.getvalue()

        # Align every bufferView to 4-byte boundary as required by glTF 2.0
        while len(new_bin) % 4 != 0:
            new_bin.append(0)
        bv["byteOffset"] = len(new_bin)
        bv["byteLength"] = len(chunk)
        new_bin.extend(chunk)

    padded_bin = pad4(bytes(new_bin), b"\x00")
    gltf["buffers"][0]["byteLength"] = len(padded_bin)

    json_bytes = pad4(json.dumps(gltf, separators=(",", ":")).encode("utf-8"), b" ")
    total_length = 12 + 8 + len(json_bytes) + 8 + len(padded_bin)

    dst.parent.mkdir(parents=True, exist_ok=True)
    with dst.open("wb") as out:
        out.write(struct.pack("<4sII", b"glTF", 2, total_length))
        out.write(struct.pack("<I4s", len(json_bytes), b"JSON"))
        out.write(json_bytes)
        out.write(struct.pack("<I4s", len(padded_bin), b"BIN\x00"))
        out.write(padded_bin)

    return src.stat().st_size, dst.stat().st_size


def main():
    total_before = 0
    total_after = 0
    for name, max_dim in TARGETS:
        before, after = optimize_glb(ROOT / name, OUT_DIR / name, max_dim)
        total_before += before
        total_after += after
        print(f"{name:18s} ({max_dim}px): {before/1048576:5.2f} MB -> {after/1048576:5.2f} MB ({100*(1-after/before):.0f}% smaller)")
    print(f"{'TOTAL':18s}       : {total_before/1048576:5.2f} MB -> {total_after/1048576:5.2f} MB ({100*(1-total_after/total_before):.0f}% smaller)")


if __name__ == "__main__":
    main()
