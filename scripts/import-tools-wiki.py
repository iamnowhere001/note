#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""从飞书 wiki《03_思维工具》导入思维工具静态内容到 apps/web/public/tools。

只在更新内容时手工运行；运行前需要已登录的 lark-cli（--as user）、cwebp。
用法：
  python3 scripts/import-tools-wiki.py [--cache /tmp/note-tools-wiki] [--out apps/web/public/tools] [--refresh]

缓存结构（--cache）：wiki_dump/<node_token>.json、order.json、wiki_img_raw/<token>.*、tools_img/<token>.webp
中间产物可复用；已下载的文档与图片默认跳过，--refresh 重新拉取文档。
导入内容仅作个人学习用途；运行后检查 git diff 与 apps/web 单测 data.test.ts。
"""
import argparse, json, os, re, glob, subprocess, sys, html
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SPACE = '7477436029411377180'
WIKI_ROOT = 'VBO4w6Ek2iRwJ6kp1A9c2rTGnXc'
ap = argparse.ArgumentParser()
ap.add_argument('--cache', default='/tmp/note-tools-wiki')
ap.add_argument('--out', default=os.path.join(ROOT, 'apps/web/public/tools'))
ap.add_argument('--refresh', action='store_true')
ARGS = ap.parse_args()
CACHE = ARGS.cache
DUMP = f'{CACHE}/wiki_dump'
OUT = ARGS.out
for d in (DUMP, OUT, f'{OUT}/sections'):
    os.makedirs(d, exist_ok=True)

SECTIONS = [
 ('worldview','01','基本世界观','先看清世界的底层设定：叙事、重尾、能动、约束、可能与三个「自我」。','GgJxwegYkiQ6pekIsj6cyJYHnud'),
 ('growth','02','成长战略','把力气用在对的地方：复利、自我决定、探索与利用、场域与共鸣。','CC7KwPsXziPA3Kk9Q1hcwgtAnAf'),
 ('decision','03','决策判断','在不确定中下注：概率、贝叶斯、非遍历性、凯利公式与 OODA 环。','YtrqwoVcZiHjf5kVLIiczuGOngh'),
 ('learning','04','学习教育','学习如何发生、学什么、怎样高效地学：从认知负荷到知识迁移。','VWGvw5OZbi2SWakETJRcJaZZnbd'),
 ('money','05','赚钱逻辑','理解价值与杠杆：经济租、阿尔法、平台、机会窗口与商业模式。','VRIQw6QGei4FLxkK6RBcQGbknHh'),
 ('society','06','参与者','看懂社会博弈：地位、礼、激励相容、柠檬市场与公共契约。','SHZmwDteYiAUthkPZxyceAHHngY'),
 ('leader','07','领导者','如何组织协作：叙事权、委托—代理、指挥官意图与制度设计。','X44JwXjrLiFV66kILFzcyeB3nxg'),
 ('evolution','08','演化者','与复杂系统共舞：生成、反馈回路、邻近可能、路径创造与适应性循环。','BMYrwkWjLi1dsxkxNq0ctXNcnZC'),
 ('meta','09','高观点','把镜头拉高：目标函数、二阶意愿、副产品、自我约束与立题。','R8ClwPEiMiCXz9klMWwcrumun9d'),
]

def cli(args):
    return json.loads(subprocess.check_output(args, stderr=subprocess.DEVNULL))

def node_list(parent):
    r = cli(['lark-cli','wiki','+node-list','--space-id',SPACE,'--parent-node-token',parent,'--as','user','--format','json','--page-all'])
    return r['data'].get('nodes', [])

# 1) 拉取 wiki 节点树（深度 2：板块 → 讲次 → 延伸阅读）与各板块子节点顺序
nodes_path = f'{CACHE}/nodes.json'
if os.path.exists(nodes_path) and not ARGS.refresh:
    nodes = json.load(open(nodes_path))
else:
    nodes = []
    def walk(parent, parent_title='', depth=0):
        for n in node_list(parent):
            n['_depth'] = depth; n['_parent_title'] = parent_title
            nodes.append(n)
            if n.get('has_child') and depth < 2:
                walk(n['node_token'], n['title'], depth + 1)
    walk(WIKI_ROOT)
    json.dump(nodes, open(nodes_path, 'w'), ensure_ascii=False)
print('nodes', len(nodes))

order_path = f'{CACHE}/order.json'
if os.path.exists(order_path) and not ARGS.refresh:
    ORDER = json.load(open(order_path))
else:
    ORDER = {}
    for sid, _, _, _, tok in SECTIONS:
        ORDER[sid] = [n['node_token'] for n in node_list(tok)]
    json.dump(ORDER, open(order_path, 'w'), ensure_ascii=False)

def fetch(n):
    path = f'{DUMP}/{n["node_token"]}.json'
    if os.path.exists(path) and not ARGS.refresh:
        return n['node_token'], 'cached'
    try:
        r = cli(['lark-cli','docs','+fetch','--doc',n['obj_token'],'--as','user','--format','json'])
        doc = r['data']['document']
        with open(path, 'w') as f:
            json.dump({'node': {k: n.get(k) for k in ('node_token','obj_token','title','has_child','_depth','_parent_title')}, 'doc': doc}, f, ensure_ascii=False)
        return n['node_token'], len(doc.get('content', ''))
    except Exception as e:
        return n['node_token'], f'ERR {e}'

with ThreadPoolExecutor(max_workers=5) as ex:
    res = list(ex.map(fetch, nodes))
print('fetched', len(res), 'errors', [r for r in res if str(r[1]).startswith('ERR')][:5])

VOID = {'br','hr','img','col','source','input'}

class Node:
    def __init__(self, tag, attrs=None):
        self.tag=tag; self.attrs=dict(attrs or []); self.children=[]

class DOM(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root=Node('root'); self.stack=[self.root]
    def handle_starttag(self, tag, attrs):
        n=Node(tag, attrs)
        self.stack[-1].children.append(n)
        if tag not in VOID:
            self.stack.append(n)
    def handle_startendtag(self, tag, attrs):
        self.stack[-1].children.append(Node(tag, attrs))
    def handle_endtag(self, tag):
        for i in range(len(self.stack)-1, 0, -1):
            if self.stack[i].tag==tag:
                del self.stack[i:]
                break
    def handle_data(self, data):
        self.stack[-1].children.append(data)

def parse(xml):
    p=DOM(); p.feed(xml); return p.root

def text_of(node):
    if isinstance(node,str): return node
    out=[]
    for c in node.children:
        if isinstance(c,str): out.append(c)
        elif c.tag=='br': out.append('\n')
        elif c.tag in ('img','hr','sheet','whiteboard','source'): pass
        elif c.tag=='checkbox': out.append(text_of(c))
        else: out.append(text_of(c))
    return ''.join(out)

def clean_inline(s):
    return s.replace('\u00a0',' ').strip()

def inline(node, in_table=False):
    if isinstance(node,str):
        t=node.replace('\u00a0',' ')
        if in_table: t=t.replace('|','\\|').replace('\n',' ')
        else: t=t.replace('\n',' ')
        return t
    tag=node.tag
    inner=''.join(inline(c, in_table) for c in node.children)
    if tag in ('b','strong'): return f'**{inner}**' if inner.strip() else inner
    if tag in ('em','i'): return f'*{inner}*' if inner.strip() else inner
    if tag in ('del','s'): return f'~~{inner}~~' if inner.strip() else inner
    if tag in ('u',): return inner
    if tag=='code': return f'`{inner}`' if inner else ''
    if tag=='a':
        href=node.attrs.get('href',''); text=inner.strip()
        if not href or not text: return text
        return f'[{text}]({href})'
    if tag=='cite':
        title=node.attrs.get('title','').strip()
        return f'《{title}》' if title else inner
    if tag=='latex':
        return f'${inner.strip()}$'
    if tag=='br': return '\n' if not in_table else ' '
    if tag=='img':
        return ' ' if in_table else ''
    if tag=='checkbox':
        return ('☑ ' if node.attrs.get('done')=='true' else '☐ ')+inner
    return inner

def cell_text(td):
    parts=[]
    for c in td.children:
        if isinstance(c,str):
            t=clean_inline(c)
            if t: parts.append(t)
        elif c.tag in ('p','h1','h2','h3','h4','h5','h6'):
            t=clean_inline(inline(c, True))
            if t: parts.append(t)
        elif c.tag in ('ul','ol'):
            for li in c.children:
                if isinstance(li,Node) and li.tag=='li':
                    t=clean_inline(inline(li, True))
                    if t: parts.append(t)
        elif c.tag=='br':
            parts.append(' ')
        else:
            t=clean_inline(inline(c, True))
            if t: parts.append(t)
    return ' '.join(parts).replace('\n',' ').strip()

def convert_list(node, ordered, depth=0):
    lines=[]
    idx=1
    for li in node.children:
        if not isinstance(li,Node) or li.tag!='li': continue
        # detect checkbox direct child
        prefix='  '*depth + (f'{idx}. ' if ordered else '- ')
        idx+=1
        sub=[]
        buf=[]
        for c in li.children:
            if isinstance(c,Node) and c.tag in ('ul','ol'):
                if buf:
                    lines.append(prefix+''.join(buf).strip()); buf=[]
                sub.append(convert_list(c, c.tag=='ol', depth+1))
            elif isinstance(c,Node) and c.tag=='p':
                if buf: buf.append(' ')
                buf.append(inline(c).strip())
            elif isinstance(c,str):
                t=c.replace('\u00a0',' ').strip()
                if t: buf.append(t)
            else:
                t=inline(c).strip()
                if t: buf.append(t)
        text=''.join(buf).strip()
        if text:
            lines.append(prefix+text)
        for s in sub:
            if s: lines.append(s)
    return '\n'.join(lines)

def convert_block(node, depth=0):
    if isinstance(node,str):
        t=clean_inline(node)
        return t
    tag=node.tag
    if tag in ('title',): return ''
    if tag in ('p',):
        # images inside paragraph: render each on its own line
        out=[]
        imgs=[c for c in node.children if isinstance(c,Node) and c.tag=='img']
        text=clean_inline(inline(node))
        for im in imgs:
            out.append(img_md(im))
        if text: out.append(text)
        return '\n\n'.join(x for x in out if x)
    if tag in ('h1','h2','h3','h4','h5','h6'):
        lvl=int(tag[1])+1
        lvl=max(2,min(6,lvl))
        return '#'*lvl+' '+clean_inline(inline(node))
    if tag in ('ul','ol'):
        return convert_list(node, tag=='ol')
    if tag=='blockquote':
        inner='\n\n'.join(filter(None,[convert_block(c) for c in node.children]))
        return '\n'.join(('> '+l if l.strip() else '>') for l in inner.split('\n'))
    if tag=='pre':
        code_node=next((c for c in node.children if isinstance(c,Node) and c.tag=='code'), None)
        raw=raw_text(code_node) if code_node else text_of(node)
        raw=raw.replace('\u00a0',' ').strip('\n')
        lang=node.attrs.get('lang','') or ''
        lang=lang.split()[0].lower() if lang else ''
        cap=html.unescape(node.attrs.get('caption','')).strip()
        parts=[]
        if cap: parts.append(f'*{cap}*')
        fence='```'
        parts.append(f'{fence}{lang}\n{raw}\n{fence}')
        return '\n\n'.join(parts)
    if tag=='table':
        rows=[]
        for tr in iter_tag(node,'tr'):
            cells=[cell_text(td) for td in tr.children if isinstance(td,Node) and td.tag in ('td','th')]
            if cells: rows.append(cells)
        if not rows: return ''
        width=max(len(r) for r in rows)
        rows=[r+['']*(width-len(r)) for r in rows]
        out=['| '+' | '.join(rows[0])+' |', '| '+' | '.join(['---']*width)+' |']
        for r in rows[1:]:
            out.append('| '+' | '.join(r)+' |')
        return '\n'.join(out)
    if tag=='callout':
        emoji=node.attrs.get('emoji','').strip()
        inner='\n\n'.join(filter(None,[convert_block(c) for c in node.children]))
        first_prefix=f'> {emoji} ' if emoji else '> '
        lines=inner.split('\n')
        out=[]
        for i,l in enumerate(lines):
            if i==0: out.append(first_prefix+l)
            else: out.append('> '+l if l.strip() else '>')
        return '\n'.join(out)
    if tag=='hr': return '---'
    if tag=='img': return img_md(node)
    if tag=='figure':
        src=next((c for c in node.children if isinstance(c,Node) and c.tag=='source'),None)
        if src:
            name=src.attrs.get('name','附件')
            return f'> 附件：{name}'
        return ''
    if tag in ('sheet','whiteboard','column','grid','source'): 
        if tag in ('sheet','whiteboard'): return ''
        return '\n\n'.join(filter(None,[convert_block(c) for c in node.children]))
    if tag=='checkbox':
        done=node.attrs.get('done')=='true'
        return f'- [{"x" if done else " "}] '+clean_inline(text_of(node))
    return '\n\n'.join(filter(None,[convert_block(c) for c in node.children]))

def raw_text(node):
    if isinstance(node,str): return node
    out=[]
    for c in node.children:
        if isinstance(c,str): out.append(c)
        elif c.tag=='br': out.append('\n')
        elif c.tag in ('code','pre','span'): out.append(raw_text(c))
        else: out.append(raw_text(c))
    return ''.join(out)

def iter_tag(node, tag):
    for c in node.children:
        if isinstance(c,Node):
            if c.tag==tag: yield c
            yield from iter_tag(c, tag)

IMG_RE=re.compile(r'^img/([a-zA-Z0-9_-]+)\.(webp|jpg|jpeg|png|gif)$')
def img_md(node):
    # 思维工具已不再收录配图：导入时直接跳过图片节点
    return ''

def md_from_content(content):
    root=parse(content)
    blocks=[convert_block(c) for c in root.children]
    md='\n\n'.join(b.strip('\n') for b in blocks if b and b.strip())
    md=re.sub(r'\n{3,}','\n\n',md)
    md=re.sub(r'[ \t]+\n','\n',md)
    # strip empty bold/format artifacts
    md=md.replace('****','')
    return md.strip()

def strip_md_for_text(md):
    t=re.sub(r'!\[[^\]]*\]\([^)]*\)','',md)
    t=re.sub(r'\[([^\]]*)\]\([^)]*\)',r'\1',t)
    t=re.sub(r'[#>*`_\-|]',' ',t)
    t=re.sub(r'\s+',' ',t)
    return t.strip()

def load_node(tok):
    return json.load(open(f'{DUMP}/{tok}.json'))

def all_docs():
    docs={}
    for p in glob.glob(f'{DUMP}/*.json'):
        d=json.load(open(p)); docs[d['node']['node_token']]=d
    return docs

docs=all_docs()
ORDER=json.load(open(f'{CACHE}/order.json'))

def children_of(title, sid=None):
    if sid and sid in ORDER:
        return [docs[t] for t in ORDER[sid] if t in docs]
    return [d for d in docs.values() if d['node'].get('_parent_title')==title and d['node']['_depth']==1]

SECTIONS=[
 ('worldview','01','基本世界观','先看清世界的底层设定：叙事、重尾、能动、约束、可能与三个「自我」。','GgJxwegYkiQ6pekIsj6cyJYHnud'),
 ('growth','02','成长战略','把力气用在对的地方：复利、自我决定、探索与利用、场域与共鸣。','CC7KwPsXziPA3Kk9Q1hcwgtAnAf'),
 ('decision','03','决策判断','在不确定中下注：概率、贝叶斯、非遍历性、凯利公式与 OODA 环。','YtrqwoVcZiHjf5kVLIiczuGOngh'),
 ('learning','04','学习教育','学习如何发生、学什么、怎样高效地学：从认知负荷到知识迁移。','VWGvw5OZbi2SWakETJRcJaZZnbd'),
 ('money','05','赚钱逻辑','理解价值与杠杆：经济租、阿尔法、平台、机会窗口与商业模式。','VRIQw6QGei4FLxkK6RBcQGbknHh'),
 ('society','06','参与者','看懂社会博弈：地位、礼、激励相容、柠檬市场与公共契约。','SHZmwDteYiAUthkPZxyceAHHngY'),
 ('leader','07','领导者','如何组织协作：叙事权、委托—代理、指挥官意图与制度设计。','X44JwXjrLiFV66kILFzcyeB3nxg'),
 ('evolution','08','演化者','与复杂系统共舞：生成、反馈回路、邻近可能、路径创造与适应性循环。','BMYrwkWjLi1dsxkxNq0ctXNcnZC'),
 ('meta','09','高观点','把镜头拉高：目标函数、二阶意愿、副产品、自我约束与立题。','R8ClwPEiMiCXz9klMWwcrumun9d'),
]
SKIP_TITLES={'基本世界观模块答疑直播笔记'}
EXTRA_TITLES={'万维钢：5个思维工具，加速自我成长','工程化设计手册'}

# 001–099 全部编号讲次只保留课程正文：去掉导语摘要头、正文配图、问答与留言及其后的全部解读（2026-12-25 用户要求）。
# 基本世界观的关键词改为人工校准（正文里已没有解读标题可抽，旧自动抽取会命中「收束小诗」之类的噪声）。
WORLDVIEW_KEYWORDS={
 '001':['叙事','第一性原理','叙事重心','自我','预测处理','提供意义','公共协调','叙事权','目标函数','意义'],
 '002':['重尾','正态分布','幂律','加法世界','乘法世界','复利','正反馈','长板','存量','马太效应','反脆弱'],
 '003':['能动','能动者','稳态','文化滞后','风险厌恶','从众','面子文化','指标主义','线性思维','零和','MVP'],
 '004':['约束','硬约束','神话思维','能量守恒','时间窗口','自然规律','他人的能动性','算账','许愿','决策结构'],
 '005':['可能','不确定性','混沌','计算不可约性','量子随机','奈特不确定性','反身性','运气','反脆弱','杠铃策略','意义'],
 '006':['内核','内核自我','进程自我','界面自我','自由能原理','预测加工','先验假设','元认知','叙事重心','学习率','三个自我'],
}

Q_HEAD_RE=re.compile(r'^#{2,6}\s*\**\s*(?:问答与留言|问答与读者留言|回答与留言|读者留言)', re.M)
RULE_RE=re.compile(r'(?m)^-{3,}\s*$')

# 正文裁剪后粗体/小标题变少、自动抽关键词不足 3 个的三讲：人工校准。
LECTURE_KEYWORDS={
 '073':['组织资本','组织知识','隐性知识','匹配','协作','惯例','组织智力','嵌入','技能','不可买卖'],
 '076':['古德哈特定律','指标','考核','目标扭曲','刷题','非预期后果','激励','度量','反馈','系统设计'],
 '095':['道德','可扩展性','邓巴数','关系模型','共同分享','权威排序','对等匹配','市场定价','负外部性','法治'],
}

def trim_lecture_body(md):
    """只保留文章正文：砍掉标题外链/日期/要点摘要（首个分隔线之前）、正文配图、问答与留言及其后的全部解读。
    正文结束于「问答 / 回答与留言」标题或其后首个分隔线（两者取更早者）；没有这两样的讲（如 077、087）整段都是正文。"""
    m=re.search(r'\n-{3,}\s*\n', md)
    body=md[m.end():] if m else md
    ends=[x.start() for x in (Q_HEAD_RE.search(body), RULE_RE.search(body)) if x]
    if ends: body=body[:min(ends)]
    body=re.sub(r'(?m)^[ \t]*!\[[^\n]*\]\([^)]*\)[ \t]*\n?','',body)
    body=re.sub(r'!\[[^\n]*?\]\([^)]*\)','',body)
    body=body.rstrip()
    while True:
        m2=re.search(r'\n-{3,}\s*$', body)
        if not m2: break
        if body[m2.end():].strip()=='': body=body[:m2.start()].rstrip(); continue
        break
    m3=list(re.finditer(r'\n-{3,}\s*\n', body))
    if m3:
        last=m3[-1]; tail=body[last.end():].strip()
        if tail and all(l.startswith('>') or not l.strip() for l in tail.split('\n')):
            body=body[:last.start()].rstrip()
    return re.sub(r'\n{3,}','\n\n',body).strip()

def make_item(d, ident, no=None, trim=False):
    n=d['node']; c=d['doc']['content']
    md=md_from_content(c)
    # title cleanup
    title=n['title'].strip()
    # split at first colon (： or :)
    m=re.match(r'^([^：:]{1,14})[：:]\s*(.+)$', title)
    if m and no is not None:
        lead, sub = m.group(1).strip(), m.group(2).strip()
    else:
        lead, sub = title, ''
    # first list item as abstract（摘要取原料的课程要点首条，裁剪前算）
    am=re.search(r'^- (.+)$', md, re.M)
    abstract=''
    if am:
        abstract=strip_md_for_text(am.group(1))
    if not abstract:
        para=[p for p in md.split('\n\n') if p and not p.startswith(('#','!','>','---','|'))]
        abstract=strip_md_for_text(para[0]) if para else ''
    abstract=abstract[:96].strip()
    if len(abstract)>=96: abstract=abstract[:95]+'…'
    if trim:
        md=trim_lecture_body(md)
        kws=WORLDVIEW_KEYWORDS.get(ident) or LECTURE_KEYWORDS.get(ident) or keywords_of(md, title)
    else:
        kws=keywords_of(md, title)
    plain=strip_md_for_text(md)
    chars=len(plain)
    minutes=max(3, round(chars/380))
    heads=re.findall(r'^#{2,4} (.+)$', md, re.M)[:4]
    profile=' '.join([title, abstract, ' '.join(kws), ' '.join(heads)])
    return {
        'id':ident,'no':no,'title':title,'lead':lead,'sub':sub,
        'chars':chars,'minutes':minutes,'abstract':abstract,'keywords':kws,'profile':profile,'md':md,
    }

def keywords_of(md, title):
    from collections import Counter
    terms=Counter()
    for m in re.finditer(r'\*\*([^*\n]{2,30})\*\*', md):
        chunk=m.group(1).strip(' ，。：:；;、“”"()（）「」【】')
        for piece in re.split(r'[、，,和与/：:（）()\s]+', chunk):
            piece=piece.strip('，。：:；;、“”"()（）「」【】')
            if 2<=len(piece)<=12 and not re.search(r'[，。；：]', piece): terms[piece]+=2
    for part in re.split(r'[：:]', title):
        for piece in re.split(r'[、，,和与（）()？?！!—\s]+', part):
            piece=piece.strip()
            if 2<=len(piece)<=12: terms[piece]+=3
    for hm in re.finditer(r'^#{2,4} (.+)$', md, re.M):
        for piece in re.split(r'[、，,：:（）()？?！!—\s]+', hm.group(1)):
            piece=re.sub(r'^[0-9]+[.、]?', '', piece).strip()
            if 2<=len(piece)<=10: terms[piece]+=1
    out=[]
    for t,c in terms.most_common(60):
        if any(t in o or o in t for o in out): continue
        out.append(t)
        if len(out)>=10: break
    return out

def related_of(title):
    out=[]
    rs=[d for d in docs.values() if d['node'].get('_parent_title')==title and d['node']['_depth']==2]
    for r in rs:
        out.append({'id':'r-'+r['node']['node_token'],'title':r['node']['title'].strip(),'md':md_from_content(r['doc']['content'])})
    return out

catalog={'version':1,'title':'思维工具','sections':[],'extras':[],'bookends':{}}
all_related={}
no=0
for sid,ordinal,name,blurb,tok in SECTIONS:
    mod=docs[tok]['node']['title']
    kids=children_of(mod, sid)
    tools=[]; extras=[]
    for d in kids:
        title=d['node']['title'].strip()
        if title in SKIP_TITLES:
            continue
        if title in EXTRA_TITLES:
            item=make_item(d,'e-'+d['node']['node_token'])
            extras.append({'id':item['id'],'sectionId':sid,'title':item['title'],'chars':item['chars'],'minutes':item['minutes'],'abstract':item['abstract'],'keywords':item['keywords'],'profile':item['profile'],'md':item['md']})
        else:
            no+=1
            ident=f'{no:03d}'
            item=make_item(d, ident, no, trim=True)
            item['title']=item['title']
            rel=related_of(title)
            for r in rel:
                all_related[r['id']]=r
            item['related']=[{'id':r['id'],'title':r['title']} for r in rel]
            tools.append(item)
    catalog['sections'].append({'id':sid,'ordinal':ordinal,'name':name,'blurb':blurb,'count':len(tools),'tools':[{k:v for k,v in t.items() if k not in ('md',)} for t in tools],'extras':[{k:v for k,v in e.items() if k!='md'} for e in extras]})
    # section file
    with open(f'{OUT}/sections/section-{sid}.json','w') as f:
        json.dump({'id':sid,'tools':tools,'extras':extras}, f, ensure_ascii=False)

# related docs into separate file
with open(f'{OUT}/related.json','w') as f:
    json.dump(all_related, f, ensure_ascii=False)

# bookends from attached markdown
def clean_attachment(path, start_marker):
    raw=open(path, encoding='utf-8').read()
    # remove image lines and markdown links to images
    raw=re.sub(r'!\[[^\]]*\]\([^)]*\)','',raw)
    raw=raw.replace('\\*','*').replace('\\[','[').replace('\\]',']').replace('\\-','-').replace('\\.','.').replace('\\_','_')
    i=raw.find(start_marker)
    if i>=0: raw=raw[i:]
    raw=re.sub(r'\n{3,}','\n\n',raw)
    return raw.strip()

pre_md=clean_attachment(f'{ROOT}/scripts/tools-content/bookends/preface.md','欢迎来到现代思维工具课')
epi_md=clean_attachment(f'{ROOT}/scripts/tools-content/bookends/epilogue.md','这是《现代思维工具课》的最后一讲')
# strip trailing catalogs from preface (after 收束小诗 notes maybe keep); remove the appendix course list after '---\n\n## 《万维钢·现代思维工具100讲》'
idx=pre_md.find('## 《万维钢·现代思维工具100讲》')
if idx>0: pre_md=pre_md[:idx].rstrip().rstrip('-').rstrip()
catalog['bookends']={'preface':{'id':'preface','no':0,'title':'发刊词：现代精英的思维武器库','lead':'发刊词','sub':'现代精英的思维武器库','chars':len(strip_md_for_text(pre_md)),'minutes':max(3,round(len(strip_md_for_text(pre_md))/380)),'abstract':'世界奖赏用对工具的人。把现代思维工具装进一个可操作的生活系统。','keywords':['思维工具','思维武器库','现代精英','认知升级'],'profile':'发刊词 现代精英的思维武器库 思维工具 思维武器库 现代精英 认知升级'},'epilogue':{'id':'epilogue','no':100,'title':'探索和生发：一种人生意义','lead':'尾声','sub':'探索和生发：一种人生意义','chars':len(strip_md_for_text(epi_md)),'minutes':max(3,round(len(strip_md_for_text(epi_md))/380)),'abstract':'把人生的意义设定为创造新的可能性：探索，是发现新的可能性；生发，是让它立得住。','keywords':['探索','生发','人生意义','可能性'],'profile':'探索和生发 一种人生意义 探索 生发 人生意义 可能性'}}
with open(f'{OUT}/sections/section-bookends.json','w') as f:
    json.dump({'id':'bookends','pages':{'preface':{'md':pre_md},'epilogue':{'md':epi_md}}}, f, ensure_ascii=False)

with open(f'{OUT}/catalog.json','w') as f:
    json.dump(catalog, f, ensure_ascii=False)
print('sections', len(catalog['sections']), 'tools', no, 'related', len(all_related))
for s in catalog['sections']:
    print(s['ordinal'], s['name'], s['count'])
print('done ->', OUT)
