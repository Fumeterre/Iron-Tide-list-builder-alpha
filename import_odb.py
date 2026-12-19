#!/usr/bin/env python3
"""Iron Tide — import des OdB Excel « builder » et du Budget détaillé vers data.js.

Usage :
    python3 tools/import_odb.py --odb-dir <dossier des classeurs> [--out data.js]

Le dossier doit contenir (les noms peuvent varier, la détection se fait par mots-clés) :
    *Allemagne*.xlsx, *URSS*.xlsx, *UK_CA*.xlsx, *Pologne*.xlsx   (OdB builder, budget V3.60)
    *BUDGET_DETAILLE*.xlsx                                         (barèmes)
    *Support_de_formation*.xlsx                                    (facultatif, informatif)

Règles d'import (V3.60) :
  * Chaque feuille de formation donne la formation PRINCIPALE de la référence
    (Char léger -> formation de chars légers, etc.). La colonne G « Support de
    formations » donne les formations où la référence peut servir de SUPPORT.
  * Disponibilité d'une période = budget de la période > 0 ET colonne « Groupe … War »
    de la période renseignée. Si une ligne n'a aucun groupe renseigné (OdB encore
    incomplet), on se rabat sur la colonne « Période ».
  * La colonne « Affectation de formation » est convertie en types de corps
    (URSS / Commonwealth / Pologne). Pour l'Allemagne elle est conservée telle quelle.
  * Les identifiants des références déjà présentes dans le builder sont conservés
    (sauvegardes et exports JSON existants restent lisibles).
"""
import argparse, json, re, sys, unicodedata, datetime, collections
from pathlib import Path
import openpyxl

NATIONS = [
    ('Allemagne', 'de', 'allemagne'),
    ('URSS', 'su', 'urss'),
    ('Commonwealth', 'uk', 'uk_ca'),
    ('Pologne', 'pl', 'pologne'),
]
PERIODS = ['Pre', 'Early', 'Mid', 'Late', 'Weird']
GROUP_COLS = {'Pre': 'Groupe Pré-War', 'Early': 'Groupe Early War', 'Mid': 'Groupe Mid War', 'Late': 'Groupe Late War', 'Weird': 'Groupe Weird War'}
BUDGET_COLS = {'Pre': 'Budget Pré-War (1936-1939)', 'Early': 'Budget Early V3.5', 'Mid': 'Budget Mid V3.5', 'Late': 'Budget Late V3.5', 'Weird': 'Budget Weird War (1946-1949)'}

# Formation principale par feuille (noms normalisés).
SHEETS = {
    'char leger': ('armor', 'light'),
    'char moyen': ('armor', 'medium'),
    'char lourd': ('armor', 'heavy'),
    "canon d'assaut": ('armor', 'assault'),
    'chasseurs de chars': ('armor', 'td'),
    'chasseur de char': ('armor', 'td'),
    'reconnaissance': ('armor', 'recon'),
    'formation appui feu': ('gun', 'art'),
    "formation d'appui feu": ('gun', 'art'),
    'formation anti-char': ('gun', 'at'),
    'formation anti aerienne': ('gun', 'aa'),
    'formation anti-aerienne': ('gun', 'aa'),
    'transports et tracteurs': ('transport', 'transport'),
    "tracteurs d'artillerie": ('transport', 'transport'),
    'transports blindes': ('transport', 'transport'),
    "support d'aviation": ('air', 'air'),
    'formation support aerien': ('air', 'air'),
}
# Multi-rôles validés hors OdB (déjà présents dans le builder V3.6x).
EXTRA_FORMATIONS = {('URSS', 'SU-76'): ['assault'], ('URSS', 'SU-76M'): ['assault']}

# Homonymes renommés selon l'armement (AUDIT DOUBLONS V3.60) : identifiant d'origine imposé.
FIXED_IDS = {
    ('Allemagne', 'Sd.Kfz. 250/10 (3.7 cm Pak 36)'): 'de-blindés-60',
    ('Allemagne', 'Sd.Kfz. 250/11 (2.8 cm sPzB 41)'): 'de-blindés-60-4',
    ('Allemagne', 'Sd.Kfz. 251/10 (3.7 cm Pak 36)'): 'de-blindés-66',
    ('Allemagne', 'Sd.Kfz. 251 HQ (2.8 cm sPzB 41)'): 'de-blindés-66-9',
    ('Allemagne', 'Beute M3 Half-track HQ (37 mm) (USA) **'): 'de-blindés-141-13',
    ('Allemagne', 'PzKpfw M4 748(a) 76 (M4A1(76) Sherman, USA) *'): 'de-blindés-139-27',
}
# Lignes supprimées ou fusionnées : l'ancien identifiant pointe vers la ligne conservée.
MERGED = {
    ('Allemagne', '10.5 cm leFH 18(Sf) auf GW 39H(f) – Hotchkiss'): '10.5 cm leFH 18(Sf) auf GW 39H(f) (Hotchkiss converti)',
    ('Allemagne', '7.5 cm PaK 40 (Sf) auf GW 39H(f) – Hotchkiss H39'): '7.5 cm PaK 40 (Sf) auf GW 39H(f) (Hotchkiss converti)',
    ('Allemagne', '3,7cm FK auf Renault UE (f) **'): '3.7 cm PaK 36 (Sf) auf Renault UE (f)',
    ('Allemagne', 'Panzerkampfwagen B2 740(f) – Char B1 bis ***'): 'Panzerkampfwagen B2 740(f) (Char B1 bis, France) ***',
    ('Allemagne', 'Flammwagen auf Pz.Kpfw. B2 (f) (B2 lance-flammes) **'): 'Flammwagen B2 (f) **',
    ('Allemagne', 'Radschlepper Ost (Porsche 175) **'): 'Radschlepper Ost (Škoda RSO / Porsche 175) **',
}


def air_category(subtype):
    s = norm(subtype)
    if 'reco' in s or s == 'maritime':
        return 'Reco'
    if 'bombardier' in s or 'torpill' in s:
        return 'Bombardier'
    if re.search(r'attaque|strike|anti-char', s):
        return 'Attaque'
    return 'Chasse'


# Références renommées dans les OdB V3.60 : on garde l'ancien identifiant.
RENAMED = {
    ('Allemagne', 'StuH 42 **'): 'StuH 42 (obusier d’assaut 10,5 cm) **',
    ('Allemagne', 'Sd.Kfz. 251/2'): 'Sd.Kfz. 251/2 (porte-mortier de 8 cm)',
    ('Allemagne', '15 cm Flak **'): '15 cm Flak (navy-manned, static) **',
}


def calibre_mm(t):
    t = str(t).replace(',', '.')
    m = re.search(r'(\d+(?:\.\d+)?)\s*cm\b', t)
    if m:
        return float(m.group(1)) * 10
    m = re.search(r'(\d+(?:\.\d+)?)\s*mm', t)
    return float(m.group(1)) if m else None


RESERVED = set(FIXED_IDS.values())

CORPS_MAP = {
    'Allemagne': {'grenadier': 'grenadier', 'grenadiers': 'grenadier', 'pzgrenadier': 'panzergrenadier', 'panzergrenadier': 'panzergrenadier',
                  'fallschirmjager': 'fallschirmjager', 'gebirgsjager': 'gebirgsjager'},
    'URSS': {"corps d'infanterie": 'infanterie', 'corps blinde': 'blinde', 'troupes aeroportees': 'aeroportees', 'fusiliers de montagne': 'montagne'},
    'Commonwealth': {"division d'infanterie": 'infanterie', 'division blindee': 'blinde', "compagnie d'infanterie": 'infanterie',
                     'compagnie blindee': 'blinde', 'division aeroportee': 'aeroportees', 'troupes de montagne': 'montagne'},
    'Pologne': {"division d'infanterie": 'infanterie', 'brigade blindee': 'blinde', 'brigade de cavalerie': 'cavalerie'},
}


def norm(s):
    s = str(s or '').replace('’', "'").replace(' ', ' ')
    s = unicodedata.normalize('NFD', s)
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    return re.sub(r'\s+', ' ', s).strip().lower()


def txt(v):
    if v is None:
        return ''
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    s = str(v).strip()
    return '' if s in ('None', '0') else s


def num(v):
    try:
        n = float(str(v).replace(',', '.'))
        return n if n > 0 else None
    except (TypeError, ValueError):
        return None


def slug(s):
    return re.sub(r'[^a-z0-9]+', '-', norm(s)).strip('-')


def split_list(v):
    out = []
    for part in re.split(r'[;,]', str(v or '')):
        p = part.strip()
        if p and p not in ('0', 'None', '-'):
            out.append(p)
    return out


def norm_group(g):
    g = g.strip()
    key = norm(g)
    fixes = {'detachee': 'Détachée', 'reserve': 'Réserve', 'heer': 'Heer', 'ss': 'SS', 'luftwaffe': 'Luftwaffe',
             'armee patriotique': 'Armée patriotique', 'garde sovietique': 'Garde soviétique'}
    return fixes.get(key, g)


def periods_from_text(t):
    t = norm(t)
    out = set()
    if re.search(r'pre.?war', t): out.add('Pre')
    if 'early' in t: out.add('Early')
    if 'mid' in t: out.add('Mid')
    if 'late' in t: out.add('Late')
    if 'weird' in t or 'post war' in t: out.add('Weird')
    return out


SUPPORT_PATTERNS = [
    ('genie', r'infanterie de genie'),
    ('engineerTank', r'char de genie'),
    ('light', r'char leger'),
    ('medium', r'char moyen'),
    ('heavy', r'char lourd'),
    ('assault', r"canon d'? ?assaut"),
    ('td', r'chasseur de char'),
    ('art', r'appui feu rapproche'),
    ('at', r'antichar|anti-char'),
    ('aa', r'anti ?-?aerien'),
    ('cav', r'cavalerie'),
    ('inf', r'infanterie'),
]


def parse_supports(raw):
    rules, seen = [], set()
    for label in re.split(r'[;/]|,(?=\s*support)', str(raw or ''), flags=re.I):
        n = norm(label)
        if 'support' not in n:
            continue
        requires = None
        if 'si option' in n:
            if 'reparation' in n: requires = 'Plateforme de réparation'
            elif 'munition' in n: requires = 'Transport de munitions'
        for kind, pat in SUPPORT_PATTERNS:
            if re.search(pat, n):
                key = (kind, requires)
                if key not in seen:
                    rules.append({'kind': kind, 'requires': requires})
                    seen.add(key)
                break
    return rules


def find_workbook(directory, key):
    for p in sorted(Path(directory).glob('*.xlsx')):
        if key in norm(p.name).replace(' ', '_') or (key == 'uk_ca' and 'commonwealth' in norm(p.name)):
            return p
    return None


def rows_of(ws):
    rows = list(ws.iter_rows(values_only=True))
    if not rows:
        return [], []
    return [str(x or '').strip() for x in rows[0]], rows[1:]


def import_nation(path, nation, code, legacy, used_ids, audit):
    wb = openpyxl.load_workbook(path, data_only=True)
    out = []
    for ws in wb.worksheets:
        head, rows = rows_of(ws)
        sheet_key = norm(ws.title)
        if not head or head[0] != 'Formation' or sheet_key not in SHEETS:
            continue
        kind, primary = SHEETS[sheet_key]
        col = {h: i for i, h in enumerate(head) if h}
        g = lambda r, name: r[col[name]] if name in col and col[name] < len(r) else None
        for i, r in enumerate(rows, 2):
            name = txt(r[1] if len(r) > 1 else None)
            if not name:
                continue
            traits = txt(g(r, 'Traits'))
            typ = txt(g(r, 'Type OdB'))
            config = txt(g(r, 'Configuration'))
            size = txt(g(r, 'Taille'))
            traction = txt(g(r, 'Mode de traction'))
            ent_kind, formations = kind, [primary]
            has_reco = bool(re.search(r'(^|[,;]\s*)reco(\s*[,;(]|\s*$)', traits, re.I))
            is_transport_like = bool(re.search(r'transport\s*\(', traits, re.I))
            if primary == 'recon':
                if is_transport_like:
                    ent_kind, formations = 'transport', ['transport']
                else:
                    wheels = re.search(r'roue|semi.?chenill', norm(config + ' ' + traction))
                    formations = ['reconMotor' if wheels else 'recon']
            if primary == 'light' and has_reco and re.search(r'chenill', norm(config)) and not re.search(r'semi', norm(config)):
                formations.append('recon')
            formations += EXTRA_FORMATIONS.get((nation, name), [])
            mounting = config or traction
            gun_class = ''
            m = re.search(r'canon\s+(leger|moyen|lourd)', norm(traits))
            if m:
                gun_class = {'leger': 'léger', 'moyen': 'moyen', 'lourd': 'lourd'}[m.group(1)]
            portable = re.search(r'mortier|mortar|mozdzierz|granatwerfer|grw', norm(typ + ' ' + name))
            # Vocabulaire Type OdB du 15/12/2026 : « Canon / Mortier / Roquette léger|moyen|lourd »
            # (pièces sans véhicule ; les automoteurs sont « Canon automoteur … »).
            m_typ = re.match(r'(canon|mortier|roquette)s?\s+(leger|moyen|lourd)\b', norm(typ))
            if m_typ and not gun_class:
                gun_class = {'leger': 'léger', 'moyen': 'moyen', 'lourd': 'lourd'}[m_typ.group(2)]
            towed_typ = bool(m_typ) and m_typ.group(1) in ('canon', 'mortier')
            if ent_kind == 'gun' and size in ('', '-') and ('tracte' in norm(typ) or towed_typ or (gun_class and not m_typ) or portable):
                mounting = 'tracté'
            if norm(mounting) == 'tracte':
                mounting = 'tracté'
            gun_class_estimated = False
            if mounting == 'tracté' and not gun_class:
                cal = calibre_mm(txt(g(r, 'Armement')) + ' ' + name)
                if cal:
                    gun_class = 'léger' if cal <= 60 else 'moyen' if cal <= 122 else 'lourd'
                    gun_class_estimated = True
                    audit['gunClassEstimated'].append([nation, name, cal, gun_class])
            tractor = ''
            m = re.search(r'tracteur\s*(leger|moyen|lourd)', norm(traits))
            if m:
                tractor = {'leger': 'léger', 'moyen': 'moyen', 'lourd': 'lourd'}[m.group(1)]
            elif re.search(r'tracteur\s*\(armes? transportables?\)', norm(traits)):
                tractor = 'transportable'
            groups = {p: [norm_group(x) for x in split_list(g(r, GROUP_COLS[p]))] for p in PERIODS}
            has_groups = any(groups[p] for p in PERIODS)
            period_text = txt(g(r, 'Période'))
            ptext = periods_from_text(period_text)
            costs = {}
            for p in PERIODS:
                c = num(g(r, BUDGET_COLS[p]))
                ok = c is not None and (bool(groups[p]) if has_groups else (p in ptext or not ptext))
                costs[p] = c if ok else None
                if c is not None and has_groups and not groups[p] and p in ptext and p != 'Weird':
                    audit['groupMissingInPeriod'].append([nation, ws.title, i, name, p])
                if c is not None and groups[p] and p not in ptext and p != 'Weird':
                    audit['groupOutsidePeriodText'].append([nation, ws.title, i, name, p, ', '.join(groups[p])])
            # Commonwealth (V4.4, demande du 15/12/2026) : les chars disponibles en 1945 le restent en 1946
            # (Weird War) pour les mêmes groupes. Budget Weird manquant = indice de période V3.60
            # (introduction ×1,2 ; +1 et +2 périodes ×1 ; au-delà obsolète ×0,6 ; arrondi supérieur).
            if nation == 'Commonwealth' and primary in ('light', 'medium', 'heavy') and costs['Late'] is not None:
                before = list(groups['Weird'])
                groups['Weird'] = before + [x for x in groups['Late'] if x not in before]
                w = num(g(r, BUDGET_COLS['Weird']))
                computed = False
                if w is None:
                    base_c = num(g(r, 'Budget base V3.5')) or costs['Late']
                    i0 = next(k for k, p in enumerate(PERIODS[:4]) if costs[p] is not None)
                    coef = 1 if (4 - i0) <= 2 else 0.6
                    w = float(-(-base_c * coef // 1)); computed = True
                costs['Weird'] = w
                if groups['Weird'] != before or computed:
                    audit['ukWeirdTanks'].append([ws.title, name, w, 'calculé' if computed else 'OdB', ', '.join(groups['Weird'])])
            affect = txt(g(r, 'Affectation de formation'))
            corps = []
            # « Détachée » dans l'affectation : la référence peut rejoindre toute compagnie.
            for a in ([] if 'detachee' in norm(affect) else split_list(affect)):
                v = CORPS_MAP.get(nation, {}).get(norm(a))
                if v and v not in corps:
                    corps.append(v)
            support_raw = txt(r[6] if len(r) > 6 else '')
            theater = txt(g(r, 'Théâtre'))
            if 'verifier' in norm(theater):
                audit['theaterToCheck'].append([nation, ws.title, i, name])
                theater = ''  # « À vérifier » : ouvert sur tous les fronts, signalé sur la fiche
            rarity = len(re.search(r'(\**)\s*$', name).group(1))
            # Identifiant : réutiliser celui du catalogue précédent si possible.
            ident = FIXED_IDS.get((nation, name))
            if not ident and txt(g(r, 'Feuille source')) == 'SOURCE AVIATION' and txt(g(r, 'Ligne source')):
                cand = f"de-aviation-{txt(g(r, 'Ligne source'))}"
                ident = cand if cand in legacy.get('__all__', set()) and cand not in used_ids else None
            legacy_name = RENAMED.get((nation, name), name)
            for key in ((nation, norm(legacy_name), norm(ws.title)), (nation, norm(legacy_name), None)):
                if ident:
                    break
                for cand in legacy.get(key, []):
                    if cand not in used_ids and cand not in RESERVED:
                        ident = cand
                        break
                if ident:
                    break
            if ident:
                audit['reusedIds'] += 1
            else:
                ident = f'{code}-{slug(ws.title)}-{i}'
                n = 2
                while ident in used_ids:
                    ident = f'{code}-{slug(ws.title)}-{i}-{n}'; n += 1
                audit['newEntries'].append([nation, ws.title, i, name])
            used_ids.add(ident)
            armor_role = primary if ent_kind == 'armor' and primary in ('light', 'medium', 'heavy', 'assault', 'td') else (
                'light' if 'recon' in formations and ent_kind == 'armor' else 'other' if ent_kind == 'armor' else '')
            base = num(g(r, 'Budget base V3.5'))
            out.append({
                'id': ident, 'nation': nation, 'name': name, 'kind': ent_kind,
                'formations': formations, 'roleKey': formations[0], 'armorRole': armor_role,
                'source': ws.title, 'sourceRow': i,
                'sourceSheet': txt(g(r, 'Feuille source')), 'originalSourceRow': txt(g(r, 'Ligne source')),
                'type': typ, 'subtype': txt(g(r, 'Sous-type de formation')), 'role': txt(g(r, 'Rôle')) or typ,
                'supportFormations': support_raw, 'supportRules': parse_supports(support_raw),
                'traction': traction, 'size': size, 'weight': size, 'mounting': mounting,
                'gunClass': gun_class, 'gunClassEstimated': gun_class_estimated, 'tractorClass': tractor,
                'transportable': bool(re.search(r'(^|[,;]\s*)transportable', traits, re.I)),
                'speed': txt(g(r, 'Vitesse')), 'armor': txt(g(r, 'Blindage')), 'weapon': txt(g(r, 'Armement')),
                'convertedGun': txt(g(r, 'Canon converti')), 'gunAC': txt(g(r, 'AC')), 'firepower': txt(g(r, 'Puissance de feu')),
                'constant': txt(g(r, 'Équipement constant')), 'additional': txt(g(r, 'Équipement additionnel')),
                'traits': traits, 'periodText': period_text, 'theater': theater,
                'costs': {p: costs[p] for p in PERIODS}, 'weirdWarCost': costs['Weird'],
                'preWarCost': costs['Pre'], 'baseCost': base,
                'groupByPeriod': groups if has_groups else None,
                'formationRestrictions': affect, 'corpsRestrictions': corps,
                'rarity': rarity, 'recon': has_reco,
                'notes': txt(g(r, 'Hypothèses / contrôles V3')) + (' ; théâtre à vérifier dans l’OdB' if not theater and txt(g(r, 'Théâtre')) else ''),
                **({'airCategory': air_category(txt(g(r, 'Sous-type de formation'))), 'mounting': 'Avion'} if ent_kind == 'air' else {}),
                'budgetSource': f'{Path(path).name} · Budget V3.60',
            })
    return out


# ------------------------------------------------------------ aviation allemande
# Barème « AVIATION » du Budget détaillé V3.60 — même calcul que l'OdB URSS V11 (vérifié) :
#   10 (base avion) + 3 pts/D6, 5/D8, 7/D10 (toutes PdF, défensives comprises) + coût AC + traits,
#   puis indice de période : introduction ×1,2 ; effective ×1 ; effective+1 ×1 ; obsolète ×0,6 (arrondi supérieur).
AIR_AC = {0: 0, 1: 5, 2: 10, 3: 10, 4: 15, 5: 15, 6: 20, 7: 25}
AIR_TRAITS = [(r'vuln', -5), (r'full mmg', -5), (r'resistant', 10), (r'duelliste', 5), (r'reco', 20),
              (r'chasseur de nuit|combat (de )?nuit', 5), (r'jet', 10)]
PERIOD_ORDER = ['Early', 'Mid', 'Late', 'Weird']


def air_base_cost(pdf, ac, traits):
    dice = 0
    for n, d in re.findall(r'(\d+)\s*[dD]\s*(6|8|10)', str(pdf or '')):
        dice += int(n) * {'6': 3, '8': 5, '10': 7}[d]
    acs = [int(a) for a in re.findall(r'\d+', str(ac or '0'))] or [0]
    acv = AIR_AC.get(min(max(acs), 7), 25)
    t = norm(traits)
    tr = sum(v for pat, v in AIR_TRAITS if re.search(pat, t))
    return 10 + dice + acv + tr, dice, acv, tr


def import_german_air(path, legacy, used_ids, audit):
    wb = openpyxl.load_workbook(path, data_only=True)
    if 'SOURCE AVIATION' not in wb.sheetnames:
        return []
    head, rows = rows_of(wb['SOURCE AVIATION'])
    col = {h: i for i, h in enumerate(head) if h}
    out, seen = [], collections.Counter()
    for i, r in enumerate(rows, 2):
        g = lambda name: r[col[name]] if name in col else None
        nom = txt(g('Nom'))
        if not nom:
            continue
        typ = txt(g('Type'))
        traits = txt(g('Traits'))
        bad_traits = traits.startswith('#')
        if bad_traits:
            traits = ''
        base, dice, acv, tr = air_base_cost(g('Dégâts'), g('AC'), traits)
        intro = periods_from_text(txt(g('Rôle')))
        start = PERIOD_ORDER.index(next(iter(intro))) if intro else 0
        costs, groups = {}, {}
        allowed = [norm_group(x) for x in split_list(g('Groupes autorisés'))] or ['Heer', 'SS', 'Luftwaffe', 'Réserve']
        for k, p in enumerate(PERIOD_ORDER):
            d = k - start
            if d < 0:
                costs[p], groups[p] = None, []
                continue
            coef = 1.2 if d == 0 else 1 if d <= 2 else 0.6
            costs[p] = float(-(-base * coef // 1))  # arrondi supérieur
            # Introduction + période suivante : groupes de l'OdB ; ensuite matériel ancien -> Réserve.
            groups[p] = (allowed if d <= 1 else ['Réserve']) + ['Détachée']
        bombs = [txt(g(c)) for c in ('Bombes 1', 'Bombes 2', 'Bombes 3', 'Roquettes 1', 'Roquettes 2')]
        bombs = [b for b in bombs if b and b != '-']
        cat = {'Chasseur': 'Chasse', 'Chasseur de nuit': 'Chasse', 'Attaque': 'Attaque', 'Bombardier': 'Bombardier',
               'Torpilleur': 'Bombardier', 'Reco': 'Reco'}.get(typ) or ('Bombardier' if bombs else 'Chasse')
        seen[nom] += 1
        name = nom if seen[nom] == 1 and sum(1 for x in rows if txt(x[0]) == nom) == 1 else f'{nom} — {typ}' + (f' ({bombs[0]})' if bombs else '')
        n = 2
        while any(o['name'] == name for o in out):
            name = f'{nom} — {typ} ({n})'; n += 1
        theater = txt(g('Affectation / théâtre'))
        if not theater or 'verifier' in norm(theater):
            theater = txt(g('Période'))
        ident = f'de-aviation-{i}'
        used_ids.add(ident)
        note = f'Budget aviation calculé (barème V3.60) : base 10 + PdF {dice} + AC {acv} + traits {tr} = {int(base)} ; périodes automatiques, obsolescence à confirmer'
        if bad_traits:
            note += ' ; traits illisibles dans l’OdB (#NAME?) — à vérifier'
        audit['germanAir'].append([name, int(base), costs['Early'], costs['Mid'], costs['Late']])
        out.append({
            'id': ident, 'nation': 'Allemagne', 'name': name, 'kind': 'air', 'formations': ['air'], 'roleKey': 'air',
            'armorRole': '', 'airCategory': cat, 'source': 'SOURCE AVIATION', 'sourceRow': i,
            'sourceSheet': 'SOURCE AVIATION', 'originalSourceRow': i, 'type': typ, 'subtype': cat, 'role': typ,
            'supportFormations': '', 'supportRules': [], 'traction': '', 'size': '', 'weight': '', 'mounting': 'Avion',
            'gunClass': '', 'gunClassEstimated': False, 'tractorClass': '', 'transportable': False,
            'speed': '', 'armor': '', 'weapon': txt(g('Armement')), 'convertedGun': '', 'gunAC': txt(g('AC')),
            'firepower': txt(g('Dégâts')), 'constant': txt(g('Équipements')), 'additional': ', '.join(bombs),
            'traits': traits, 'periodText': txt(g('Rôle')) + ' (' + txt(g('Introduction (année / mois)')) + ')',
            'theater': theater, 'costs': {p: costs[p] for p in ('Early', 'Mid', 'Late')}, 'weirdWarCost': costs['Weird'],
            'preWarCost': None, 'baseCost': float(base), 'groupByPeriod': groups,
            'formationRestrictions': 'Détachée', 'corpsRestrictions': [], 'rarity': len(re.search(r'(\**)\s*$', nom).group(1)),
            'recon': bool(re.search(r'reco', norm(traits))), 'notes': note,
            'budgetSource': f'{Path(path).name} · SOURCE AVIATION · barème AVIATION V3.60',
        })
    return out


# --------------------------------------------------------------------- barèmes
def sheet_pairs(wb, title, start=2):
    ws = wb[title]
    out = collections.OrderedDict()
    for r in list(ws.iter_rows(values_only=True))[start - 1:]:
        if r and r[0] not in (None, '') and len(r) > 1:
            out[str(r[0]).strip()] = r[1]
    return out


def as_num(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def build_baremes(budget_path, legacy):
    B = json.loads(json.dumps(legacy))  # copie : conserve les clés historiques utilisées par le code
    changes = []
    if not budget_path:
        return B, ['Budget détaillé introuvable : barèmes conservés']
    wb = openpyxl.load_workbook(budget_path, data_only=True)

    def setv(table, key, value, why='V3.60'):
        value = as_num(value) if not isinstance(value, (int, float)) else float(value)
        if value is None:
            return
        old = B.setdefault(table, {}).get(key)
        if old != value:
            changes.append(f'{table}.{key} : {old} -> {value} ({why})')
        B[table][key] = value

    inf = sheet_pairs(wb, 'INFANTERIE')
    for k in ['Servants / équipe légère', 'Milice', 'Réserve', 'Ligne', 'Lourde', 'Assaut', 'PM / automatiques']:
        setv('inf', k, inf.get(k))
    setv('inf', 'Commandement', inf.get('Unité de Commandement'))
    setv('inf', 'Commissaire politique', inf.get('Commissaire Politique'))
    cav = sheet_pairs(wb, 'CAVALERIE')
    for k in ['Servants / équipe légère', 'Milice', 'Réserve', 'Ligne', 'Lourde', 'Assaut', 'PM / automatiques', 'Commandement']:
        setv('cav', k, cav.get(k))
    setv('cav', 'Comissaire Politique', cav.get('Comissaire Politique'))
    for k, v in sheet_pairs(wb, 'TRAIT EQUIPEMENT INFANTERIE').items():
        setv('infOptions', k, v)
    for k, v in sheet_pairs(wb, 'TRAIT EQUIPEMENT CAVALERIE').items():
        setv('cavOptions', k, v)
    sup = sheet_pairs(wb, 'SUPPORTS')
    for k in ['MMG', 'HMG', 'Fusil antichar', 'Fusil ATR lourd', 'Lance-flammes', 'Mortier léger', 'Mortier moyen',
              'Observateur supplémentaire', 'Sniper', 'Goliath (Allemagne)', 'Borgward IV (Allemagne)', 'Grippée', 'Viseur IR', 'Anti-aérien']:
        setv('support', k, sup.get(k))
    # « Panzerschreck / PIAT : 5 + budget AC » — l'AC n'est pas fournie par le Budget détaillé.
    # AC d'après les feuilles de référence (Armes antichars) : Pzschreck 43-45 AC 8,
    # Bazooka 43 AC 6, Bazooka 44-45 / PIAT AC 7.
    B['antitankWeapons'] = {'Panzerschreck': {'base': 5, 'ac': 8}, 'PIAT': {'base': 5, 'ac': 7},
                            'Bazooka': {'base': 5, 'ac': 6, 'acByYear': {'1944': 7}}}
    B['canonAC'] = {str(int(k)): as_num(v) for k, v in sheet_pairs(wb, 'CANON AC').items() if as_num(k) is not None}
    veh = sheet_pairs(wb, 'TRAITS EQUIPEMENTS VEHICULES')
    for k, v in veh.items():
        if as_num(v) is not None:
            setv('vehicleOptions', k.strip(), v)
    # Clés historiques du builder alignées sur le Budget V3.60.
    alias = {'Reconnaissance': 'Reco', 'MG antiaérienne': 'MG AA', 'HMG antiaérienne': 'HMG AA', ' HMG AA': 'HMG AA',
             'Plateforme de réparation': 'Plateforme de Réparation', 'Plateforme réparation': 'Plateforme de Réparation',
             'Plateforme Tir': 'Plateforme de Tir', 'Double conduite': 'Conduite double', 'Équipement génie': 'Equipement de génie',
             'Schürzen': 'Schürzen caisse latérale', 'Blindage improvisé': 'Blindage improvisé caisse frontale',
             '/ MG coaxiale': 'MG coaxiale', '/ MG caisse': 'MG caisse', '/ MG antiaérienne': 'MG AA', '/ MG Tourelle': 'MG Tourelle',
             '/ HMG coaxiale': 'HMG coaxiale', '/ HMG caisse': 'HMG caisse', '/ HMG antiaérienne': 'HMG AA', '/ HMG Tourelle': 'HMG Tourelle'}
    for old, new in alias.items():
        if new in B['vehicleOptions']:
            setv('vehicleOptions', old, B['vehicleOptions'][new], 'alias ' + new)
    gun = sheet_pairs(wb, 'TRAITS EQUIPEMENTS Canon.Mo.Ro')
    multipliers = {}
    in_index = False
    for k, v in gun.items():
        if k.startswith('Indice'):
            in_index = True
            continue
        if in_index:
            multipliers[k] = as_num(v)
        elif as_num(v) is not None:
            setv('gunOptions', k.strip(), v)
    for k in ('Canon', 'Mortier', 'Roquette'):
        B['gunOptions'].pop(k, None)
    B['gunIndex'] = multipliers
    B['gunOptions']['Chenille adaptée'] = B['gunOptions'].get('Chenilles adaptées', 15.0)
    em = list(wb['EXPERIENCE & MORAL'].iter_rows(values_only=True))
    for r in em[1:5]:
        if r[0]:
            name = str(r[0]).strip()
            vals = [as_num(x) for x in r[1:4]]
            if B['experience'].get(name) != vals:
                changes.append(f'experience.{name} : {B["experience"].get(name)} -> {vals}')
            B['experience'][name] = vals
    labels, values = em[7], em[8]
    for k, v in zip(labels[1:], values[1:]):
        if k:
            setv('morale', str(k).strip(), v)
    # Munitions (Budget V3.60, feuille MUNITIONS) : [si constante, si optionnelle].
    if 'MUNITIONS' in wb.sheetnames:
        ammo = {}
        for r in list(wb['MUNITIONS'].iter_rows(values_only=True))[1:]:
            if r and r[0]:
                ammo[str(r[0]).strip()] = [as_num(r[1]), as_num(r[2]) if len(r) > 2 else None]
        B['ammo'] = ammo
        if ammo.get('Roquettes Tulip', [None, None])[1] is not None:
            setv('vehicleOptions', 'Roquettes Tulip', ammo['Roquettes Tulip'][1], 'MUNITIONS (optionnelle)')
    fc = sheet_pairs(wb, 'FIRECRACKER')
    for k, v in fc.items():
        m = re.search(r'\((\d\+)\)', k)
        setv('firecracker', m.group(1) if m else k, v)
    for k, v in sheet_pairs(wb, 'TRANSPORT').items():
        if as_num(k) is not None:
            setv('transport', str(int(as_num(k))), v)
    per = list(wb['BUDGET Période'].iter_rows(values_only=True))
    def coef(x):
        return as_num(str(x).replace('*', '').replace(',', '.'))
    B['period'] = {'intro': coef(per[1][1]), 'effective': coef(per[1][2]), 'effectivePlusOne': coef(per[1][3]), 'obsolete': coef(per[1][4])}
    for k, v in sheet_pairs(wb, 'Feuil1').items():
        if as_num(v) is not None:
            setv('fortifications', k, v)
    motos = sheet_pairs(wb, 'Feuil2')
    B['universalTransport'] = {'Motos': as_num(motos.get('Motos')), 'standard': as_num(motos.get('Side Car')),
                               'mmg': as_num(motos.get('MMG sidecar')), 'hmg': as_num(motos.get('HMG side car'))}
    return B, changes


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--odb-dir', required=True)
    ap.add_argument('--legacy', help='JSON {catalogue, baremes, doctrines} du builder précédent')
    ap.add_argument('--out', default='data.js')
    ap.add_argument('--audit', default='audits/AUDIT_IMPORT_V360.json')
    a = ap.parse_args()
    legacy = json.load(open(a.legacy, encoding='utf-8')) if a.legacy else {'catalogue': [], 'baremes': {}, 'doctrines': []}
    legacy_ids = collections.defaultdict(list)
    legacy_ids['__all__'] = {x['id'] for x in legacy['catalogue']}
    for x in legacy['catalogue']:
        legacy_ids[(x['nation'], norm(x['name']), norm(x.get('source')))].append(x['id'])
        legacy_ids[(x['nation'], norm(x['name']), None)].append(x['id'])
    audit = {'generated': datetime.date.today().isoformat(), 'sources': {}, 'counts': {}, 'reusedIds': 0,
             'newEntries': [], 'removedLegacy': [], 'gunClassEstimated': [], 'germanAir': [], 'ukWeirdTanks': [], 'theaterToCheck': [], 'groupMissingInPeriod': [], 'groupOutsidePeriodText': []}
    catalogue, used = [], set()
    for nation, code, key in NATIONS:
        p = find_workbook(a.odb_dir, key)
        if not p:
            print('ATTENTION : OdB introuvable pour', nation, file=sys.stderr)
            continue
        items = import_nation(p, nation, code, legacy_ids, used, audit)
        if nation == 'Allemagne' and not any(x['kind'] == 'air' for x in items):
            items += import_german_air(p, legacy_ids, used, audit)  # OdB antérieurs à la feuille « Formation Support aérien »
        audit['sources'][nation] = p.name
        audit['counts'][nation] = len(items)
        catalogue += items
    kept = {x['id'] for x in catalogue}
    by_name = {(x['nation'], norm(x['name'])): x['id'] for x in catalogue}
    aliases = {}
    for x in legacy['catalogue']:
        if x['id'] in kept or x.get('universal'):
            continue
        target = MERGED.get((x['nation'], x['name']), x['name'])
        nid = by_name.get((x['nation'], norm(target)))
        if nid:
            aliases[x['id']] = nid
    # Conserver les redirections des imports précédents (chaînes résolues vers l'identifiant actuel).
    kept_ids = {x['id'] for x in catalogue}
    for old, new in (legacy.get('idAliases') or {}).items():
        while new in aliases and new not in kept_ids:
            new = aliases[new]
        if old not in kept_ids and old not in aliases:
            aliases[old] = new
    audit['idAliases'] = aliases
    audit['removedLegacy'] = [[x['nation'], x['name'], x.get('source')] for x in legacy['catalogue'] if x['id'] not in kept]
    baremes, changes = build_baremes(find_workbook(a.odb_dir, 'budget_detaille'), legacy.get('baremes') or {})
    audit['baremeChanges'] = changes
    meta = {'version': 'V3.60', 'generated': audit['generated'], 'sources': audit['sources'], 'counts': audit['counts']}
    payload = {'meta': meta, 'idAliases': aliases, 'catalogue': catalogue, 'baremes': baremes, 'doctrines': legacy.get('doctrines') or []}
    body = json.dumps(payload, ensure_ascii=False, separators=(',', ':'))
    Path(a.out).write_text('/* Généré par tools/import_odb.py — ne pas modifier à la main. */\nwindow.IRON_TIDE_DATA=' + body + ';\n', encoding='utf-8')
    Path(a.audit).write_text(json.dumps(audit, ensure_ascii=False, indent=1), encoding='utf-8')
    print(json.dumps({k: (len(v) if isinstance(v, list) else v) for k, v in audit.items() if k != 'baremeChanges'}, ensure_ascii=False))
    print('\n'.join(changes))


if __name__ == '__main__':
    main()
