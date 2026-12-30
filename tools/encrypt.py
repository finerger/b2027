#!/usr/bin/env python3
"""Šifrování obsahu. Obsah je zašifrovaný náhodným klíčem a ten je v enc/key.enc zamčený heslem.
  HESLO=... encrypt.py             zašifruje data.js a media/ do prázdné složky enc/
  HESLO=... encrypt.py --decrypt   obnoví data.js a media/
  HESLO=... NOVE=... encrypt.py --heslo   změní heslo (přepíše jen enc/key.enc)
Potřebuje balíček cryptography."""
import gzip, hashlib, json, os, sys, unicodedata
from concurrent.futures import ThreadPoolExecutor
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
def read(f):
    with open(f, 'rb') as h: return h.read()
def write(f, b):
    with open(f, 'wb') as h: h.write(b)
def enc(k, x): iv = os.urandom(12); return iv + AESGCM(k).encrypt(iv, x, None)
def dec(k, b): return AESGCM(k).decrypt(b[:12], b[12:], None)
def kek(var, salt): return hashlib.pbkdf2_hmac('sha256', unicodedata.normalize('NFKC', os.environ[var]).strip().lower().encode(), salt, 600000)
def wrap(var, k): salt = os.urandom(16); write('enc/key.enc', salt + enc(kek(var, salt), k))
def unwrap(): b = read('enc/key.enc'); return dec(kek('HESLO', b[:16]), b[16:])
if '--heslo' in sys.argv: wrap('NOVE', unwrap())
elif '--decrypt' in sys.argv:
    k = unwrap(); d = json.loads(gzip.decompress(dec(k, read('enc/data.enc'))))
    os.makedirs('media', exist_ok=True)
    write('data.js', ('const DATA_DATE=%s;\nconst QUESTIONS=%s;\n' % (json.dumps(d['date']), json.dumps(d['questions'], ensure_ascii=False, separators=(',', ':')))).encode())
    for f in os.listdir('enc'):
        if f not in ('data.enc', 'key.enc'): write('media/' + f[:-4], dec(k, read('enc/' + f)))
else:
    a, b = read('data.js').decode().split('const QUESTIONS=')
    d = dict(date=json.loads(a.split('=', 1)[1].strip().rstrip(';')), questions=json.loads(b.strip().rstrip(';')))
    os.makedirs('enc', exist_ok=True); assert not os.listdir('enc'), 'Nejdřív vyprázdněte enc/'
    k = os.urandom(32); wrap('HESLO', k)
    write('enc/data.enc', enc(k, gzip.compress(json.dumps(d, ensure_ascii=False, separators=(',', ':')).encode())))
    with ThreadPoolExecutor(4) as p: list(p.map(lambda f: write('enc/' + f + '.enc', enc(k, read('media/' + f))), os.listdir('media')))
print('hotovo')
