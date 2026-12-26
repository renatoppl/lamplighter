"""Optimize environment prop GLBs for fast Three.js loading & small Git footprint.

- Re-encodes embedded PNG textures to crisp JPEG (resized to --max-tex, default 1024)
- Optionally normalizes mesh vertices so base sits at Y=0, centered on X/Z, with height=1.0 (--normalize)
"""
import argparse
import io
import json
import struct
from pathlib import Path
from PIL import Image


def read_glb(path: Path):
    data = path.read_bytes()
    magic, version, length = struct.unpack_from("<4sII", data, 0)
    assert magic == b"glTF" and version == 2
    off = 12
    gltf, bin_data = None, b""
    while off < length:
        clen, ctype = struct.unpack_from("<I4s", data, off)
        off += 8
        chunk = data[off : off + clen]
        off += clen
        if ctype == b"JSON":
            gltf = json.loads(chunk.decode("utf-8"))
        elif ctype == b"BIN\x00":
            bin_data = chunk
    return gltf, bin_data


def write_glb(path: Path, gltf: dict, bin_data: bytearray):
    while len(bin_data) % 4 != 0:
        bin_data.append(0)
    gltf["buffers"][0]["byteLength"] = len(bin_data)
    jb = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    while len(jb) % 4 != 0:
        jb += b" "
    total = 12 + 8 + len(jb) + 8 + len(bin_data)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(
        struct.pack("<4sII", b"glTF", 2, total)
        + struct.pack("<I4s", len(jb), b"JSON")
        + jb
        + struct.pack("<I4s", len(bin_data), b"BIN\x00")
        + bytes(bin_data)
    )


def optimize_glb(in_path: Path, out_path: Path, max_tex: int = 1024, quality: int = 86, normalize: bool = False):
    gltf, old_bin = read_glb(in_path)
    img_bvs = {img["bufferView"]: i for i, img in enumerate(gltf.get("images", [])) if "bufferView" in img}

    new_bin = bytearray()
    for bv_idx, bv in enumerate(gltf.get("bufferViews", [])):
        off = bv.get("byteOffset", 0)
        length = bv["byteLength"]
        raw = old_bin[off : off + length]
        while len(new_bin) % 4 != 0:
            new_bin.append(0)
        new_off = len(new_bin)

        if bv_idx in img_bvs:
            img_meta = gltf["images"][img_bvs[bv_idx]]
            im = Image.open(io.BytesIO(raw))
            has_alpha = im.mode in ("RGBA", "LA") and im.getchannel("A").getextrema()[0] < 250
            if max(im.size) > max_tex:
                im.thumbnail((max_tex, max_tex), Image.Resampling.LANCZOS)
            buf = io.BytesIO()
            if has_alpha:
                im.save(buf, format="PNG", optimize=True)
                img_meta["mimeType"] = "image/png"
            else:
                im.convert("RGB").save(buf, format="JPEG", quality=quality, optimize=True)
                img_meta["mimeType"] = "image/jpeg"
            encoded = buf.getvalue()
            new_bin.extend(encoded)
            bv["byteOffset"] = new_off
            bv["byteLength"] = len(encoded)
        else:
            new_bin.extend(raw)
            bv["byteOffset"] = new_off

    if normalize:
        # Compute position bounds across all mesh primitives and normalize into unit-height Y>=0 centered X/Z
        pos_accs = set()
        for mesh in gltf.get("meshes", []):
            for prim in mesh.get("primitives", []):
                if "POSITION" in prim.get("attributes", {}):
                    pos_accs.add(prim["attributes"]["POSITION"])
        mn = [1e9, 1e9, 1e9]
        mx = [-1e9, -1e9, -1e9]
        for acc_i in pos_accs:
            acc = gltf["accessors"][acc_i]
            bv = gltf["bufferViews"][acc["bufferView"]]
            base = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
            stride = bv.get("byteStride", 12)
            for k in range(acc["count"]):
                x, y, z = struct.unpack_from("<3f", new_bin, base + k * stride)
                if x < mn[0]: mn[0] = x
                if y < mn[1]: mn[1] = y
                if z < mn[2]: mn[2] = z
                if x > mx[0]: mx[0] = x
                if y > mx[1]: mx[1] = y
                if z > mx[2]: mx[2] = z
        cx = (mn[0] + mx[0]) * 0.5
        cz = (mn[2] + mx[2]) * 0.5
        h = max(mx[1] - mn[1], 1e-5)
        scale = 1.0 / h
        for acc_i in pos_accs:
            acc = gltf["accessors"][acc_i]
            bv = gltf["bufferViews"][acc["bufferView"]]
            base = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
            stride = bv.get("byteStride", 12)
            nmin = [1e9, 1e9, 1e9]
            nmax = [-1e9, -1e9, -1e9]
            for k in range(acc["count"]):
                x, y, z = struct.unpack_from("<3f", new_bin, base + k * stride)
                nx = (x - cx) * scale
                ny = (y - mn[1]) * scale
                nz = (z - cz) * scale
                struct.pack_into("<3f", new_bin, base + k * stride, nx, ny, nz)
                for c, val in enumerate((nx, ny, nz)):
                    if val < nmin[c]: nmin[c] = val
                    if val > nmax[c]: nmax[c] = val
            acc["min"] = nmin
            acc["max"] = nmax
        # Reset any node root transforms on mesh nodes so normalized vertices sit cleanly at origin
        for n in gltf.get("nodes", []):
            if "mesh" in n:
                n.pop("translation", None)
                n.pop("scale", None)

    write_glb(out_path, gltf, new_bin)
    old_kb = in_path.stat().st_size / 1024
    new_kb = out_path.stat().st_size / 1024
    print(f"{in_path.name}: {old_kb:.0f} KB -> {new_kb:.0f} KB ({old_kb/max(new_kb,1):.1f}x smaller)")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("input")
    ap.add_argument("output")
    ap.add_argument("--max-tex", type=int, default=1024)
    ap.add_argument("--quality", type=int, default=86)
    ap.add_argument("--normalize", action="store_true")
    args = ap.parse_args()
    optimize_glb(Path(args.input), Path(args.output), args.max_tex, args.quality, args.normalize)


if __name__ == "__main__":
    main()
