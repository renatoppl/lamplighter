"""Bake a realistic closed staff-grip pose into the Lamplighter's left hand & arm across all animations.

1. Curls all 4 left fingers (Index, Middle, Ring, Pinky) and wraps the opposing LeftThumb around a
   cylinder centered inside the hollow of the left palm (LeftHand local: X=0.0, Y=0.112, Z=+0.062,
   radius ~0.017, axis = LeftHand -X).
2. In Idle, Walking, and Running, smoothly adjusts LeftArm/LeftForeArm/LeftHand so the character
   carries the tall wooden staff naturally upright at his left side (matching art/lamplighter.png)
   while keeping natural torso/shoulder motion.
3. In Kindle, preserves the full arm raise while orienting LeftHand so the gripped staff leans
   cleanly forward and upward toward the lamp.
"""
import json
import math
import struct
import sys
from pathlib import Path

# Import math & glTF helpers from fix_faun_hooves.py in the same directory
sys.path.insert(0, str(Path(__file__).resolve().parent))
from fix_faun_hooves import (
    apply_trs_point,
    mul_trs,
    q_conj,
    q_from_axis_angle,
    q_from_to,
    q_mul,
    q_norm,
    q_rot,
    q_slerp,
    read_accessor_floats,
    read_glb,
    sample_track,
    v_add,
    v_cross,
    v_dot,
    v_norm,
    v_sub,
    write_accessor_floats,
    write_glb,
)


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

    def get_chain(idx):
        ch = []
        c = idx
        while c is not None:
            ch.append(c)
            c = parent_of.get(c)
        ch.reverse()
        return ch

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

    # Compute desired local rotations for all 15 left finger bones relative to their rest rotations
    # Note: in glTF, Index1/Middle1/Ring1/Pinky1 have rest rotation ~180 deg around Y (flipping X & Z),
    # so their bone-local +X points along LeftHand -X.
    # Let's determine curl direction programmatically by checking which sign moves finger tip toward LeftHand +Z (palm)!
    lh_idx = name_to_idx["mixamorig:LeftHand"]
    la_idx = name_to_idx["mixamorig:LeftArm"]
    lfa_idx = name_to_idx["mixamorig:LeftForeArm"]
    ls_idx = name_to_idx["mixamorig:LeftShoulder"]

    # Helper: transform a node's world position into LeftHand local space
    def in_lh_space(node_idx, overrides=None):
        lh_w = world_trs(lh_idx, overrides)
        nw = world_trs(node_idx, overrides)
        dp = q_rot(q_conj(lh_w[1]), v_sub(nw[0], lh_w[0]))
        return dp

    # Determine curl sign for Index1 (rotating around bone local X so Index2 moves toward +Z in LeftHand space)
    idx1 = name_to_idx["mixamorig:LeftHandIndex1"]
    idx2 = name_to_idx["mixamorig:LeftHandIndex2"]
    r_idx1 = rest_trs(idx1)[1]
    z_pos = in_lh_space(idx2, {idx1: (None, q_norm(q_mul(r_idx1, q_from_axis_angle((1, 0, 0), math.radians(45)))), None)})[2]
    z_neg = in_lh_space(idx2, {idx1: (None, q_norm(q_mul(r_idx1, q_from_axis_angle((1, 0, 0), math.radians(-45)))), None)})[2]
    curl_sign = 1.0 if z_pos > z_neg else -1.0
    print(f"Finger X-curl sign toward palm (+Z): {curl_sign:+.0f} (z_pos={z_pos:.4f}, z_neg={z_neg:.4f})")

    # Build closed grip rotations for all 4 fingers wrapping around staff centered at (Y=0.122, Z=+0.048)
    # Slightly gentler seg1 bend pushes the finger loop cleanly out clear of the cuff!
    finger_grip = {}
    finger_angles = {
        "Index": (44.0, 78.0, 62.0),
        "Middle": (46.0, 80.0, 62.0),
        "Ring": (48.0, 82.0, 64.0),
        "Pinky": (50.0, 82.0, 64.0),
    }
    for fname, (a1, a2, a3) in finger_angles.items():
        for seg, deg in [(1, a1), (2, a2), (3, a3)]:
            ni = name_to_idx[f"mixamorig:LeftHand{fname}{seg}"]
            r0 = rest_trs(ni)[1]
            dq = q_from_axis_angle((1.0, 0.0, 0.0), curl_sign * math.radians(deg))
            finger_grip[ni] = q_norm(q_mul(r0, dq))

    # Build opposing thumb wrap around the front of the staff cylinder (centered at Y=0.112, Z=+0.062)
    # Test thumb1 axes to find which rotation pulls Thumb2/Thumb3 toward (+X=0.0, +Y=0.105, +Z=+0.085)
    t1 = name_to_idx["mixamorig:LeftHandThumb1"]
    t2 = name_to_idx["mixamorig:LeftHandThumb2"]
    t3 = name_to_idx["mixamorig:LeftHandThumb3"]
    r_t1 = rest_trs(t1)[1]
    r_t2 = rest_trs(t2)[1]
    r_t3 = rest_trs(t3)[1]

    # Optimize thumb1 + thumb2 + thumb3 cleanly via small grid search so Thumb2 sits on the
    # outer-front side of the staff (-0.015, 0.095, +0.072) and Thumb3 wraps across the front (+0.015, 0.112, +0.082)
    best_thumb = None
    best_err = 1e9
    for ax in range(-60, 75, 15):
        for az in range(-75, 75, 15):
            q1 = q_norm(q_mul(r_t1, q_mul(q_from_axis_angle((1, 0, 0), math.radians(ax)), q_from_axis_angle((0, 0, 1), math.radians(az)))))
            for b2 in range(-60, 75, 15):
                q2 = q_norm(q_mul(r_t2, q_from_axis_angle((0, 0, 1), math.radians(b2))))
                ov = {t1: (None, q1, None), t2: (None, q2, None)}
                p2 = in_lh_space(t2, ov)
                p3 = in_lh_space(t3, ov)
                # Target: p2 near (-0.032, 0.088, +0.052), p3 wrapping cleanly around front of shaft near (-0.012, 0.122, +0.072)
                err = (
                    (p2[0] + 0.032) ** 2 + (p2[1] - 0.088) ** 2 + (p2[2] - 0.052) ** 2
                    + 1.5 * ((p3[0] + 0.012) ** 2 + (p3[1] - 0.122) ** 2 + (p3[2] - 0.072) ** 2)
                )
                if err < best_err:
                    best_err = err
                    best_thumb = (q1, q2, p2, p3, ax, az, b2)
    q_t1, q_t2, p2_best, p3_best, ax_b, az_b, b2_b = best_thumb
    # Curl tip slightly inward around same axis as thumb2
    q_t3 = q_norm(q_mul(r_t3, q_from_axis_angle((0, 0, 1), math.radians(b2_b * 0.65))))
    finger_grip[t1] = q_t1
    finger_grip[t2] = q_t2
    finger_grip[t3] = q_t3
    print(f"Thumb wrap solved (ax={ax_b}, az={az_b}, b2={b2_b}): t2={[round(v,4) for v in p2_best]}, t3={[round(v,4) for v in p3_best]}")

    # Print resulting finger joint positions in LeftHand local space for verification
    ov_f = {ni: (None, q, None) for ni, q in finger_grip.items()}
    for fn in ["Index", "Middle", "Ring", "Pinky"]:
        p2 = in_lh_space(name_to_idx[f"mixamorig:LeftHand{fn}2"], ov_f)
        p3 = in_lh_space(name_to_idx[f"mixamorig:LeftHand{fn}3"], ov_f)
        print(f"  {fn:6s}: seg2={[round(v,4) for v in p2]}, seg3={[round(v,4) for v in p3]}")

    # Measure LeftArm/LeftForeArm/LeftHand carry pose for Idle, Walking, Running:
    # We want the left upper arm down and slightly forward by his side, forearm bent forward ~82 deg
    # (just like art/lamplighter.png!), and LeftHand rotated so:
    #   - LeftHand local -X (staff UP axis) points nearly straight UP (0, +1, 0) in character space!
    #   - LeftHand local +Z (palm) faces slightly inward toward the body/right (-X/+Z) so fingers wrap naturally!
    hips_idx = name_to_idx["mixamorig:Hips"]

    for anim in gltf.get("animations", []):
        clip_name = anim.get("name", "unnamed")
        tracks = {}
        for ch in anim["channels"]:
            ni = ch["target"]["node"]
            path = ch["target"]["path"]
            samp = anim["samplers"][ch["sampler"]]
            times = read_accessor_floats(gltf, bin_data, samp["input"])
            vals = read_accessor_floats(gltf, bin_data, samp["output"])
            tracks[(ni, path)] = (times, vals, samp["output"])

        # 1. Overwrite all 15 left finger rotation tracks with the closed grip pose
        for ni, q_grip in finger_grip.items():
            if (ni, "rotation") in tracks:
                ts, vs, acc = tracks[(ni, "rotation")]
                write_accessor_floats(gltf, bin_data, acc, [q_grip] * len(vs))

        # 2. Orient LeftArm, LeftForeArm, and LeftHand cleanly for carrying/using the staff
        la_ts, la_vs, la_acc = tracks[(la_idx, "rotation")]
        lfa_ts, lfa_vs, lfa_acc = tracks[(lfa_idx, "rotation")]
        lh_ts, lh_vs, lh_acc = tracks[(lh_idx, "rotation")]
        n_frames = len(lh_ts)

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

        new_la = list(la_vs)
        new_lfa = list(lfa_vs)
        new_lh = list(lh_vs)

        # In Idle, Mixamo's root Hips yaw is -43.5 deg (-0.76 rad), so character forward is rotated around Y
        idle_rot_y = -0.76 if clip_name == "Idle" else 0.0
        char_fwd = (math.sin(idle_rot_y), 0.0, math.cos(idle_rot_y))
        char_left = (math.cos(idle_rot_y), 0.0, -math.sin(idle_rot_y))
        char_up = (0.0, 1.0, 0.0)

        for fi in range(n_frames):
            t = lh_ts[fi]
            ov = eval_overrides(t)

            if clip_name in ("Idle", "Walking", "Running"):
                # Subtle natural walk/run arm sway
                phase = (fi / max(1, n_frames - 1)) * math.pi * 2.0
                sway = math.sin(phase) * (0.05 if clip_name == "Walking" else 0.09 if clip_name == "Running" else 0.015)

                # Aim LeftArm (+Y bone axis) downward and gently out to his left (+0.32 left, -0.93 down, +0.16 fwd)
                # matching art/lamplighter.png waist-level staff carry!
                ls_w = world_trs(ls_idx, ov)
                la_w = world_trs(la_idx, ov)
                desired_arm_dir = v_norm(
                    v_add(
                        v_add(v_scale_vec(char_left, 0.32), v_scale_vec(char_up, -0.93)),
                        v_scale_vec(char_fwd, 0.16 + sway),
                    )
                )
                cur_arm_dir = q_rot(la_w[1], (0.0, 1.0, 0.0))
                q_arm_world = q_norm(q_mul(q_from_to(cur_arm_dir, desired_arm_dir), la_w[1]))
                la_local = q_norm(q_mul(q_conj(ls_w[1]), q_arm_world))
                la_local = q_slerp(la_vs[fi], la_local, 0.90)
                new_la[fi] = la_local
                ov[la_idx] = (ov[la_idx][0], la_local, ov[la_idx][2])

                # Aim LeftForeArm (+Y bone axis) forward-downward and outward at waist level (+0.45 left, -0.40 down, +0.80 fwd)
                # with explicit orthonormal basis so the embroidered cuff never twists!
                la_w2 = world_trs(la_idx, ov)
                fore_y = v_norm(
                    v_add(
                        v_add(v_scale_vec(char_left, 0.45), v_scale_vec(char_up, -0.40 + sway * 0.4)),
                        v_scale_vec(char_fwd, 0.80),
                    )
                )
                staff_up = v_norm(v_add(v_add(v_scale_vec(char_up, 0.995), v_scale_vec(char_fwd, 0.04)), v_scale_vec(char_left, 0.05)))
                fore_x = v_norm(v_cross(fore_y, v_cross(staff_up, fore_y)))
                # Ensure fore_x points opposite staff_up (matching LeftHand -X = staff_up)
                if v_dot(fore_x, staff_up) > 0:
                    fore_x = (-fore_x[0], -fore_x[1], -fore_x[2])
                fore_z = v_norm(v_cross(fore_x, fore_y))
                q_fore_world = quat_from_basis(fore_x, fore_y, fore_z)
                lfa_local = q_norm(q_mul(q_conj(la_w2[1]), q_fore_world))
                new_lfa[fi] = lfa_local
                ov[lfa_idx] = (ov[lfa_idx][0], lfa_local, ov[lfa_idx][2])

                # Orient LeftHand cleanly with local -X = staff_up and local +Y aligned smoothly with forearm
                lfa_w2 = world_trs(lfa_idx, ov)
                x_ax = (-staff_up[0], -staff_up[1], -staff_up[2])
                z_ax = v_norm(v_cross(x_ax, fore_y))
                y_ax = v_norm(v_cross(z_ax, x_ax))
                q_hand_world = quat_from_basis(x_ax, y_ax, z_ax)
                lh_local = q_norm(q_mul(q_conj(lfa_w2[1]), q_hand_world))
                new_lh[fi] = lh_local
            else:
                # Kindle: preserve the full arm raise, and cleanly align LeftHand wrist so the gripped staff
                # stays upright-to-forward-tilted (never flopping backward or twisting inside the arm)
                lfa_w = world_trs(lfa_idx, ov)
                lh_w = world_trs(lh_idx, ov)
                # Measure how high the hand is raised (progress of kindle reach)
                # Keep staff_up pointing upward + forward toward the lamp
                cur_y = q_rot(lh_w[1], (0.0, 1.0, 0.0))
                staff_up = v_norm((0.04, 0.92, 0.38))
                x_ax = (-staff_up[0], -staff_up[1], -staff_up[2])
                z_ax = v_norm(v_cross(x_ax, cur_y))
                if v_dot(z_ax, z_ax) < 1e-4:
                    z_ax = (-1.0, 0.0, 0.0)
                y_ax = v_norm(v_cross(z_ax, x_ax))
                q_hand_world = quat_from_basis(x_ax, y_ax, z_ax)
                lh_local = q_norm(q_mul(q_conj(lfa_w[1]), q_hand_world))
                new_lh[fi] = lh_local

        write_accessor_floats(gltf, bin_data, la_acc, new_la)
        write_accessor_floats(gltf, bin_data, lfa_acc, new_lfa)
        write_accessor_floats(gltf, bin_data, lh_acc, new_lh)
        print(f"Updated left-hand grip & carry pose for clip '{clip_name}' ({n_frames} frames)")

    write_glb(out_path, gltf, bin_data)
    print(f"Saved gripped GLB: {out_path} ({out_path.stat().st_size / 1048576:.2f} MiB)")


def v_scale_vec(v, s):
    return (v[0] * s, v[1] * s, v[2] * s)


def quat_from_basis(x_ax, y_ax, z_ax):
    """Convert right-handed orthonormal columns (x_ax, y_ax, z_ax) to glTF quaternion [x, y, z, w]."""
    m00, m10, m20 = x_ax
    m01, m11, m21 = y_ax
    m02, m12, m22 = z_ax
    tr = m00 + m11 + m22
    if tr > 0.0:
        s = math.sqrt(tr + 1.0) * 2.0
        w = 0.25 * s
        x = (m21 - m12) / s
        y = (m02 - m20) / s
        z = (m10 - m01) / s
    elif m00 > m11 and m00 > m22:
        s = math.sqrt(1.0 + m00 - m11 - m22) * 2.0
        w = (m21 - m12) / s
        x = 0.25 * s
        y = (m01 + m10) / s
        z = (m02 + m20) / s
    elif m11 > m22:
        s = math.sqrt(1.0 + m11 - m00 - m22) * 2.0
        w = (m02 - m20) / s
        x = (m01 + m10) / s
        y = 0.25 * s
        z = (m12 + m21) / s
    else:
        s = math.sqrt(1.0 + m22 - m00 - m11) * 2.0
        w = (m10 - m01) / s
        x = (m02 + m20) / s
        y = (m12 + m21) / s
        z = 0.25 * s
    return q_norm((x, y, z, w))


if __name__ == "__main__":
    main()
