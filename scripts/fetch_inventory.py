"""從新系統（車場工作站 app.kaiqunmetal.com）抓場內零件車，寫成 data/inventory.json。

2026-12-09 起場內車源改接新系統（Notion 12/4 起不再維護）。工作站那邊的 /public/inventory 只回
車款、品牌、年份、進場月份、進場流水號，沒有車牌、金額、個資。車型（房車、休旅…）照車款圖鑑補。
抓不到（例如新系統那條路徑還沒上線）就不動原本的檔案，網站照舊顯示「盤點中」。
只用 Python 標準函式庫。
"""

import json
import os
import sys
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = os.environ.get("INVENTORY_URL", "https://app.kaiqunmetal.com/public/inventory")


def main():
    try:
        req = urllib.request.Request(URL, headers={"User-Agent": "kaiqun-site-build"})
        with urllib.request.urlopen(req, timeout=30) as r:
            data = json.load(r)
    except Exception as e:  # noqa: BLE001 - 抓不到就算了，網站照舊
        print(f"新系統車源抓不到，先不改：{e}")
        return 0
    parts = data.get("parts")
    if not isinstance(parts, list):
        print("新系統回的格式不對，先不改")
        return 0
    with open(os.path.join(ROOT, "data", "models.json"), encoding="utf-8") as f:
        models = json.load(f)["models"]
    by = {}
    for m in models:
        for k in (m.get("name"), m.get("alias")):
            if k:
                by[str(k).upper()] = m
    out = []
    for c in parts:
        model = str(c.get("model") or "").strip()
        # 工作站辨識不出的車款會寫「（認不出）」這種括號字，不列給客人看
        if not model or model.startswith(("（", "(")) or "認不出" in model:
            continue
        m = by.get(model.upper())
        out.append({
            "ref": str(c.get("ref") or ""),
            "model": m["name"] if m else model,
            "brand": (c.get("brand") if c.get("brand") and not str(c.get("brand")).startswith(("（", "(")) else None) or (m and m.get("brand")),
            "year": c.get("year") if isinstance(c.get("year"), int) else None,
            "type": m.get("type") if m else None,
            "color": None,
            "condition": None,
            "since": c.get("since"),
        })
    inv = {"updated": data.get("updated"), "source": "app", "parts": out, "export": []}
    with open(os.path.join(ROOT, "data", "inventory.json"), "w", encoding="utf-8") as f:
        json.dump(inv, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(f"新系統車源：零件車 {len(out)} 台")
    return 0


if __name__ == "__main__":
    sys.exit(main())
