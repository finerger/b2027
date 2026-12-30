#!/usr/bin/env python3
"""Zašifruje data.js a media/ do enc/ (nebo s --decrypt zpět). Heslo se čte z proměnné HESLO.
Změna hesla: HESLO=stare encrypt.py --decrypt, smazat enc/, HESLO=nove encrypt.py. Potřebuje balíček cryptography."""
import gzip, hashlib, json, os, sys, unicodedata
from concurrent.futures import ThreadPoolExecutor
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
pw = unicodedata.normalize('NFKC', os.environ['HESLO']).strip().lower().encode()
key = lambda salt: AESGCM(hashlib.pbkdf2_hmac('sha256', pw, salt, 600000))
read = lambda f: open(f, 'rb').read()
def write(f, b):
    with open(f, 'wb') as h: h.write(b)
if '--decrypt' in sys.argv:
    b = read('enc/data.enc'); k = key(b[:16]); d = json.loads(gzip.decompress(k.decrypt(b[16:28], b[28:], None)))
    os.makedirs('media', exist_ok=True)
    write('data.js', ('const DATA_DATE=%s;\nconst QUESTIONS=%s;\n' % (json.dumps(d['date']), json.dumps(d['questions'], ensure_ascii=False, separators=(',', ':')))).encode())
    for f in os.listdir('enc'):
        if f != 'data.enc': b = read('enc/' + f); write('media/' + f[:-4], k.decrypt(b[:12], b[12:], None))
else:
    a, b = open('data.js').read().split('const QUESTIONS=')
    d = dict(date=json.loads(a.split('=', 1)[1].strip().rstrip(';')), questions=json.loads(b.strip().rstrip(';')))
    os.makedirs('enc', exist_ok=True); assert not os.listdir('enc'), 'Nejdřív smažte obsah enc/'
    salt = os.urandom(16); k = key(salt)
    def enc(x): iv = os.urandom(12); return iv + k.encrypt(iv, x, None)
    write('enc/data.enc', salt + enc(gzip.compress(json.dumps(d, ensure_ascii=False, separators=(',', ':')).encode())))
    with ThreadPoolExecutor(4) as p: list(p.map(lambda f: write('enc/' + f + '.enc', enc(read('media/' + f))), os.listdir('media')))
print('hotovo')
