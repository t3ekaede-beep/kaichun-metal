"""從新系統（開群帳務的車款圖鑑）抓車款資料，寫成 data/models.json。

2026-12-10 起車款改接新系統：Notion 車款圖鑑 12/4 起不再維護，帳務的車款圖鑑才是現在的版本
（例如 SURF 已改成國瑞的瑞獅 SURF 1.8／2.4）。「常收／偶爾收」也改照帳務那份 Ragic 帳：
最近一年整台外銷、引擎外銷賣了幾筆。工作站那邊的 /public/catalog 只回分級，不回筆數、金額。

抓不到就不動原本的檔案（網站照上一版產生）。新系統讀不到 Ragic 時分級是 null，沿用上一版的分級。
只用 Python 標準函式庫。
"""

import json
import os
import sys
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = os.environ.get("CATALOG_URL", "https://app.kaiqunmetal.com/public/catalog")
FIELDS = ("name", "brand", "brand_zh", "group", "type", "alias", "cc", "photo", "photo_page")
TIERS = ("tier", "export_whole", "export_engine")


def merge(new_models, old_models, tiers=True):
    """新系統的車款；分級是 null 的沿用上一版（上一版也沒有就當 0）。
    tiers=True：照新系統的順序（賣最多的在前）；沒有分級時照上一版的順序，新的排後面。"""
    old = {m.get("name"): m for m in old_models or []}
    rank = {m.get("name"): i for i, m in enumerate(old_models or [])}
    out = []
    for m in new_models:
        name = str(m.get("name") or "").strip()
        if not name:
            continue
        row = {k: (m.get(k) if m.get(k) not in ("", None) else None) for k in FIELDS}
        row["name"] = name
        for k in TIERS:
            v = m.get(k)
            row[k] = v if isinstance(v, int) else old.get(name, {}).get(k, 0) or 0
        out.append(row)
    if not tiers:
        out.sort(key=lambda x: (rank.get(x["name"], len(rank)), x["name"]))
    return out


def main():
    try:
        req = urllib.request.Request(URL, headers={"User-Agent": "kaiqun-site-build"})
        with urllib.request.urlopen(req, timeout=60) as r:
            data = json.load(r)
    except Exception as e:  # noqa: BLE001 - 抓不到就算了，網站照舊
        print(f"新系統車款抓不到，先不改：{e}")
        return 0
    models = data.get("models")
    if not isinstance(models, list) or len(models) < 50:
        print("新系統回的車款格式不對或太少，先不改")
        return 0
    path = os.path.join(ROOT, "data", "models.json")
    try:
        with open(path, encoding="utf-8") as f:
            old = json.load(f).get("models", [])
    except (OSError, ValueError):
        old = []
    out = merge(models, old, bool(data.get("tiers")))
    with open(path, "w", encoding="utf-8") as f:
        json.dump({"updated": data.get("updated"), "source": "books", "models": out}, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(f"新系統車款 {len(out)} 款（分級{'照新系統' if data.get('tiers') else '沿用上一版'}）")
    return 0


if __name__ == "__main__":
    sys.exit(main())
