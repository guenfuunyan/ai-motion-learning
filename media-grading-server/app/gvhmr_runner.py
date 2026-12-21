"""Runs GVHMR on one video and saves the SMPL joints (frames, 22, 3) as npz key "joints".

Must run INSIDE WSL with the GVHMR venv Python (CUDA torch); app/gvhmr_engine.py launches it with wsl.exe.
"""
from __future__ import annotations
import argparse
import os
import shutil
import sys
from pathlib import Path
def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--gvhmr-repo", required=True)
    parser.add_argument("--video", required=True)
    parser.add_argument("--checkpoint", required=True)
    parser.add_argument("--output-root", required=True)
    parser.add_argument("--output-pose", required=True)
    parser.add_argument("--static-camera", choices=("true", "false"), default="true")
    return parser.parse_args()
def _limit_host_memory(repo: Path, torch) -> None:
    """Keep the WSL VM small: Windows hosts with a small commit limit kill a VM that grows to ~16 GB.

    Checkpoints are loaded with mmap (no extra CPU copy) and their clean pages are evicted from the
    guest page cache every 0.5 s. Same trick as the verified standalone launcher; GVHMR source is untouched.
    """
    import glob
    import threading
    import time

    original = torch.load

    def load(f, *args, **kwargs):
        if isinstance(f, (str, os.PathLike)) and "mmap" not in kwargs and str(f).endswith((".ckpt", ".pth", ".pt")):
            try:
                return original(f, *args, mmap=True, **kwargs)
            except Exception:
                pass
        return original(f, *args, **kwargs)

    torch.load = load
    files = glob.glob(str(repo / "inputs/checkpoints/**/*.*"), recursive=True)

    def evict() -> None:
        while True:
            for path in files:
                try:
                    fd = os.open(path, os.O_RDONLY)
                    os.posix_fadvise(fd, 0, 0, os.POSIX_FADV_DONTNEED)
                    os.close(fd)
                except OSError:
                    pass
            time.sleep(0.5)

    threading.Thread(target=evict, daemon=True).start()


def main() -> None:
    args = parse_args()
    repo = Path(args.gvhmr_repo).resolve()
    source_video = Path(args.video).resolve()
    checkpoint = Path(args.checkpoint).resolve()
    output_root = Path(args.output_root).resolve()
    output_path = Path(args.output_pose).resolve()
    if not source_video.is_file() or not checkpoint.is_file():
        raise FileNotFoundError("The input video or GVHMR checkpoint does not exist")
    os.chdir(repo)
    sys.path.insert(0, str(repo))
    import hydra
    import numpy as np
    import torch
    from hydra import compose, initialize_config_module
    from hmr4d.configs import register_store_gvhmr
    from tools.demo.demo import load_data_dict, run_preprocess
    if not torch.cuda.is_available():
        raise RuntimeError("CUDA is unavailable in the configured GVHMR Python environment")
    _limit_host_memory(repo, torch)
    register_store_gvhmr()
    with initialize_config_module(version_base="1.3", config_module="hmr4d.configs"):
        cfg = compose(
            config_name="demo",
            overrides=[
                f"video_name={source_video.stem}",
                f"static_cam={args.static_camera}",
                "verbose=false",
                "use_dpvo=false",
                f"output_root={output_root}",
                f"ckpt_path={checkpoint}",
            ],
        )
    Path(cfg.output_dir).mkdir(parents=True, exist_ok=True)  # demo.py creates these two too
    Path(cfg.preprocess_dir).mkdir(parents=True, exist_ok=True)
    video_path = Path(cfg.video_path).resolve()
    video_path.parent.mkdir(parents=True, exist_ok=True)
    if not video_path.exists():
        shutil.copyfile(source_video, video_path)
    cfg.video_path = str(video_path)  # GVHMR's ViTPose branches on isinstance(str)
    run_preprocess(cfg)
    data = load_data_dict(cfg)
    model = hydra.utils.instantiate(cfg.model, _recursive_=False)
    model.load_pretrained_model(cfg.ckpt_path)
    model = model.eval().cuda()
    prediction = model.predict(data, static_cam=cfg.static_cam)
    parameters = {
        key: value.unsqueeze(0) if torch.is_tensor(value) and value.ndim > 0 else value
        for key, value in prediction["smpl_params_global"].items()
    }
    joints = model.pipeline.endecoder.fk_v2(**parameters)
    joints = joints.squeeze(0).detach().float().cpu().numpy()
    if joints.ndim != 3 or joints.shape[-1] != 3 or len(joints) < 2:
        raise RuntimeError(f"Unexpected GVHMR joint output shape: {joints.shape}")
    output_path.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(output_path, joints=joints)
if __name__ == "__main__":
    main()