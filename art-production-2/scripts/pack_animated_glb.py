"""Losslessly merge animation clips from Meshy same-rig GLBs into one game-ready GLB."""
import copy
import json
import struct
import sys
from pathlib import Path


def read_glb(path: Path):
    data = path.read_bytes()
    magic, version, length = struct.unpack_from("<4sII", data, 0)
    assert magic == b"glTF" and version == 2, f"Not GLB v2: {path}"
    offset = 12
    json_chunk = None
    bin_chunk = b""
    while offset < length:
        chunk_len, chunk_type = struct.unpack_from("<I4s", data, offset)
        offset += 8
        chunk_data = data[offset : offset + chunk_len]
        offset += chunk_len
        if chunk_type == b"JSON":
            json_chunk = json.loads(chunk_data.decode("utf-8"))
        elif chunk_type == b"BIN\x00":
            bin_chunk = chunk_data
    return json_chunk, bytearray(bin_chunk)


def write_glb(path: Path, gltf: dict, bin_data: bytearray):
    while len(bin_data) % 4 != 0:
        bin_data.append(0)
    gltf["buffers"][0]["byteLength"] = len(bin_data)
    json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    while len(json_bytes) % 4 != 0:
        json_bytes += b" "
    total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_data)
    header = struct.pack("<4sII", b"glTF", 2, total_len)
    j_hdr = struct.pack("<I4s", len(json_bytes), b"JSON")
    b_hdr = struct.pack("<I4s", len(bin_data), b"BIN\x00")
    path.write_bytes(header + j_hdr + json_bytes + b_hdr + bin_data)


def main():
    if len(sys.argv) < 4:
        raise SystemExit("Usage: pack_animated_glb.py <base_glb> <out_glb> <Name=clip.glb> [...]")
    base_path = Path(sys.argv[1])
    out_path = Path(sys.argv[2])
    clips = [arg.split("=", 1) for arg in sys.argv[3:]]

    base_json, base_bin = read_glb(base_path)
    base_nodes_by_name = {n.get("name"): i for i, n in enumerate(base_json.get("nodes", [])) if n.get("name")}
    base_json["animations"] = []

    for clip_name, clip_file in clips:
        c_json, c_bin = read_glb(Path(clip_file))
        c_nodes = c_json.get("nodes", [])
        c_anims = c_json.get("animations", [])
        if not c_anims:
            raise RuntimeError(f"No animation found in {clip_file}")
        anim = copy.deepcopy(c_anims[0])
        anim["name"] = clip_name

        # Copy only bufferViews & accessors referenced by this animation's samplers
        accessor_map = {}
        bv_map = {}

        def copy_accessor(old_acc_idx: int) -> int:
            if old_acc_idx in accessor_map:
                return accessor_map[old_acc_idx]
            acc = copy.deepcopy(c_json["accessors"][old_acc_idx])
            if "bufferView" in acc:
                old_bv = acc["bufferView"]
                if old_bv not in bv_map:
                    bv = copy.deepcopy(c_json["bufferViews"][old_bv])
                    src_off = bv.get("byteOffset", 0)
                    src_len = bv["byteLength"]
                    while len(base_bin) % 4 != 0:
                        base_bin.append(0)
                    new_off = len(base_bin)
                    base_bin.extend(c_bin[src_off : src_off + src_len])
                    bv["buffer"] = 0
                    bv["byteOffset"] = new_off
                    new_bv_idx = len(base_json["bufferViews"])
                    base_json["bufferViews"].append(bv)
                    bv_map[old_bv] = new_bv_idx
                acc["bufferView"] = bv_map[old_bv]
            new_acc_idx = len(base_json["accessors"])
            base_json["accessors"].append(acc)
            accessor_map[old_acc_idx] = new_acc_idx
            return new_acc_idx

        for sampler in anim["samplers"]:
            sampler["input"] = copy_accessor(sampler["input"])
            sampler["output"] = copy_accessor(sampler["output"])

        remapped_channels = []
        for ch in anim["channels"]:
            old_node_idx = ch["target"].get("node")
            if old_node_idx is None:
                continue
            node_name = c_nodes[old_node_idx].get("name")
            if node_name not in base_nodes_by_name:
                raise RuntimeError(f"Bone/node '{node_name}' in {clip_file} not found in base {base_path}")
            ch["target"]["node"] = base_nodes_by_name[node_name]
            remapped_channels.append(ch)
        anim["channels"] = remapped_channels
        base_json["animations"].append(anim)
        print(f"Packed clip '{clip_name}' ({len(remapped_channels)} channels) from {clip_file}")

    write_glb(out_path, base_json, base_bin)
    print(f"Wrote {out_path} ({out_path.stat().st_size / 1048576:.2f} MiB, {len(base_json['animations'])} clips)")


if __name__ == "__main__":
    main()
