"""生成带双分辨率拖拽指引的 Jot 安装映像。"""
from pathlib import Path
import sys

from dmgbuild import build_dmg
from ds_store import DSStore


def package(staging: Path, output: str):
    store = None

    def remember_volume(mount_point, _options):
        nonlocal store
        store = Path(mount_point) / ".DS_Store"

    def finalize_layout(event):
        if event.get("type") != "operation::finished" or event.get("operation") != "dsstore::create":
            return
        # macOS 26 的 Finder 解析 dmgbuild 的 pBBk 时会显示白底。
        # 仅保留随卷解析的背景别名，确保映像换一台机器挂载时也能定位。
        with DSStore.open(str(store), "r+") as layout:
            if not layout["."]["icvp"].get("backgroundImageAlias"):
                raise RuntimeError("缺少安装指引背景")
            del layout["."][b"pBBk"]

    build_dmg(output, "Jot", settings={
        "format": "UDZO",
        "files": [str(staging / "Jot.app")],
        "symlinks": {"Applications": "/Applications"},
        "background": str(staging / "background.png"),
        "window_rect": ((260, 240), (620, 390)),
        "icon_size": 128,
        "icon_locations": {"Jot.app": (145, 184), "Applications": (475, 184)},
        "create_hook": remember_volume,
    }, callback=finalize_layout)


if __name__ == "__main__":
    package(Path(sys.argv[1]), sys.argv[2])
