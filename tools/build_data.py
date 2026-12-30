#!/usr/bin/env python3
"""Sestaví data.js a zkopíruje média.
Použití: build_data.py questions.json media_map.json pre_generated_exams.json MEDIA_DIR DATUM
Do aplikace jdou jen otázky, které se vyskytly v oficiálních vzorových testech skupiny B."""
import json, os, shutil, sys
qf, mf, ef, mdir, date = sys.argv[1:]
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
qs = {q['id']: q for q in json.load(open(qf))}
mm = json.load(open(mf)); mm = mm.get('map', mm)
exams = [t for t in json.load(open(ef))['testy'] if t['license_type'] == 'B']
used = sorted({i for t in exams for i in t['question_ids']})
def media(m):
    if not m: return None
    b = os.path.basename(m['mediaUrl']); f = mm.get(b, b)
    dst = os.path.join(root, 'media', f)
    if not os.path.exists(dst): shutil.copy(os.path.join(mdir, f), dst)
    return f
out = []
for i in used:
    q = qs[i]
    a = []
    for x in sorted(q['questionAnswers'], key=lambda x: x['sortOrder']):
        t = (x['multilingualAnswerTexts'].get('cs') or '').strip(); m = media(x['mediaContent'])
        if m and t in ('.', '-'): t = ''
        assert t or m, i
        a.append([x['answerId'], t, m])
    assert q['correctAnswerId'] in [x[0] for x in a], i
    out.append(dict(id=i, s=q['basketScopeId'], p=q['pointsCount'], t=' '.join(q['questionText'].split()),
                    m=media(q['mediaContent']), a=a, c=q['correctAnswerId']))
with open(os.path.join(root, 'data.js'), 'w') as f:
    f.write('const DATA_DATE=%s;\nconst QUESTIONS=%s;\n' % (json.dumps(date), json.dumps(out, ensure_ascii=False, separators=(',', ':'))))
print(len(out), 'otázek')
