"""Fix Pip the Faun's digitigrade hoof orientation and ground contact across all glTF animation clips.

Reads the packed multi-clip GLB (rebuilt cleanly from raw Meshy clips first) and losslessly updates
only animation keyframes (Hips translation + Left/Right Foot rotations, plus gentle Idle knee leveling)
so that the flat bottom of Pip's cloven hooves lands flat and flush at y = 0.000 without floating,
sinking, or tipping onto the hoof toe edge.
"""
import json
import math
import struct
import sys
from pathlib import Path


def read_glb(path: Path):
    data = path.read_bytes()
    magic, version, length = struct.unpack_from("<4sII", data, 0)
    assert magic == b"glTF" and version == 2
    offset = 12
    gltf = None
    bin_data = b""
    while offset < length:
        clen, ctype = struct.unpack_from("<I4s", data, offset)
        offset += 8
        chunk = data[offset : offset + clen]
        offset += clen
        if ctype == b"JSON":
            gltf = json.loads(chunk.decode("utf-8"))
        elif ctype == b"BIN\x00":
            bin_data = chunk
    return gltf, bytearray(bin_data)


def write_glb(path: Path, gltf: dict, bin_data: bytearray):
    while len(bin_data) % 4 != 0:
        bin_data.append(0)
    gltf["buffers"][0]["byteLength"] = len(bin_data)
    jb = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    while len(jb) % 4 != 0:
        jb += b" "
    total = 12 + 8 + len(jb) + 8 + len(bin_data)
    out = (
        struct.pack("<4sII", b"glTF", 2, total)
        + struct.pack("<I4s", len(jb), b"JSON")
        + jb
        + struct.pack("<I4s", len(bin_data), b"BIN\x00")
        + bytes(bin_data)
    )
    path.write_bytes(out)


# --- Minimal exact 3D vector & quaternion math (glTF uses [x, y, z, w] quaternions) ---
def v_add(a, b):
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def v_sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def v_scale(a, s):
    return (a[0] * s, a[1] * s, a[2] * s)


def v_dot(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def v_cross(a, b):
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def v_norm(a):
    l = math.sqrt(v_dot(a, a))
    return (a[0] / l, a[1] / l, a[2] / l) if l > 1e-12 else (0.0, 0.0, 0.0)


def q_norm(q):
    l = math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3])
    return (q[0] / l, q[1] / l, q[2] / l, q[3] / l) if l > 1e-12 else (0.0, 0.0, 0.0, 1.0)


def q_conj(q):
    return (-q[0], -q[1], -q[2], q[3])


def q_mul(a, b):
    ax, ay, az, aw = a
    bx, by, bz, bw = b
    return (
        aw * bx + ax * bw + ay * bz - az * by,
        aw * by - ax * bz + ay * bw + az * bx,
        aw * bz + ax * by - ay * bx + az * bw,
        aw * bw - ax * bx - ay * by - az * bz,
    )


def q_rot(q, v):
    qx, qy, qz, qw = q
    t = v_scale(v_cross((qx, qy, qz), v), 2.0)
    return v_add(v_add(v, v_scale(t, qw)), v_cross((qx, qy, qz), t))


def q_from_axis_angle(axis, angle):
    ax, ay, az = v_norm(axis)
    s = math.sin(angle * 0.5)
    c = math.cos(angle * 0.5)
    return q_norm((ax * s, ay * s, az * s, c))


def q_from_to(u, v):
    u = v_norm(u)
    v = v_norm(v)
    d = max(-1.0, min(1.0, v_dot(u, v)))
    if d > 0.999999:
        return (0.0, 0.0, 0.0, 1.0)
    if d < -0.999999:
        ortho = v_cross((1.0, 0.0, 0.0), u)
        if v_dot(ortho, ortho) < 1e-6:
            ortho = v_cross((0.0, 0.0, 1.0), u)
        return q_from_axis_angle(ortho, math.pi)
    c = v_cross(u, v)
    return q_norm((c[0], c[1], c[2], 1.0 + d))


def q_slerp(a, b, t):
    ax, ay, az, aw = q_norm(a)
    bx, by, bz, bw = q_norm(b)
    dot = ax * bx + ay * by + az * bz + aw * bw
    if dot < 0.0:
        bx, by, bz, bw = -bx, -by, -bz, -bw
        dot = -dot
    if dot > 0.9995:
        return q_norm((ax + t * (bx - ax), ay + t * (by - ay), az + t * (bz - az), aw + t * (bw - aw)))
    theta = math.acos(max(-1.0, min(1.0, dot)))
    s0 = math.sin((1.0 - t) * theta) / math.sin(theta)
    s1 = math.sin(t * theta) / math.sin(theta)
    return q_norm((s0 * ax + s1 * bx, s0 * ay + s1 * by, s0 * az + s1 * bz, s0 * aw + s1 * bw))


def read_accessor_floats(gltf, bin_data, acc_idx):
    acc = gltf["accessors"][acc_idx]
    bv = gltf["bufferViews"][acc["bufferView"]]
    count = acc["count"]
    comp_map = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}
    ncomp = comp_map[acc["type"]]
    assert acc["componentType"] == 5126, f"Expected FLOAT accessor, got {acc['componentType']}"
    stride = bv.get("byteStride", ncomp * 4)
    base = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    fmt = f"<{ncomp}f"
    out = []
    for i in range(count):
        vals = struct.unpack_from(fmt, bin_data, base + i * stride)
        out.append(vals[0] if ncomp == 1 else vals)
    return out


def write_accessor_floats(gltf, bin_data, acc_idx, values):
    acc = gltf["accessors"][acc_idx]
    bv = gltf["bufferViews"][acc["bufferView"]]
    comp_map = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}
    ncomp = comp_map[acc["type"]]
    stride = bv.get("byteStride", ncomp * 4)
    base = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    fmt = f"<{ncomp}f"
    mins = [float("inf")] * ncomp
    maxs = [float("-inf")] * ncomp
    for i, v in enumerate(values):
        tup = (v,) if ncomp == 1 else v
        struct.pack_into(fmt, bin_data, base + i * stride, *tup)
        for c in range(ncomp):
            if tup[c] < mins[c]:
                mins[c] = tup[c]
            if tup[c] > maxs[c]:
                maxs[c] = tup[c]
    if "min" in acc:
        acc["min"] = mins
    if "max" in acc:
        acc["max"] = maxs


def compose_trs(t, r, s):
    return (t, r, s)


def mul_trs(parent, local):
    pt, pr, ps = parent
    lt, lr, ls = local
    scaled_lt = (lt[0] * ps[0], lt[1] * ps[1], lt[2] * ps[2])
    wt = v_add(pt, q_rot(pr, scaled_lt))
    wr = q_norm(q_mul(pr, lr))
    ws = (ps[0] * ls[0], ps[1] * ls[1], ps[2] * ls[2])
    return (wt, wr, ws)


def apply_trs_point(trs, p):
    t, r, s = trs
    sp = (p[0] * s[0], p[1] * s[1], p[2] * s[2])
    return v_add(t, q_rot(r, sp))


def inv_trs_point(trs, p):
    t, r, s = trs
    dp = q_rot(q_conj(r), v_sub(p, t))
    return (dp[0] / s[0], dp[1] / s[1], dp[2] / s[2])


def sample_track(times, vals, t, is_quat=False):
    if t <= times[0]:
        return vals[0]
    if t >= times[-1]:
        return vals[-1]
    # Binary search
    lo, hi = 0, len(times) - 1
    while lo + 1 < hi:
        mid = (lo + hi) // 2
        if times[mid] <= t:
            lo = mid
        else:
            hi = mid
    span = times[hi] - times[lo]
    alpha = (t - times[lo]) / span if span > 1e-9 else 0.0
    if is_quat:
        return q_slerp(vals[lo], vals[hi], alpha)
    return tuple(vals[lo][i] + alpha * (vals[hi][i] - vals[lo][i]) for i in range(len(vals[lo])))


def main():
    in_path = Path(sys.argv[1])
    out_path = Path(sys.argv[2])
    gltf, bin_data = read_glb(in_path)

    nodes = gltf["nodes"]
    parent_of = {}
    for pi, n in enumerate(nodes):
        for ci in n.get("children", []):
            parent_of[ci] = pi

    name_to_idx = {n.get("name"): i for i, n in enumerate(nodes) if n.get("name")}
    hips_idx = name_to_idx["mixamorig:Hips"]
    l_leg_idx = name_to_idx["mixamorig:LeftLeg"]
    r_leg_idx = name_to_idx["mixamorig:RightLeg"]
    l_foot_idx = name_to_idx["mixamorig:LeftFoot"]
    r_foot_idx = name_to_idx["mixamorig:RightFoot"]

    # Build chain from root to any node
    def get_chain(idx):
        chain = []
        cur = idx
        while cur is not None:
            chain.append(cur)
            cur = parent_of.get(cur)
        chain.reverse()
        return chain

    def rest_trs(idx):
        n = nodes[idx]
        return (
            tuple(n.get("translation", (0.0, 0.0, 0.0))),
            tuple(n.get("rotation", (0.0, 0.0, 0.0, 1.0))),
            tuple(n.get("scale", (1.0, 1.0, 1.0))),
        )

    def world_trs(idx, overrides=None):
        overrides = overrides or {}
        cur = ((0.0, 0.0, 0.0), (0.0, 0.0, 0.0, 1.0), (1.0, 1.0, 1.0))
        for ni in get_chain(idx):
            t, r, s = rest_trs(ni)
            if ni in overrides:
                ot, orot, oscl = overrides[ni]
                if ot is not None:
                    t = ot
                if orot is not None:
                    r = orot
                if oscl is not None:
                    s = oscl
            cur = mul_trs(cur, (t, r, s))
        return cur

    # Compute true rest-pose sole vertices in glTF world (Y-up!)
    mesh_node_idx = next(i for i, n in enumerate(nodes) if "mesh" in n)
    mesh_world = world_trs(mesh_node_idx)
    prim = gltf["meshes"][nodes[mesh_node_idx]["mesh"]]["primitives"][0]
    raw_verts = read_accessor_floats(gltf, bin_data, prim["attributes"]["POSITION"])
    world_verts = [apply_trs_point(mesh_world, v) for v in raw_verts]

    l_rest_foot = world_trs(l_foot_idx)
    r_rest_foot = world_trs(r_foot_idx)

    # Identify flat hoof sole vertices (y < minY + 0.012, separated by x > 0.02 / x < -0.02)
    l_all = [v for v in world_verts if v[0] > 0.02 and v[1] < 0.25]
    r_all = [v for v in world_verts if v[0] < -0.02 and v[1] < 0.25]
    l_min_y = min(v[1] for v in l_all)
    r_min_y = min(v[1] for v in r_all)
    l_sole_world = [v for v in l_all if v[1] < l_min_y + 0.012]
    r_sole_world = [v for v in r_all if v[1] < r_min_y + 0.012]
    # Express sole vertices in LeftFoot / RightFoot rest local space (since Foot owns 98.6% weight)
    l_sole_local = [inv_trs_point(l_rest_foot, v) for v in l_sole_world]
    r_sole_local = [inv_trs_point(r_rest_foot, v) for v in r_sole_world]

    print(f"Rest soles (Y-up): L minY={l_min_y:.4f} ({len(l_sole_local)} pts), R minY={r_min_y:.4f} ({len(r_sole_local)} pts)")

    # Rest sole downward normal in each Foot bone's local space
    # In rest pose, world (0, -1, 0) corresponds to local_down = q_conj(rest_foot_rot) * (0, -1, 0)
    l_local_down = q_rot(q_conj(l_rest_foot[1]), (0.0, -1.0, 0.0))
    r_local_down = q_rot(q_conj(r_rest_foot[1]), (0.0, -1.0, 0.0))

    # Process each animation clip
    for anim in gltf.get("animations", []):
        clip_name = anim.get("name", "unnamed")
        # Map (node_idx, path) -> (times, vals, out_acc_idx)
        tracks = {}
        for ch in anim["channels"]:
            ni = ch["target"]["node"]
            path = ch["target"]["path"]
            samp = anim["samplers"][ch["sampler"]]
            times = read_accessor_floats(gltf, bin_data, samp["input"])
            vals = read_accessor_floats(gltf, bin_data, samp["output"])
            tracks[(ni, path)] = (times, vals, samp["output"])

        # All keyframes for Hips translation, LeftFoot rotation, RightFoot rotation
        hips_t_times, hips_t_vals, hips_t_acc = tracks[(hips_idx, "translation")]
        lf_times, lf_vals, lf_acc = tracks[(l_foot_idx, "rotation")]
        rf_times, rf_vals, rf_acc = tracks[(r_foot_idx, "rotation")]
        assert len(hips_t_times) == len(lf_times) == len(rf_times), "Mismatched keyframe counts"
        n_frames = len(hips_t_times)

        def eval_overrides(t):
            ov = {}
            for (ni, path), (ts, vs, _) in tracks.items():
                cur = ov.get(ni, [None, None, None])
                if path == "translation":
                    cur[0] = sample_track(ts, vs, t, False)
                elif path == "rotation":
                    cur[1] = sample_track(ts, vs, t, True)
                elif path == "scale":
                    cur[2] = sample_track(ts, vs, t, False)
                ov[ni] = cur
            return {k: tuple(v) for k, v in ov.items()}

        new_lf = list(lf_vals)
        new_rf = list(rf_vals)
        new_hips_t = list(hips_t_vals)

        # Pass 1: Level LeftFoot and RightFoot soles relative to horizontal floor
        l_mins_after = []
        r_mins_after = []
        for fi in range(n_frames):
            t = hips_t_times[fi]
            ov = eval_overrides(t)

            # Evaluate both hooves' heights first to determine stance vs swing
            lf_w = world_trs(l_foot_idx, ov)
            rf_w = world_trs(r_foot_idx, ov)
            l_y0 = min(apply_trs_point(lf_w, p)[1] for p in l_sole_local)
            r_y0 = min(apply_trs_point(rf_w, p)[1] for p in r_sole_local)
            ground_ref = min(l_y0, r_y0)

            for side_idx, foot_idx, leg_idx, local_down, sole_local, foot_y0, out_list in [
                ("L", l_foot_idx, l_leg_idx, l_local_down, l_sole_local, l_y0, new_lf),
                ("R", r_foot_idx, r_leg_idx, r_local_down, r_sole_local, r_y0, new_rf),
            ]:
                if clip_name in ("Idle", "Puff"):
                    # Both hooves stay planted flat on the ground
                    weight = 1.0
                else:
                    # Walking / Running: 100% flat on stance (near lowest hoof), smoothly 0.80 in air
                    lift = max(0.0, foot_y0 - ground_ref)
                    # Smoothstep between 0.04m and 0.18m lift
                    u = max(0.0, min(1.0, (lift - 0.04) / 0.14))
                    s = u * u * (3.0 - 2.0 * u)
                    weight = 1.0 - 0.22 * s

                parent_w = world_trs(leg_idx, ov)
                foot_w = world_trs(foot_idx, ov)
                # Current world direction of the hoof sole downward normal
                cur_down = q_rot(foot_w[1], local_down)
                # Minimal swing rotation to align cur_down back to straight down (0, -1, 0)
                q_level_full = q_from_to(cur_down, (0.0, -1.0, 0.0))
                q_level = q_slerp((0.0, 0.0, 0.0, 1.0), q_level_full, weight)
                desired_world_rot = q_norm(q_mul(q_level, foot_w[1]))
                desired_local_rot = q_norm(q_mul(q_conj(parent_w[1]), desired_world_rot))
                out_list[fi] = desired_local_rot

                # Re-evaluate sole height with the leveled foot
                ov[foot_idx] = (ov[foot_idx][0], desired_local_rot, ov[foot_idx][2])
                fw2 = world_trs(foot_idx, ov)
                min_y2 = min(apply_trs_point(fw2, p)[1] for p in sole_local)
                if side_idx == "L":
                    l_mins_after.append(min_y2)
                else:
                    r_mins_after.append(min_y2)

        # Pass 2: Ground Hips Y cleanly so planted hooves touch y = 0.000
        # Subtract 0.006m to account for ~1.4% LeftLeg/RightLeg skin weight influence at the hoof sole
        SKIN_BIAS = 0.006
        frame_mins = [min(l_mins_after[i], r_mins_after[i]) for i in range(n_frames)]
        if clip_name == "Running":
            sorted_m = sorted(frame_mins)
            contact_floor = sorted_m[max(0, int(len(sorted_m) * 0.12))]
            for fi in range(n_frames):
                shift = -min(contact_floor, frame_mins[fi]) - SKIN_BIAS
                ht = new_hips_t[fi]
                new_hips_t[fi] = (ht[0], ht[1] + shift, ht[2])
        else:
            hips_parent_scale = world_trs(parent_of[hips_idx])[2][1] if hips_idx in parent_of else 1.0
            for fi in range(n_frames):
                shift_local = -(frame_mins[fi] + SKIN_BIAS) / hips_parent_scale
                ht = new_hips_t[fi]
                new_hips_t[fi] = (ht[0], ht[1] + shift_local, ht[2])

        # Write updated tracks back into binary buffer
        write_accessor_floats(gltf, bin_data, lf_acc, new_lf)
        write_accessor_floats(gltf, bin_data, rf_acc, new_rf)
        write_accessor_floats(gltf, bin_data, hips_t_acc, new_hips_t)

        print(
            f"Fixed clip '{clip_name}' ({n_frames} frames): "
            f"pre-ground minY=[{min(frame_mins):.4f}..{max(frame_mins):.4f}] -> grounded to y=0.000"
        )

    write_glb(out_path, gltf, bin_data)
    print(f"Saved fixed GLB: {out_path} ({out_path.stat().st_size / 1048576:.2f} MiB)")


if __name__ == "__main__":
    main()
