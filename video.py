"""Bounded, local-only FFmpeg processing of privately uploaded MP4 files."""

import json
import math
import subprocess
import threading
from pathlib import Path
from tempfile import TemporaryDirectory

from fastapi import HTTPException

from db import check

MAX_VIDEO = 50 * 1024 * 1024
# Limit CPU/memory use per application process. Never run FFmpeg in the event loop.
_ENCODER = threading.BoundedSemaphore(1)
_INPUT_OPTIONS = [
    "-protocol_whitelist",
    "file",
    "-f",
    "mov",
    "-enable_drefs",
    "0",
    "-use_absolute_path",
    "0",
]


def _run(command, timeout):
    try:
        return subprocess.run(
            command,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            timeout=timeout,
            check=True,
        ).stdout
    except OSError as exc:
        raise HTTPException(
            503, "视频服务不可用，请检查 FFmpeg 与 ffprobe 安装"
        ) from exc
    except subprocess.TimeoutExpired as exc:
        raise HTTPException(422, "视频处理超时，请缩短或压缩视频") from exc
    except subprocess.CalledProcessError as exc:
        raise HTTPException(422, "无法解码或转码，请检查 MP4 视频") from exc


def _probe(path):
    result = _run(
        [
            "ffprobe",
            "-v",
            "error",
            *_INPUT_OPTIONS,
            "-select_streams",
            "V:0",
            "-show_entries",
            "stream=width,height:format=duration",
            "-of",
            "json",
            str(path),
        ],
        10,
    )
    try:
        details = json.loads(result)
        video = details["streams"][0]
        duration = float(details["format"]["duration"])
        width, height = video["width"], video["height"]
    except (KeyError, IndexError, TypeError, ValueError) as exc:
        raise HTTPException(422, "文件中没有有效的视频画面或时长") from exc
    check(math.isfinite(duration) and duration > 0, "视频时长无效", 422)
    check(
        1 < width <= 4096 and 1 < height <= 4096 and width * height <= 4096 * 2160,
        "请上传 4K 或更低分辨率的视频",
        422,
    )
    return duration


def prepare_video(data, root: Path):
    """Produce a seekable H.264/AAC MP4 and a JPEG poster without copying metadata."""
    check(_ENCODER.acquire(blocking=False), "正在处理其他视频，请稍后再试", 429)
    try:
        with TemporaryDirectory(dir=root) as directory:
            source = Path(directory) / "source.mp4"
            output = Path(directory) / "video.mp4"
            poster = Path(directory) / "poster.jpg"
            source.write_bytes(data)
            duration = _probe(source)
            base = [
                "ffmpeg",
                "-nostdin",
                "-v",
                "error",
                "-xerror",
                "-filter_threads",
                "1",
                "-threads",
                "2",
                *_INPUT_OPTIONS,
            ]
            # Bound both long edges to 1280px. Never upscale small inputs.
            _run(
                [
                    *base,
                    "-i",
                    str(source),
                    "-map",
                    "0:V:0",
                    "-map",
                    "0:a:0?",
                    "-map_metadata",
                    "-1",
                    "-map_chapters",
                    "-1",
                    "-vf",
                    "scale=w='min(1280,iw)':h='min(1280,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
                    "-c:v",
                    "libx264",
                    "-preset",
                    "veryfast",
                    "-threads",
                    "2",
                    "-crf",
                    "24",
                    "-pix_fmt",
                    "yuv420p",
                    "-fpsmax",
                    "30",
                    "-c:a",
                    "aac",
                    "-ac",
                    "2",
                    "-b:a",
                    "96k",
                    "-movflags",
                    "+faststart",
                    "-fs",
                    str(MAX_VIDEO + 1),
                    str(output),
                ],
                90,
            )
            check(
                output.stat().st_size <= MAX_VIDEO,
                "转码后超过 50 MiB，请先压缩视频",
                413,
            )
            check(_probe(output) >= duration - 0.5, "视频转码不完整，请重新上传", 422)
            _run(
                [
                    *base,
                    "-i",
                    str(output),
                    "-frames:v",
                    "1",
                    "-an",
                    "-vf",
                    "scale=w='min(640,iw)':h='min(640,ih)':force_original_aspect_ratio=decrease",
                    "-q:v",
                    "3",
                    "-threads",
                    "1",
                    str(poster),
                ],
                10,
            )
            check(poster.is_file(), "无法生成视频封面", 422)
            return output.read_bytes(), poster.read_bytes()
    finally:
        _ENCODER.release()
