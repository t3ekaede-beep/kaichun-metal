"""官網的英文版：中文、英文用同一份版型，只換字。

- 網頁（src/*.html、build.py）的英文在 src/en.json：左邊是中文原句，右邊是英文。
- 按鈕和訊息（assets/*.js）的英文在 assets/en.js，寫法一樣。
- 中文改了一個字，左邊就對不上，產生網頁時會停下來、列出是哪一句，網站維持前一版。把 en.json 那一句一起改好就會過。
- 英文裡要並排的中文（文件名稱、地址）用 [[行照]] 包起來。
- src 裡只給一種語言看的東西加 data-only="zh" 或 data-only="en"。
"""

import json
import re
import sys

CJK = re.compile(r"[\u3400-\u9fff\uff01-\uff5e\u3000-\u303f]")
HAN = re.compile(r"[\u3400-\u9fff]")
LANG = "zh"
EN, JS = {}, {}
MISS, NOTE, USED = [], set(), set()


class Done(str):
    """已經換好語言的字，不要再換一次。"""


def load(pages, js):
    EN.clear(), JS.clear()
    EN.update(json.loads(pages))
    JS.update(json.loads(js[js.index("KQ_EN = ") + 8:js.rindex("}") + 1]))
    for k, v in {**EN, **JS}.items():
        if HAN.search(re.sub(r"\[\[.*?\]\]", "", v)):
            MISS.append(("英文裡還有中文（要並排請用 [[ ]] 包起來）", v))


def look(s, where):
    s = re.sub(r"\s+", " ", s).strip()
    for d in (EN, JS):
        if s in d:
            USED.add(s)
            return d[s]
    if (where, s) not in MISS:
        MISS.append((where, s))
    return s


def mark(s):
    return re.sub(r"[\u3400-\u9fff（）、]*[\u3400-\u9fff][\u3400-\u9fff（）、]*", lambda m: f'<span lang="zh-Hant-TW">{m.group(0)}</span>', s)


def zh_in(s):
    return re.sub(r"\[\[(.*?)\]\]", r'<span lang="zh-Hant-TW">\1</span>', s)


def plain(s):
    """放在標題、屬性、訊息裡：不要標籤。"""
    return Done(re.sub(r"\[\[(.*?)\]\]", r"\1", re.sub(r'<span lang="zh-Hant-TW">(.*?)</span>', r"\1", s)))


def t(s, **kw):
    """一句中文 → 現在這個語言。"""
    if isinstance(s, Done):
        return s
    if LANG == "en" and CJK.search(s):
        s = zh_in(look(s, "scripts/build.py"))
    for k, v in kw.items():
        s = s.replace("{" + k + "}", str(v))
    return Done(s)


def both(line, **kw):
    """要傳給我們的訊息：英文版中英並排，同事看中文、客人看英文。"""
    put = lambda s: re.sub(r"\{(\w+)\}", lambda m: str(kw.get(m.group(1), m.group(0))), s)
    if LANG == "zh":
        return put(line)
    en = lambda s: plain(look(s, "scripts/build.py（訊息）"))
    m = re.match(r"([^：]{1,14})：(.*)$", line)
    if m and (m.group(1) in EN or m.group(1) in JS):
        v = m.group(2)
        return put(f"{m.group(1)} {en(m.group(1))}: {v}" + (f" {en(v)}" if v in EN or v in JS else ""))
    return put(line + (" " if line.startswith("【") else "\n") + en(line))


# ---------- 整頁換字 ----------
VOID = {"br", "img", "input", "link", "source", "meta", "hr"}
INLINE = {"a", "span", "br", "small", "strong", "em", "bdi", "b"}
ATTRS = ("aria-label", "placeholder", "alt", "title", "data-l")
TAG = re.compile(r"<!--.*?-->|<(/?)([a-zA-Z][\w-]*)([^>]*?)(/?)>", re.S)


class Node:
    def __init__(self, tag, attrs="", start=0, inner=0, parent=None):
        self.tag, self.attrs, self.start, self.inner, self.parent = tag, attrs, start, inner, parent
        self.kids, self.close, self.end = [], inner, inner


def parse(src, where):
    root = at = Node("", inner=0)
    for m in TAG.finditer(src):
        if m.group(0).startswith("<!--"):
            continue
        shut, tag, attrs, self_shut = m.group(1), m.group(2).lower(), m.group(3), m.group(4)
        if shut:
            if at.tag != tag:
                raise SystemExit(f"{where}：<{at.tag}> 沒有關好（看到 </{tag}>）")
            at.close, at.end, at = m.start(), m.end(), at.parent
        else:
            n = Node(tag, attrs, m.start(), m.end(), at)
            n.end = n.close = m.end()
            at.kids.append(n)
            if tag not in VOID and not self_shut:
                at = n
    root.close = root.end = len(src)
    return root


def all_inline(n):
    return all(k.tag in INLINE and all_inline(k) for k in n.kids)


def page(src, where):
    """整頁換成現在這個語言。中文版只拿掉 data-only，其他一個字都不動。"""
    out, pos = [], 0

    def put(a, b, text):
        nonlocal pos
        out.append(src[pos:a])
        out.append(text)
        pos = b

    def only(n):
        m = re.search(r'\sdata-only="(\w+)"', n.attrs)
        return m and m.group(1)

    def tag_text(n):
        """開頭標籤：屬性裡的中文換掉、data-only 拿掉。"""
        s = re.sub(r'\sdata-only="\w+"', "", src[n.start:n.inner])
        if LANG == "en" and 'lang="zh-Hant-TW"' not in n.attrs:
            s = re.sub(r'(\s(?:' + "|".join(ATTRS) + r')=")([^"]*)"', lambda m: m.group(1) + (plain(look(m.group(2), where)) if CJK.search(m.group(2)) else m.group(2)) + '"', s)
            m = re.search(r'\sdata-v="([^"]*)"', n.attrs)   # 選項放進訊息時要中英並排
            if m and HAN.search(m.group(1)) and m.group(1) not in JS:
                MISS.append(("assets/en.js（" + where + " 的選項）", m.group(1)))
        return s

    def words(a, b):
        """一段直接寫在標籤之間的字。"""
        text = src[a:b]
        if LANG == "en" and CJK.search(text):
            head, tail = re.match(r"\s*", text).group(0), re.search(r"\s*$", text).group(0)
            put(a, b, head + zh_in(look(text, where)) + tail)

    def walk(n):
        kids = [k for k in n.kids]
        direct, a = [], n.inner
        for k in kids:
            direct.append((a, k.start))
            a = k.end
        direct.append((a, n.close))
        has = any(HAN.search(re.sub(r"<!--.*?-->", "", src[x:y], flags=re.S)) for x, y in direct)
        ib = kids and all(k.tag in ("span", "br") and (k.tag == "br" or re.search(r'class="(ib|nw)"', k.attrs)) for k in kids) and HAN.search(src[n.inner:n.close])
        if LANG == "en" and n.tag and (has or ib) and kids and all_inline(n) and not re.search(r"data-only=", src[n.inner:n.close]):
            key = re.sub(r'<span class="ib">(.*?)</span>', r"\1", src[n.inner:n.close], flags=re.S)
            key = re.sub(r"\s+", " ", key).strip()
            val = look(key, where)
            need = lambda s: sorted(re.findall(r'(?:href|id|data-[\w-]+)(?:="[^"]*")?(?=[\s>])', "".join(re.findall(r"<[^>]*>", s))))
            if val != key and need(val) != need(key):
                MISS.append(("英文那句的連結跟中文不一樣", key))
            put(n.inner, n.close, zh_in(val))
            return
        for (x, y), k in zip(direct, kids + [None]):
            words(x, y)
            if k is None:
                break
            if only(k) and only(k) != LANG:
                put(k.start, k.end, "")
                continue
            put(k.start, k.inner, tag_text(k))
            if re.search(r'lang="(zh-Hant-TW|en)"', k.attrs) and k.tag != "section":
                continue
            if k.tag not in ("svg", "script", "style"):
                walk(k)

    walk(parse(src, where))
    out.append(src[pos:])
    return "".join(out)


# ---------- 檢查 ----------
def strings(src):
    """JS 裡寫死的字串（跳過註解）。`…` 裡有中文的一律要拆成 kqT('…{n}…', { n })。"""
    i, n = 0, len(src)
    while i < n:
        c = src[i]
        if src.startswith("//", i):
            i = src.find("\n", i) if src.find("\n", i) >= 0 else n
        elif src.startswith("/*", i):
            i = src.index("*/", i) + 2
        elif c == "/" and re.search(r"[(,=:!&|?{};\[\n]\s*$", src[max(0, i - 6):i]):   # 正規表示式
            m = re.match(r"/(?:\\.|\[(?:\\.|[^\]\\])*\]|[^/\\\n])+/", src[i:])
            i += m.end() if m else 1
        elif c in "'\"`":
            j = i + 1
            while src[j] != c:
                j += 2 if src[j] == "\\" else 1
            yield c, src[i + 1:j].replace("\\'", "'").replace("\\n", "\n")
            i = j + 1
        else:
            i += 1


# 只拿來比對、或給同事看的中文，不會直接出現在英文畫面上
JS_KEEP = {"要拖車", "後座", "座椅", "後座椅", "要講", "1 顆"}


def check_js(files):
    for path, src in files.items():
        for q, s in strings(src):
            if HAN.search(s) and s not in JS and s not in JS_KEEP:
                MISS.append((path + ("（` ` 裡不要放中文）" if q == "`" else ""), s))


def stop_if_missing():
    if not MISS:
        old = [k for k in EN if k not in USED]
        if old:
            print(f"src/en.json 有 {len(old)} 句沒用到（中文已經改掉或拿掉），可以刪：\n  " + "\n  ".join(old))
        return
    print("英文版有幾句沒跟上，先不產生網頁。中文有改的話，請把 src/en.json（網頁）或 assets/en.js（按鈕、訊息）那一句一起改：", file=sys.stderr)
    for where, s in MISS:
        print(f"- {where}：{s}", file=sys.stderr)
    raise SystemExit(1)
