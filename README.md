# Autoškola B – testy

Webová aplikace na procvičování testů do autoškoly pro skupinu B: test nanečisto, procvičování podle témat, opakování chyb a přehled pokroku. Čisté HTML, CSS a JavaScript, bez registrace a sledování. Pokrok zůstává v prohlížeči.

Neoficiální pomůcka. Otázky, obrázky a videa pocházejí z databáze eTesty Ministerstva dopravy ČR (https://etesty.md.gov.cz) a práva k nim náleží jejich autorům.

Obsah ve složce `enc/` je zašifrovaný a čitelný jen s heslem.

- Zveřejnění: GitHub → Settings → Pages → Deploy from a branch → `main`, `/ (root)`.
- Aktualizace otázek: `tools/build_data.py`, potom `tools/encrypt.py`.
- Písmo Overpass: SIL Open Font License, `fonts/OFL.txt`.
