"""用 data/*.json 和 src/*.html 產生整個網站（寫到儲存庫根目錄）。

只用 Python 標準函式庫。改網頁文字：改 src/ 底下的檔案，再跑 python scripts/build.py。
"""

import hashlib
import html
import json
import os
import re
import urllib.parse
from datetime import datetime, timedelta, timezone

import lang
from lang import both, plain, t

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# 網站正式網址（12/9 起 kaiqunmetal.com；也可用環境變數 SITE_BASE 蓋過）
BASE = os.environ.get("SITE_BASE", "https://kaiqunmetal.com/")
LINE_ID = "@375juggy"
LINE_ADD = "https://line.me/R/ti/p/" + LINE_ID
WHATSAPP = "https://wa.me/886978005079"   # 給外國客人（名片英文版同一支）
# 場內車源：Notion 2026-12-04 起不再維護，車源可能不準，改接新系統前先關著（顯示「盤點中」）
SHOW_INVENTORY = os.environ.get("SHOW_INVENTORY", "") == "1"   # 2026-12-09 起車源從新系統來（inventory.json source=app）就自動顯示
# 新系統（車場工作站）的公開路徑：報廢進度查詢、按鈕計數（cloudflare/src/public.js）
API = os.environ.get("SITE_API", "https://app.kaiqunmetal.com")
# 線上詢價的零件：代號、名稱、白話說明、選項、組成訊息的寫法（{o} 選項、{n} 名稱）、圖示（48x48 線條）
PARTS = [
    ("headlight", "大燈", "車頭兩邊的燈", ["左", "右", "一對"], "{o}{n}", '<path d="M8 18q0-6 8-6h10q8 0 8 12t-8 12H16q-8 0-8-6z"/><path d="M38 16l6-2M38 24h7M38 32l6 2"/>'),
    ("taillight", "尾燈", "車尾兩邊的燈", ["左", "右", "一對"], "{o}{n}", '<rect x="8" y="14" width="32" height="20" rx="5"/><path d="M8 24h32M20 14v20"/>'),
    ("mirror", "後照鏡", "車門外面看後面的鏡子", ["左", "右"], "{o}{n}", '<path d="M10 14h22q6 0 6 6v4q0 6-6 6H16q-6 0-6-6z"/><path d="M30 30l6 10"/>'),
    ("door", "車門", "要講哪一扇", ["左前", "右前", "左後", "右後"], "{o}{n}", '<path d="M10 40V20L20 8h18v32z"/><path d="M12 20h26M30 26h5"/>'),
    ("hood", "引擎蓋", "車頭前面那片蓋子", [], "{n}", '<path d="M6 30q18-16 36 0"/><path d="M6 30h36l-4 6H10z"/>'),
    ("bumper", "保險桿", "車頭或車尾最外面那條", ["前", "後"], "{o}{n}", '<path d="M4 22h40v6q0 6-6 6H10q-6 0-6-6z"/><path d="M12 28h24"/>'),
    ("radiator", "水箱", "引擎前面散熱的那一片", [], "{n}", '<rect x="8" y="10" width="32" height="28" rx="3"/><path d="M14 10v28M20 10v28M26 10v28M32 10v28"/>'),
    ("ac", "冷氣壓縮機", "冷氣不冷常換的，在引擎旁邊", [], "{n}", '<rect x="6" y="16" width="24" height="18" rx="4"/><circle cx="36" cy="25" r="8"/><circle cx="36" cy="25" r="2.5"/>'),
    ("alternator", "發電機", "幫電瓶充電的", [], "{n}", '<circle cx="24" cy="24" r="14"/><circle cx="24" cy="24" r="4"/><path d="M24 10v6M24 32v6M10 24h6M32 24h6"/>'),
    ("starter", "啟動馬達", "發動車子用的", [], "{n}", '<rect x="6" y="16" width="26" height="16" rx="8"/><path d="M32 20h8v8h-8M40 24h4"/>'),
    ("ecu", "引擎電腦", "控制引擎的電腦盒", [], "{n}", '<rect x="10" y="12" width="28" height="24" rx="3"/><path d="M16 12V7M24 12V7M32 12V7M16 41v-5M24 41v-5M32 41v-5"/><rect x="18" y="20" width="12" height="8" rx="1"/>'),
    ("engine", "引擎", "整顆引擎", [], "{n}", '<path d="M8 20h6v-6h16l4 6h6v16H14l-6-6z"/><path d="M4 22v10M18 14v-4h10v4"/>'),
    ("gearbox", "變速箱", "排檔那一整顆", ["自排", "手排"], "{o}{n}", '<path d="M8 16l10-6h12l10 10v14l-8 6H16l-8-8z"/><circle cx="24" cy="26" r="5"/>'),
    ("rim", "鋁圈", "輪胎裡面的鋁輪框", ["1 顆", "4 顆一組"], "{n} {o}", '<circle cx="24" cy="24" r="16"/><circle cx="24" cy="24" r="4"/><path d="M24 8v12M24 28v12M8 24h12M28 24h12M13 13l8 8M27 27l8 8M35 13l-8 8M21 27l-8 8"/>'),
    ("seat", "座椅", "要講哪一個位子", ["駕駛座", "副駕駛座", "後座"], "{o}{n}", '<path d="M16 6h10q3 0 3 3l-2 21H14z"/><path d="M12 30h22q4 0 4 4v4H10v-4q0-4 2-4zM16 38v4M32 38v4"/>'),
    ("cluster", "儀表板", "方向盤後面看速度的那塊", [], "{n}", '<rect x="4" y="12" width="40" height="24" rx="8"/><circle cx="16" cy="24" r="6"/><circle cx="32" cy="24" r="6"/><path d="M16 24l3-3M32 24l-2-4"/>'),
]
# 英文版的零件：代號 → 名稱、簡單說明、每個選項整句怎麼講（順序跟 PARTS 的選項一樣）、按鈕上的短字。
# 用字挑簡單的，很多客人英文也不是母語。PARTS 加了新零件或選項，這裡沒跟著加，產生網頁時會停下來
PARTS_EN = {
    "headlight": ("Headlight", "Front light", ["Left headlight", "Right headlight", "Pair of headlights"], ["Left", "Right", "Pair"]),
    "taillight": ("Tail light", "Rear light", ["Left tail light", "Right tail light", "Pair of tail lights"], ["Left", "Right", "Pair"]),
    "mirror": ("Side mirror", "Outside, on the door", ["Left side mirror", "Right side mirror"], ["Left", "Right"]),
    "door": ("Door", "Which one?", ["Front left door", "Front right door", "Rear left door", "Rear right door"], ["Front left", "Front right", "Rear left", "Rear right"]),
    "hood": ("Hood", "Also called bonnet", [], []),
    "bumper": ("Bumper", "Front or rear", ["Front bumper", "Rear bumper"], ["Front", "Rear"]),
    "radiator": ("Radiator", "Cools the engine", [], []),
    "ac": ("AC compressor", "For air conditioning", [], []),
    "alternator": ("Alternator", "Charges the battery", [], []),
    "starter": ("Starter motor", "Starts the engine", [], []),
    "ecu": ("ECU", "Engine computer", [], []),
    "engine": ("Engine", "Complete engine", [], []),
    "gearbox": ("Gearbox", "Transmission", ["Automatic gearbox", "Manual gearbox"], ["Automatic", "Manual"]),
    "rim": ("Alloy wheel", "The metal rim", ["1 alloy wheel", "Set of 4 alloy wheels"], ["1 piece", "Set of 4"]),
    "seat": ("Seat", "Which one?", ["Driver seat", "Front passenger seat", "Rear seat"], ["Driver", "Front passenger", "Rear"]),
    "cluster": ("Instrument cluster", "Speed meter panel", [], []),
}
WA_TEXT = "Hello, I have a question. 你好，我想詢問。"
# 名片 Logo（深藍圓角底、金圓、電塔、小貓），頁首和主視覺共用
LOGO = ('<svg viewBox="0 0 512 512" aria-hidden="true"><rect width="512" height="512" rx="112" fill="#1f2e45"/>'
        '<circle cx="256" cy="297" r="162" fill="#b8975a"/>'
        '<path transform="translate(176 193) scale(8)" fill="#fafaf7" d="M10 0 L12.2 4 H7.8 Z M8.4 3.6 H11.6 L6.6 24 H3.4 Z M8.4 3.6 H11.6 L16.6 24 H13.4 Z M2.5 7 H17.5 V9.6 H2.5 Z M4.2 13.2 H15.8 V15.8 H4.2 Z M1.5 23.2 H18.5 V26 H1.5 Z"/>'
        '<path transform="translate(129 53) scale(3.570)" fill="#b8975a" d="M10.40 5.61 L3.50 0.00 L2.74 1.75 L2.30 3.87 L2.00 10.91 L0.91 12.91 L0.41 14.39 L0.00 17.50 L0.41 20.61 L0.91 22.09 L2.48 24.81 L4.41 26.77 L3.47 27.33 L3.09 28.12 L3.01 30.74 L3.20 31.81 L4.04 32.87 L5.38 33.37 L7.00 33.50 L63.00 33.50 L64.83 33.28 L66.66 32.40 L67.74 31.21 L68.62 29.11 L69.00 25.87 L71.62 23.97 L73.33 21.88 L74.59 19.39 L75.37 16.52 L75.63 13.31 L75.48 10.64 L75.00 9.57 L73.84 8.96 L72.55 9.11 L71.62 9.92 L71.46 10.70 L71.76 14.53 L71.36 16.96 L70.62 18.50 L69.90 19.37 L67.99 20.64 L66.88 18.47 L65.30 16.36 L63.33 14.43 L61.00 12.70 L58.34 11.19 L55.37 9.91 L52.12 8.88 L48.63 8.13 L44.91 7.66 L41.00 7.50 L37.13 7.69 L33.52 8.25 L30.19 9.19 L27.15 10.49 L23.16 13.12 L22.00 10.91 L21.70 3.87 L21.26 1.75 L20.50 0.00 L13.99 5.69 L12.00 5.50 Z"/></svg>')
MAP = ("https://www.google.com/maps/search/?api=1&query=%E9%96%8B%E7%BE%A4%E9%87%91%E5%B1%AC%E8%A1%8C"
       "&query_place_id=ChIJ3XGffF9tbjQRUe3NIeFh1gE")
# 訪客統計（GoatCounter，不用 cookie、不記個資）。到 goatcounter.com 註冊後，把網站代碼填在這裡；
# 空字串＝完全不載入統計，LINE 按鈕的計數標記也不會有作用。
GOATCOUNTER = os.environ.get("GOATCOUNTER_CODE", "")
# Cloudflare Web Analytics（2026-12-09 開，不用 cookie、不記個資）：看每頁幾個人看。token 是公開的，放網頁裡沒關係
CF_BEACON = os.environ.get("CF_BEACON", "a3192195524f4c8ebf54f2eaffcf8e47")
# 詢價格式：客戶須知頁顯示的內容、一鍵 LINE 帶入的內容，都用這一份，改一處就好
PARTS_FMT = ["【詢價】", "車款＋排氣量＋年份：{car}", "要什麼零件：", "數量：",
             "零件編號或照片：有的話一起傳", "自取或寄送：", "怎麼稱呼："]
MIN_SHOW = 5          # 一類車少於這個數字，就不列清單，改顯示「整理中」（新系統的車源一台就列）
SOURCE_APP = False
HOME_INV = 4          # 首頁顯示幾台
HOME_MODELS = 14      # 首頁顯示幾款（電腦版剛好兩排）
TYPES = ["房車", "掀背", "休旅", "多人座", "廂型車", "貨車"]
NO_TYPE = "其他"      # 圖鑑沒填車型的（得利卡這種箱型車、貨車都有的），篩選時放這一格，不然怎麼篩都找不到
TIER = {2: "常有", 1: "偶爾有"}

e = lambda s: html.escape(str(s), quote=True) if s is not None else ""


def read(path):
    with open(os.path.join(ROOT, path), encoding="utf-8") as f:
        return f.read()


def write(path, text):
    full = os.path.join(ROOT, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, "w", encoding="utf-8") as f:
        f.write(text)


def ver(path):
    """檔案網址後面加內容代碼：檔案有換，客人的瀏覽器才會抓新的。"""
    with open(os.path.join(ROOT, path), "rb") as f:
        return f"{path}?v={hashlib.sha1(f.read()).hexdigest()[:8]}"


def line_msg(text):
    return f"https://line.me/R/oaMessage/{urllib.parse.quote(LINE_ID)}/?{urllib.parse.quote(text)}"


def parts_fmt(car="", want=""):
    """詢價格式。英文版每一格中英並排：客人看得懂，同事也看得懂。"""
    lines = [x.replace("{car}", car) + (want if x == "要什麼零件：" else "") for x in PARTS_FMT]
    return "\n".join(both(x) for x in lines)


def car_part(name):
    return f"{name}　年份：" if lang.LANG == "zh" else f"{name}　年份 Year: "


def photo_url(file, width=500):   # 500 是維基的標準縮圖尺寸，快取命中比較快
    return f"https://commons.wikimedia.org/wiki/Special:FilePath/{urllib.parse.quote(file)}?width={width}"


SIL = '<svg class="sil" viewBox="0 0 300 110" aria-hidden="true"><use href="#sil"/></svg>'


def photo(m, alt, root=""):
    if m and m.get("photo"):
        return (f'<img src="{e(photo_url(m["photo"]))}" alt="{e(alt)}" loading="lazy" decoding="async" '
                f'width="500" height="375" referrerpolicy="no-referrer">')
    return SIL


def nice_time(iso, en=False):
    try:
        d = datetime.fromisoformat(iso)
    except (TypeError, ValueError):
        return iso or ""
    if d.tzinfo:   # 新系統給的是 UTC，換成台灣時間
        d = d.astimezone(timezone(timedelta(hours=8)))
    if en:
        return f"{d.day} {d.strftime('%b %Y, %H:%M')}"
    return f"{d.year} 年 {d.month} 月 {d.day} 日 {d.hour:02d}:{d.minute:02d}"


def brand_en(brand):
    return brand if len(brand) <= 3 else brand.title()


def en_name(m):
    """英文版用的車款名：中文名換成英文別名（普羅密歐 → PREMIO）；別名裡的英文是大家認得的車名就放前面（K12 → CIVIC K12）。
    圖鑑還沒有英文名的（好幫手、吉星…）回 None，畫面上寫廠牌＋中文名。"""
    name, alias = m["name"], m.get("alias") or ""
    inside = re.search(r"（([A-Z0-9 -]+)）", alias)
    if name.isascii():
        name = f"{inside.group(1)} {name}" if inside else name
    elif alias.isascii() and alias:
        name = alias
    else:
        return None
    brand = m.get("brand") or ""
    if name.startswith(brand):   # MAZDA3 本來就有廠牌
        return name
    return f"{brand_en(brand)} {name}".strip()


def show(m):
    """畫面上的車款名（純文字）。"""
    if lang.LANG == "zh":
        return m["name"]
    return en_name(m) or f"{brand_en(m.get('brand') or '')} {m['name']}".strip()


def say_car(m):
    """放進訊息的車款名：英文名後面補上店裡叫的中文名，同事才對得到（DELICA → 得利卡）。"""
    n = show(m)
    return n if lang.LANG == "zh" or m["name"].isascii() or m["name"] in n else f"{n}（{m['name']}）"


def h(text):
    """放進網頁的字：英文版裡的中文（車名這種）標成中文，字型和朗讀才對。"""
    return e(text) if lang.LANG == "zh" else lang.mark(e(text))


def data_word(v):
    """圖鑑、車源帶來的中文（車型、排氣量、顏色）：有英文就換，沒有就先不寫，不要中英混在一起。"""
    if not v or lang.LANG == "zh":
        return v
    v = lang.EN.get(v) or v.replace("柴油", "diesel").replace("渦輪", "turbo").replace("／", " / ").replace("～", " to ")
    if lang.CJK.search(v):
        lang.NOTE.add(v)
        return ""
    return v


def wa_msg(text):
    return f"{WHATSAPP}?text={urllib.parse.quote(text)}"


def ask_btns(msg, label, cls="btn sm"):
    """問我們的按鈕：中文版一顆 LINE；英文版 LINE、WhatsApp 兩顆，訊息一樣。"""
    if lang.LANG == "zh":
        return f'<a class="{cls}" href="{e(line_msg(msg))}">{label}</a>'
    return (f'<a class="{cls}" href="{e(line_msg(msg))}" aria-label="Ask on LINE">LINE</a>'
            f'<a class="{cls.replace(" dark", "")} wa" href="{e(wa_msg(msg))}" aria-label="Ask on WhatsApp">WhatsApp</a>')


# ---------- 卡片 ----------

def model_card(m, href=None):
    zh = lang.LANG == "zh"
    alias = m.get("alias") if zh else (None if m["name"].isascii() or not en_name(m) else m["name"])
    alias = f'<small>{h(alias)}</small>' if alias else ""
    meta = " ・ ".join(x for x in [(m.get("brand_zh") or m.get("brand")) if zh else brand_en(m.get("brand") or ""), data_word(m.get("type")), data_word(m.get("cc"))] if x)
    tier = f'<span class="tier">{t(TIER[m["tier"]])}</span>' if m.get("tier") in TIER else ""
    credit = f'<a class="credit-link" href="{e(m["photo_page"])}" rel="nofollow">{t("出處")}</a>' if m.get("photo") else ""
    search = " ".join(x for x in [m["name"], m.get("alias"), m.get("brand"), m.get("brand_zh")] if x).lower()
    return (f'<article class="card" data-search="{e(search)}" data-brand="{e(m.get("brand"))}" data-type="{e(m.get("type") or NO_TYPE)}">'
            f'<div class="ph">{photo(m, show(m))}{tier}</div>'
            f'<div class="cb"><h3>{f"<a href=\"{e(href)}\">" if href else ""}{h(show(m))}{alias}{"</a>" if href else ""}</h3><div class="meta">{e(meta)}</div>'
            f'<div class="acts">{ask_btns(parts_fmt(car_part(say_car(m))), "LINE 問零件")}{f"<a class=\"more\" href=\"{e(href)}\">{t('看這款 ›')}</a>" if href else ""}{credit}</div></div></article>')


def car_card(c, models, kind):
    zh = lang.LANG == "zh"
    brand_zh = next((x.get("brand_zh") for x in models.values() if x.get("brand") == c.get("brand") and x.get("brand_zh")), None)
    m = models.get(c.get("model") or "")
    named = m or ({"name": c["model"], "brand": c.get("brand")} if c.get("model") else None)   # 圖鑑沒有的車款也照樣列
    title = " ".join(str(x) for x in [show(named) if named else plain(t("車款確認中")), c.get("year")] if x)
    meta = " ・ ".join(x for x in [c.get("brand") if zh else None, data_word(c.get("type")), data_word(c.get("color")), data_word(c.get("condition"))] if x)
    month = int(c["since"][5:7]) if c.get("since") else 0
    since = t("{m} 月進場", m=month if zh else datetime(2000, month, 1).strftime("%B")) if month else ""
    said = " ".join(str(x) for x in [say_car(named) if named else title, c.get("year")] if x)
    msg = both(("我想問場內車源 {ref}：{car}的零件，需要：" if kind == "parts" else "我想問場內車源 {ref}：{car}，想整台買"), ref=c.get("ref"), car=said)
    search = " ".join(str(x) for x in [c.get("model"), c.get("year"), c.get("brand"), brand_zh, m and m.get("alias"), c.get("ref")] if x).lower()
    pick = "ask.html?" + urllib.parse.urlencode({k: v for k, v in (("car", c.get("model")),   # 網址裡一律帶店裡的叫法，換語言才對得到
                                                             ("year", c.get("year")), ("ref", c.get("ref"))) if v}) + "#parts"
    return (f'<article class="card" data-search="{e(search)}" data-brand="{e(c.get("brand"))}" data-type="{e(c.get("type") or NO_TYPE)}">'
            f'<div class="ph">{photo(m, title)}<span class="tag">{e(c.get("ref"))}</span></div>'
            f'<div class="cb"><h3>{h(title)}</h3><div class="meta">{e(meta)}</div><div class="meta">{e(since)}</div>'
            f'<div class="acts">{ask_btns(msg, "LINE 問這台")}<a class="more" href="{e(pick)}">{t("挑零件 ›")}</a></div></div></article>')


def empty_state(n, kind):
    what = "零件車" if kind == "parts" else "外銷整車"
    ask = both("我想問有沒有這台車：車款＋年份：" if kind == "parts" else "我想問外銷整車：車款＋年份＋數量：")
    return (f'<div class="empty"><div class="big">{t("盤點中")}</div><div><b>{t(what + "清單整理中")}</b>'
            f'<p>{t("場內的車正在盤點、建檔，整理好就會自動出現在這裡。現在想找車，直接用 LINE 問最快。")}</p>'
            f'<div class="btns">{ask_btns(ask, "LINE 問有沒有這台", "btn sm dark")}'
            f'<a class="btn sm" href="models.html">{t("看常收車款")}</a></div></div></div>')


def chips(values, label_all="全部"):
    out = [f'<button type="button" class="chip" data-v="{e(v)}" aria-pressed="false">{e(t)}</button>' for v, t in values]
    return "".join(out)


def types_of(items):
    return [t for t in TYPES if any(x.get("type") == t for x in items)] + ([NO_TYPE] if any(not x.get("type") for x in items) else [])


def filters(cars, target):
    brands = sorted({c.get("brand") for c in cars if c.get("brand")})
    types = types_of(cars)
    ask = both("我想問有沒有這台車：車款＋年份：")
    return (f'<div class="filters" data-target="{target}">'
            f'<input type="search" placeholder="{t("搜尋車款、年份，例 CR-V 2006")}" aria-label="{t("搜尋場內的車")}" autocomplete="off">'
            f'<div class="chips" data-key="brand" role="group" aria-label="{t("品牌")}">{chips([(b, b) for b in brands])}</div>'
            f'<div class="chips" data-key="type" role="group" aria-label="{t("車型")}">{chips([(x, t(x)) for x in types])}</div></div>'
            f'<p class="count" aria-live="polite"></p>'
            f'<div class="empty-filter" hidden><p class="note">{t("清單上沒有這款。有些車還在建檔，直接用 LINE 問最快。")}</p>{ask_btns(ask, "LINE 問有沒有這台")}</div>')


def inv_block(cars, models, kind):
    if not SHOW_INVENTORY or len(cars) < (1 if SOURCE_APP else MIN_SHOW):
        return empty_state(len(cars), kind)
    gid = f"grid-{kind}"
    return filters(cars, "#" + gid) + f'<div class="cards" id="{gid}">' + "".join(car_card(c, models, kind) for c in cars) + "</div>"


def mini(m, href, label=None):
    return (f'<a class="mini" href="{e(href)}"><div class="ph">{photo(m, show(m))}</div>'
            f'<b>{h(label or show(m))}</b></a>')


def slugs(models):
    """每款車一個網址：英文車名轉小寫（得利卡這種中文名用別名 DELICA），重複的加數字。"""
    # 網址不能跟著排名變（排名每天會動）：沒有英文名的用車名算出來的固定代碼，撞名也加固定代碼
    out, used = {}, set()
    tag = lambda name: hashlib.sha1(name.encode("utf-8")).hexdigest()[:6]
    for m in sorted(models, key=lambda m: m["name"]):
        base = m["name"] if m["name"].isascii() else (m.get("alias") or "")
        slug = re.sub(r"[^a-z0-9]+", "-", base.lower()).strip("-") or f"m-{tag(m['name'])}"
        if slug in used:
            slug = f"{slug}-{tag(m['name'])}"
        used.add(slug)
        out[m["name"]] = slug
    return out


COMMON_PARTS = ["大燈", "尾燈", "後照鏡", "車門", "引擎蓋", "保險桿", "水箱", "冷氣壓縮機", "發電機", "啟動馬達", "引擎電腦", "變速箱", "鋁圈"]


def model_page(m, slug_of, models, in_yard):
    zh = lang.LANG == "zh"
    name, brand = show(m), (m.get("brand_zh") or m.get("brand") or "") if zh else brand_en(m.get("brand") or "")
    brand_short = brand.split("（")[0]
    n = h(name)
    alias = (f'（{e(m["alias"])}）' if m.get("alias") else "") if zh else ("" if m["name"].isascii() or not en_name(m) else f' ({h(m["name"])})')
    full = f"{e(brand_short)} {n}" if zh else n   # 英文名已經有廠牌
    tier = t({2: "我們常收這款車，零件比較有機會有。", 1: "這款車我們偶爾會收到。"}.get(m.get("tier"), "這款車我們收過。"))
    facts = "".join(f"<div><small>{t(k)}</small><span>{e(v)}</span></div>" for k, v in
                    [("品牌", brand), ("車型", data_word(m.get("type"))), ("排氣量", data_word(m.get("cc")))] if v)
    yard = f'<p class="yard-now">{t("場內現在有 <b>{k}</b> 台 {car} 零件車，", k=in_yard, car=n)}<a href="../inventory.html">{t("看場內車源 ›")}</a></p>' if in_yard else ""
    said = say_car(m)
    ask_car = "\n".join(both(x) for x in ["【報廢車估價】", f"車款：{said}", "年份：", "能不能發動：", "照片：車頭、車尾、側面、儀表板各一張（接著傳）"])
    q = urllib.parse.quote(m["name"])
    # 中文版點零件直接開 LINE；英文版有 LINE、WhatsApp 兩種，所以帶到線上詢價，零件先選好
    chips_html = "".join(f'<a class="chip" href="{e(line_msg(parts_fmt(car_part(said), p)))}">{p}</a>' if zh else
                         f'<a class="chip" href="../ask.html?car={q}&amp;part={next(x[0] for x in PARTS if x[1] == p)}#parts">{PARTS_EN[next(x[0] for x in PARTS if x[1] == p)][0]}</a>' for p in COMMON_PARTS)
    same = [x for x in models if x is not m and x.get("brand") == m.get("brand")][:12]
    related = "".join(mini(x, slug_of[x["name"]] + ".html") for x in same)
    credit = f'<p class="credit">{t("照片：")}<a href="{e(m["photo_page"])}" rel="nofollow">{t("維基共享資源")}</a>{t("，是同車款的參考照片。")}</p>' if m.get("photo") else ""
    return f'''<section class="page-head model-head"><div class="wrap">
  <p class="crumb"><a href="../models.html">{t("常收車款")}</a> › {e(brand_short)}</p>
  <h1>{t("{car} 中古零件", car=n)}</h1>
  <p>{t("{car}的中古零件、報廢車收購。", car=full + alias)}{"" if zh else " "}{tier}</p>
</div></section>
<section class="band"><div class="wrap model-main">
  <div class="model-ph">{photo(m, name)}</div>
  <div>
    <div class="cgrid facts-grid">{facts}</div>
    {yard}
    <div class="btns" style="margin-top:22px">{ask_btns(parts_fmt(car_part(said)), f"LINE 問 {e(name)} 零件", "btn dark")}<a class="tlink" href="../ask.html?car={q}#parts">{t("用詢價小幫手 ›")}</a></div>
    {credit}
  </div>
</div></section>
<section class="band alt"><div class="wrap">
  <div class="sec-head"><h2>{t("常有人問的零件")}</h2><p class="lead">{t("點一下會打開 LINE，零件名稱已經幫你填好，補上年份就能問。零件接單才拆，以 LINE 回覆為準。")}</p></div>
  <div class="chips part-chips">{chips_html}</div>
</div></section>
<section class="band"><div class="wrap sec">
  <div><h2>{t("{car} 要報廢？", car=n)}</h2><p class="lead">{t("傳車頭、車尾、側面、儀表板 4 張照片就能估價，可以到府拖車。")}</p></div>
  <div class="btns" style="align-self:center">{ask_btns(ask_car, "LINE 估價", "btn dark")}<a class="tlink" href="../ask.html?car={q}#car">{t("用估價小幫手 ›")}</a><a class="tlink" href="../ask.html#docs">{t("要帶什麼文件 ›")}</a></div>
</div></section>
{f'<section class="band alt"><div class="wrap"><div class="sec-head"><h2>{t("{brand}其他常收車款", brand=e(brand_short))}</h2></div><div class="model-strip">{related}</div></div></section>' if related else ""}'''


def car_options(models):
    seen, out = set(), []
    for m in models:
        for v in ((m["name"], m.get("alias")) if lang.LANG == "zh" else (en_name(m),)):
            if v and v not in seen:
                seen.add(v)
                out.append(f'<option value="{e(v)}">')
    return "".join(out)


def ask_data(models):
    zh = lang.LANG == "zh"
    data = {
        "line": LINE_ID, "api": API,
        "models": [{"n": m["name"], "a": m.get("alias") or "", "cc": [c.strip() for c in re.split("[／/]", m.get("cc") or "") if c.strip()]} for m in models],
        "parts": [{"id": i, "n": n, "d": d, "o": o, "f": f, "svg": svg} for i, n, d, o, f, svg in PARTS],
        "fmt": PARTS_FMT,
    }
    if not zh:   # 英文版：中文照樣留著（訊息中英並排、3D 車照中文代號對零件），英文另外放在 e
        data["wa"] = WHATSAPP
        for x, m in zip(data["models"], models):
            x["e"], x["ce"] = en_name(m), [data_word(c) for c in x["cc"]]
        for x in data["parts"]:
            en = PARTS_EN[x["id"]]
            x["e"] = {"n": en[0], "d": en[1], "full": dict(zip(x["o"], en[2])), "o": dict(zip(x["o"], en[3]))}
    return json.dumps(data, ensure_ascii=False).replace("</", "<\\/")


# ---------- 版型 ----------

# 淺色、深色：沒按過就跟著手機或電腦的設定；按過頁首的切換鈕就記在那台裝置（kq-look）。放在 head 裡先跑，換頁才不會閃一下白的
LOOK = ("(function(){var l=document.getElementById('kqDark'),m=matchMedia('(prefers-color-scheme:dark)'),t=document.querySelector('meta[name=theme-color]');"
        "var o;function get(){try{return localStorage.getItem('kq-look')}catch(e){return o}}"
        "function dark(){var v=get();return v?v==='dark':m.matches}"
        "function apply(){var d=dark();l.media=d?'screen':'not all';t.content=d?'#010612':'#eef3fa';document.documentElement.dataset.look=d?'dark':'light';"
        "var b=document.getElementById('kqLook');if(b)b.setAttribute('aria-label',document.documentElement.lang==='en'?(d?'Light mode':'Dark mode'):d?'換成淺色':'換成深色')}"
        "window.kqLook={apply:apply,flip:function(){var n=dark()?'light':'dark';o=n;try{(n==='dark')===m.matches?localStorage.removeItem('kq-look'):localStorage.setItem('kq-look',n)}catch(e){}apply()}};"
        "apply();if(m.addEventListener)m.addEventListener('change',apply);addEventListener('storage',apply)})()")
# 語言：中文在根目錄、英文在 en/，同一份版型。按過 EN 就記在那台裝置（kq-lang），之後打開中文網址會自動換到同一頁的英文；
# 按「中文」就改回來。kqT 是給 assets/*.js 用的：英文版從 assets/en.js 查，查不到就照原文
LANG_JS = ("(function(){var w='%TWIN%',s;try{s=localStorage.getItem('kq-lang')}catch(e){}"
           "if(w&&(s==='en'||location.pathname.indexOf('/en/')===0))location.replace(w+location.search+location.hash);"
           "window.kqLang=function(a){try{localStorage.setItem('kq-lang',a.lang==='en'?'en':'zh')}catch(e){}"
           "a.href=a.href.split(/[?#]/)[0]+location.search+location.hash;if(window.kqKeep)kqKeep()};"
           "window.kqT=function(s,v){var x=(window.KQ_EN||{})[s]||s;for(var k in v||{})x=x.split('{'+k+'}').join(v[k]);return x.replace(/\\[\\[|\\]\\]/g,'')}})()")
LOOK_ICON = ('<svg viewBox="0 0 24 24" aria-hidden="true"><path class="moon" d="M20 14.4A8.2 8.2 0 0 1 9.6 4a8.2 8.2 0 1 0 10.4 10.4z"/>'
             '<g class="sun"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/></g></svg>')
SPRITE = ('<svg width="0" height="0" style="position:absolute" aria-hidden="true"><symbol id="sil" viewBox="0 0 300 110">'
          '<path fill="currentColor" d="M8 84V62q2-11 22-13l52-4 30-29q6-6 15-6h76q10 0 17 8l28 27 30 5q14 3 14 16v18z"/>'
          '<circle cx="76" cy="84" r="22" fill="currentColor"/><circle cx="234" cy="84" r="22" fill="currentColor"/></symbol></svg>')

NAV = [("index.html", "首頁"), ("ask.html", "線上詢價"), ("inventory.html", "場內車源"), ("models.html", "常收車款"),
          ("guide.html", "客戶須知"), ("about.html", "車場介紹")]


def mark_clicks(text):
    """給 LINE 連結加上點擊計數標記（有填 GoatCounter 代碼才會真的計數，沒填就是無害的屬性）。"""
    def tag(m):
        cls, href = m.group(1), m.group(2)
        if "oaMessage" in href:
            name = "line-ask-parts" if "%E3%80%90%E8%A9%A2%E5%83%B9" in href else "line-ask"
        else:
            name = "line-add"
        return f'<a {cls}data-hit="{name}" data-goatcounter-click="{name}" data-goatcounter-no-session="1" href="{href}"'
    text = re.sub(r'<a ((?:class="[^"]*" )?)href="(https://line\.me/[^"]*)"', tag, text)
    text = re.sub(r'<a ((?:class="[^"]*" )?)href="(https://wa\.me/[^"]*)"', r'<a \1data-hit="whatsapp" href="\2"', text)
    return re.sub(r'<a ((?:class="[^"]*" )?)href="(https://www\.google\.com/maps/[^"]*)"', r'<a \1data-hit="map" href="\2"', text)


def layout(page, body, title, desc, root, noindex=False, stats_on=True, twin=True):
    """root：回到這個語言的首頁要怎麼走；英文版在 en/ 底下，圖和樣式要再往上一層（files）。"""
    zh = lang.LANG == "zh"
    files = root if zh else "../" + root
    title, desc = plain(t(title)), plain(t(desc))
    path = "" if page == "index.html" else page
    urls = {"zh": BASE + path, "en": BASE + "en/" + path}
    url = urls[lang.LANG]
    links = "".join(f'<a href="{root}{x}"' + (' aria-current="page"' if x == page else "") + f'>{t(n)}</a>' for x, n in NAV)
    line_btn = mark_clicks(f'<a class="cta" href="{LINE_ADD}">LINE<span>&nbsp;詢價</span></a>') if zh else '<a class="cta" href="#contact">Contact</a>'
    # 同一頁換語言：帶著網址後面的東西（分頁、車款）、捲到哪裡、填到一半的內容
    other = ("/" if root == "/" else root) + "en/" + page if zh else files + page
    swap = "" if not twin else (
        f'<a class="lang" href="{other}" hreflang="{"en" if zh else "zh-Hant-TW"}" lang="{"en" if zh else "zh-Hant-TW"}" onpointerdown="kqLang(this)" onclick="kqLang(this)"'
        + (' aria-label="English">EN</a>' if zh else '>中文</a>'))
    alt = "".join(f'\n<link rel="alternate" hreflang="{k}" href="{v}">' for k, v in (("zh-Hant-TW", urls["zh"]), ("en", urls["en"]), ("x-default", urls["zh"])))
    contact = lang.page(CONTACT, "CONTACT").replace("{{MAP}}", e(MAP)).replace("{{LINE_ADD}}", LINE_ADD).replace("{{WA_HELLO}}", e(wa_msg(WA_TEXT)))
    foot = (f'<footer class="ft"><div class="wrap"><span>{t("開群金屬行 Kaiqun Metal｜高雄市阿蓮區中正路 16 巷 3-90 號")}</span>'
            f'<nav aria-label="{t("頁尾")}">' + "".join(f'<a href="{root}{x}">{t(n)}</a>' for x, n in NAV) + '</nav>'
            f'<span>{t("價錢以 LINE 報價為準")}{t("｜本站用不使用 cookie 的訪客統計") if GOATCOUNTER or CF_BEACON else ""}</span></div></footer>')
    stats = (f'<script data-goatcounter="https://{GOATCOUNTER}.goatcounter.com/count" async src="//gc.zgo.at/count.js"></script>'
             if GOATCOUNTER else "")
    if not stats_on:
        stats = ""
    elif CF_BEACON:
        stats += f"<script defer src=\"https://static.cloudflareinsights.com/beacon.min.js\" data-cf-beacon='{{\"token\": \"{CF_BEACON}\"}}'></script>"
    body = mark_clicks(body + contact)
    contact = ""
    return f'''<!DOCTYPE html>
<html lang="{"zh-Hant-TW" if zh else "en"}">
<head>
<meta charset="utf-8">
<script>{LANG_JS.replace("%TWIN%", other if zh and twin else "")}</script>
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<meta name="theme-color" content="#eef3fa">
{'<meta name="robots" content="noindex">' if noindex else f'<link rel="canonical" href="{url}">{alt}'}
<link rel="icon" href="{files}favicon.svg" type="image/svg+xml">
<link rel="icon" href="{files}favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="{files}apple-touch-icon.png">
<meta property="og:type" content="website">
<meta property="og:locale" content="{"zh_TW" if zh else "en_US"}">
<meta property="og:site_name" content="{"開群金屬行" if zh else "Kaiqun Metal"}">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{BASE}{"og.png" if zh else "assets/og-en.png"}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="{files}{ver('assets/site.css')}">
<link rel="stylesheet" href="{files}{ver('assets/glass.css')}">
<link rel="stylesheet" id="kqDark" href="{files}{ver('assets/dark.css')}" media="screen and (prefers-color-scheme:dark)">
<script>{LOOK}</script>
{jsonld() if page in ("index.html", "about.html") else ""}{"" if zh else f'<script src="{files}{ver("assets/en.js")}" defer></script>'}
</head>
<body data-api="{API}" data-qr="{ver('assets/qr.js')}">
<a class="skip" href="#main">{t("跳到內容")}</a>
{SPRITE}
<header class="hdr"><div class="bar">
<a class="brand" href="{root}index.html">{LOGO}<b>{"開群金屬行" if zh else "Kaiqun Metal"}<small{"" if zh else ' lang="zh-Hant-TW"'}>{"Kaiqun Metal" if zh else "開群金屬行"}</small></b></a>
<nav class="main" aria-label="{t("主選單")}">{links}</nav>
<button type="button" class="look" id="kqLook" aria-label="{t("換成深色")}">{LOOK_ICON}</button>
{swap}
{line_btn}
</div></header>
<main id="main">
{body}
{contact}
</main>
{foot}
<script src="{files}{ver('assets/site.js')}" defer></script>
<script src="{files}{ver('assets/glass.js')}" defer></script>
{stats}
</body>
</html>
'''


CONTACT = '''<section class="band contact" id="contact"><div class="wrap sec">
  <div>
    <h2>用 LINE 問最快</h2>
    <p class="lead">照客戶須知的格式傳，我們就能很快報價。拆車的時候常常沒辦法接電話，LINE 留言我們都會回。</p>
    <div class="btns" style="margin-top:26px"><a class="btn dark" href="{{LINE_ADD}}">加 LINE 好友</a><a class="btn wa" href="{{WA_HELLO}}" data-only="en">WhatsApp</a></div>
  </div>
  <div class="cgrid">
    <div><small>LINE ID</small><span>@375juggy</span><br data-only="en"><a href="{{WA_HELLO}}" data-only="en">Or chat on WhatsApp</a></div>
    <div><small>營業時間</small><span class="open-now" data-open hidden></span><span class="nw">週一到週五 8:00–17:00</span><br><span class="nw">週六 10:00–17:00</span><br>中午 12:00–13:00 休息，週日公休<br><bdi data-holiday>國定假日先用 LINE 問</bdi></div>
    <div><small>地址</small><span>高雄市阿蓮區中正路 16 巷 3-90 號</span><br><a href="{{MAP}}">用 Google 地圖導航</a></div>
    <div><small>付款</small><span>現金、轉帳</span><br>不開統一發票，可開收據</div>
  </div>
</div></section>'''


def jsonld():
    zh = lang.LANG == "zh"
    return '<script type="application/ld+json">' + json.dumps({
        "@context": "https://schema.org", "@type": "AutoPartsStore", "name": "開群金屬行" if zh else "Kaiqun Metal",
        "alternateName": "Kaiqun Metal" if zh else "開群金屬行", "url": BASE + ("" if zh else "en/"),
        "image": BASE + ("og.png" if zh else "assets/og-en.png"),
        "description": plain(t("高雄阿蓮的汽車回收場：中古零件、報廢車收購。")),
        "address": {"@type": "PostalAddress", "streetAddress": "阿蓮里中正路16巷3-90號", "addressLocality": "阿蓮區",
                    "addressRegion": "高雄市", "postalCode": "822", "addressCountry": "TW"} if zh else
                   {"@type": "PostalAddress", "streetAddress": "No. 3-90, Ln. 16, Zhongzheng Rd.", "addressLocality": "Alian Dist.",
                    "addressRegion": "Kaohsiung City", "postalCode": "822", "addressCountry": "TW"},
        "geo": {"@type": "GeoCoordinates", "latitude": 22.882908, "longitude": 120.3438987},
        "hasMap": MAP.replace("&amp;", "&"),
        "openingHoursSpecification": [
            {"@type": "OpeningHoursSpecification", "dayOfWeek": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], "opens": "08:00", "closes": "12:00"},
            {"@type": "OpeningHoursSpecification", "dayOfWeek": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], "opens": "13:00", "closes": "17:00"},
            {"@type": "OpeningHoursSpecification", "dayOfWeek": "Saturday", "opens": "10:00", "closes": "12:00"},
            {"@type": "OpeningHoursSpecification", "dayOfWeek": "Saturday", "opens": "13:00", "closes": "17:00"}],
        "paymentAccepted": "現金, 轉帳" if zh else "Cash, Bank transfer", "sameAs": [LINE_ADD]}, ensure_ascii=False) + "</script>"


# ---------- 組頁面 ----------

def main():
    md = json.loads(read("data/models.json"))
    inv = json.loads(read("data/inventory.json"))
    models = md["models"]
    global SHOW_INVENTORY, SOURCE_APP
    SOURCE_APP = inv.get("source") == "app"
    SHOW_INVENTORY = SHOW_INVENTORY or SOURCE_APP
    # 中文改了、英文沒跟上：全部列出來，停在這裡不發布（網站維持前一版）
    lang.load(read("src/en.json"), read("assets/en.js"))
    lang.check_js({p: read(p) for p in ("assets/site.js", "assets/car.js", "assets/after.js", "assets/glass.js", "assets/qr.js")})
    for i, n, _, o, _, _ in PARTS:
        if i not in PARTS_EN or not len(o) == len(PARTS_EN[i][2]) == len(PARTS_EN[i][3]):
            lang.MISS.append(("scripts/build.py 的 PARTS_EN", n))
    out = {}
    for lang.LANG in ("zh", "en"):
        site(models, inv, out)
        # 今天的資料剛好用不到的句子也先走一遍，不要哪天早上自動更新才發現少了英文
        for x in [*TYPES, NO_TYPE, *TIER.values()]:
            t(x)
        empty_state(0, "parts"), car_card({"since": "2026-01"}, {}, "parts")
        for tier in (2, 1, None):
            model_page({"name": "X", "brand": "FORD", "tier": tier, "photo": "x.jpg", "photo_page": "", "type": TYPES[0], "cc": "1.8 柴油"}, {}, [], 1)
    lang.LANG = "zh"
    lang.stop_if_missing()
    for path, text in out.items():
        write(path, text)

    # 以前的英文頁網址（12/31 發給客人的 /en）：帶到英文首頁，原本的 #parts 帶到線上詢價
    write("en.html", """<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Kaiqun Metal</title><meta name="robots" content="noindex">
<link rel="canonical" href="%sen/"><meta http-equiv="refresh" content="1;url=/en/index.html">
<script>location.replace(location.hash==='#parts'?'/en/ask.html#parts':'/en/index.html'+location.hash)</script></head>
<body><a href="/en/index.html">Kaiqun Metal, used car parts and scrap cars in Kaohsiung</a></body></html>
""" % BASE)
    slug_of = slugs(models)
    urls = ["", "ask.html", "inventory.html", "models.html", "guide.html", "about.html"] + [f"models/{slug_of[m['name']]}.html" for m in models]
    day = (inv.get("updated") or "")[:10]
    write("sitemap.xml", '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
          + "".join(f"<url><loc>{BASE}{p}{u}</loc><lastmod>{day}</lastmod></url>" for p in ("", "en/") for u in urls) + "</urlset>\n")
    write("robots.txt", f"User-agent: *\nAllow: /\nSitemap: {BASE}sitemap.xml\n")
    print(f"網站產生完成：車款 {len(models)}、零件車 {len(inv.get('parts', []) + inv.get('export', []))}，中文、英文各一份")
    if lang.NOTE:
        print("資料裡這幾個中文沒有英文，英文版先不寫：" + "、".join(sorted(lang.NOTE)))


def site(models, inv, out):
    """產生一種語言的全部頁面，放進 out（網址 → 內容）。"""
    zh = lang.LANG == "zh"
    pre = "" if zh else "en/"
    by_name = {m["name"]: m for m in models}
    # 外銷已停做（2026-11-24）：Notion 裡被分到外銷的車也當零件車列
    parts = inv.get("parts", []) + inv.get("export", [])
    updated = nice_time(inv.get("updated"), en=not zh)
    slug_of = slugs(models)

    common = {"{{LOGO}}": LOGO, "{{WHATSAPP}}": WHATSAPP, "{{WA_HELLO}}": e(wa_msg(WA_TEXT)), "{{LINE}}": LINE_ADD, "{{MAP}}": e(MAP), "{{UPDATED}}": e(updated),
              "{{FMT}}": e(parts_fmt("例 ALTIS 1.8 2013", "例 右前大燈") if zh else parts_fmt("ALTIS 1.8 2013", "右前大燈 front right headlight")),
              "{{PARTS_LINE}}": e(line_msg(parts_fmt())), "{{PARTS_WA}}": e(wa_msg(parts_fmt())),
              "{{N_MODELS}}": str(len(models)), "{{N_PARTS}}": str(len(parts))}

    def fill(src, extra, up=""):
        text = lang.page(read("src/" + src), "src/" + src)
        for k, v in {**common, **extra}.items():
            text = text.replace(k, v)
        if src == "404.html" and not zh:
            text = text.replace('href="/', 'href="/en/')
        return re.sub(r"\{\{V:([^}]+)\}\}", lambda m: ("" if zh else "../") + up + ver(m.group(1)), text)

    # 首頁
    if SHOW_INVENTORY and len(parts) >= (1 if SOURCE_APP else MIN_SHOW):
        home_inv = '<div class="cards">' + "".join(car_card(c, by_name, "parts") for c in parts[:HOME_INV]) + "</div>"
    else:
        home_inv = empty_state(len(parts), "parts")
    home_models = "".join(mini(m, "models/" + slug_of[m["name"]] + ".html") for m in models[:HOME_MODELS])

    # 常收車款篩選
    brands = []
    for m in models:
        if m.get("brand") and m["brand"] not in [b for b, _ in brands]:
            brands.append((m["brand"], (m.get("brand_zh") or m["brand"]) if zh else brand_en(m["brand"])))
    brands.sort(key=lambda b: -sum(1 for m in models if m.get("brand") == b[0]))
    brand_chips = chips([(b, z.split("（")[0]) for b, z in brands])
    type_chips = chips([(x, t(x)) for x in types_of(models)])

    pages = [
        ("index.html", "home.html", "開群金屬行｜高雄阿蓮汽車回收、中古零件、報廢車收購",
         "高雄阿蓮的汽車回收場：中古零件、報廢車收購。看場內車源和常收車款，LINE @375juggy 詢價。",
         {"{{HOME_INV}}": home_inv, "{{HOME_MODELS}}": home_models}),
        ("guide.html", "guide.html", "客戶須知｜開群金屬行",
         "買中古零件怎麼報價、零件 7 天內退換、報廢車要帶什麼文件，一頁看完。", {}),
        ("inventory.html", "inventory.html", "場內車源｜開群金屬行",
         "開群金屬行場內現有的零件車，每天早上自動更新，看到想要的直接 LINE 問。",
         {"{{INV_PARTS}}": inv_block(parts, by_name, "parts")}),
        ("models.html", "models.html", "常收車款｜開群金屬行",
         t("開群金屬行常收的 {n} 款車：ALTIS、CAMRY、VIOS、喜美、得利卡等，零件比較有機會有，LINE 直接問。", n=len(models)),
         {"{{MODELS_GRID}}": "".join(model_card(m, "models/" + slug_of[m["name"]] + ".html") for m in models), "{{BRAND_CHIPS}}": brand_chips, "{{TYPE_CHIPS}}": type_chips}),
        ("ask.html", "ask.html", "線上詢價｜開群金屬行",
         "買中古零件、賣報廢車，點幾下就幫你寫好 LINE 訊息；報廢要帶的文件清單、報廢進度查詢。",
         {"{{CAR_OPTIONS}}": car_options(models), "{{ASK_DATA}}": ask_data(models)}),
        ("about.html", "about.html", "車場介紹｜開群金屬行",
         "開群金屬行在高雄阿蓮：一台報廢車進場後怎麼處理、我們守哪些規矩、來車場之前要知道的事。", {}),
    ]
    for page, src, title, desc, extra in pages:
        out[pre + page] = layout(page, fill(src, extra), title, desc, "")

    # line.html 不放流量統計：網址 # 後面是客人寫的訊息（稱呼、車牌），不讓別的程式讀到
    # 不給 Google 收的兩頁：電腦掃條碼後手機開的那一頁、網址打錯時看到的（GitHub Pages 固定讀根目錄的 404.html，連結要從根目錄寫）
    out[pre + "line.html"] = layout("line.html", fill("line.html", {}), "用 LINE 傳｜開群金屬行", "把電腦上寫好的訊息用 LINE 傳給開群金屬行。", "", noindex=True, stats_on=False)
    out[pre + "404.html"] = layout("404.html", fill("404.html", {}), "找不到這一頁｜開群金屬行", "這一頁找不到，從線上詢價、場內車源或常收車款找。", "/" if zh else "", noindex=True)

    # 每款車一頁（2026-12-09）：讓 Google 搜「ALTIS 中古零件 高雄」找得到
    counts = {}
    for c in parts:
        counts[c.get("model")] = counts.get(c.get("model"), 0) + 1
    for m in models:
        slug, cc = slug_of[m["name"]], data_word(m.get("cc"))
        car = f"{(m.get('brand_zh') or m.get('brand') or '').split('（')[0]} {m['name']}" if zh else show(m)
        body = model_page(m, slug_of, models, counts.get(m["name"], 0) if SHOW_INVENTORY else 0)
        out[f"{pre}models/{slug}.html"] = layout(f"models/{slug}.html", body,
              t("{car} 中古零件、報廢車收購｜高雄阿蓮 開群金屬行", car=show(m)),
              t("{car} 中古零件、報廢車收購。高雄阿蓮汽車回收場，LINE @375juggy 詢價，零件接單才拆。", car=car + ((f"（{cc}）" if zh else f" ({cc})") if cc else "")), "../")


if __name__ == "__main__":
    main()
