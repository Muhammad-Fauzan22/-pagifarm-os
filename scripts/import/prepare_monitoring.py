"""Offline dry run for PagiFarm's original historical monitoring workbook.
Requires openpyxl. Output stays private, never commit JSON or source workbook.
"""
import argparse
from collections import Counter, defaultdict
from datetime import datetime
import hashlib
import json
import math
from pathlib import Path
import re

SHEETS = ('AGUSTUS', 'SEPTEMBER', 'OKTOBER ')
AREAS = {f'{z}{i}' for z,n in [('A',8),('B',11),('C',9),('D',9),('E',11),('F',6)] for i in range(1,n+1)}
NUMERIC = {6: ('ppm', 0, 100000), 7: ('ph', 0, 14), 8: ('abMixMl', 0, 1000000), 9: ('ppmAfter', 0, 100000), 10: ('phAfter', 0, 14)}

def strval(v):
    return '' if v is None else str(v).strip()

def number(v, lower, upper):
    if v is None or strval(v) == '':
        return None
    if isinstance(v, bool) or not isinstance(v, (str, int, float)):
        raise ValueError('invalid')
    if isinstance(v, str) and not re.fullmatch(r'[+-]?\d+(?:[.,]\d+)?', v.strip()):
        raise ValueError('invalid')
    x = float(str(v).replace(',', '.'))
    if not math.isfinite(x) or not lower <= x <= upper:
        raise ValueError('range')
    return x

def main():
    import openpyxl
    p = argparse.ArgumentParser()
    p.add_argument('workbook', type=Path)
    p.add_argument('output', type=Path)
    args = p.parse_args()
    sha = hashlib.sha256(args.workbook.read_bytes()).hexdigest()
    book = openpyxl.load_workbook(args.workbook, data_only=True)
    results, groups = [], defaultdict(list)
    counts = Counter()
    for sheet in SHEETS:
        for rownum, row in enumerate(book[sheet].iter_rows(min_row=2,max_col=16,values_only=True),2):
            if not isinstance(row[1], datetime):
                continue
            ref = dict(fileSha=sha,sheet=sheet,row=rownum)
            day = row[1].date().isoformat()
            area = strval(row[2]).upper()
            result = dict(source=ref,date=day,areaCode=area)
            results.append(result)
            if strval(row[0]).upper() != 'MEJA' or area not in AREAS:
                result['status'] = 'unknown_area'
                continue
            # PIC and sanitation alone are not sufficient to infer an inspection.
            if not any(strval(x) for x in row[6:13]) and not (sheet != 'OKTOBER ' and strval(row[13])):
                result['status'] = 'empty_observation'
                continue
            try:
                n = {name:number(row[col], lo, hi) for col,(name,lo,hi) in NUMERIC.items()}
            except ValueError:
                result['status'] = 'invalid_numeric'
                groups[(day,area)].append(result)
                continue
            condition = strval(row[11]); pest = strval(row[12]); notes = strval(row[13]) if sheet != 'OKTOBER ' else ''
            if row[11] is not None and not isinstance(row[11], str):
                result['status'] = 'invalid_condition'
                groups[(day,area)].append(result)
                continue
            # Never infer an employee, timestamp, or shift from a row without them.
            hist = {**ref, 'crop': strval(row[3]), 'plantConditionRaw': condition,
                    'abMixMl': n['abMixMl'], 'ppmAfter': n['ppmAfter'], 'phAfter': n['phAfter']}
            rec = dict(id='excel-mon-'+hashlib.sha256(f'{sha}|{sheet}|{rownum}'.encode()).hexdigest()[:32],
                inspectionDate=day, inspectionTime='', shift='TIDAK_TERCATAT', areaId='area-'+area.lower(), employeeId='',
                ph=n['ph'], ppm=n['ppm'], ec=None, waterTempC=None, ambientTempC=None, humidityPct=None, waterLevel=None,
                pumpCondition='TIDAK_TERCATAT', waterCirculation='TIDAK_TERCATAT', gullyCleanliness='TIDAK_TERCATAT',
                areaCleanliness='TIDAK_TERCATAT', plantCondition='SEHAT' if condition.casefold()=='sehat' else 'TIDAK_TERCATAT',
                notes=notes, pestObservation=pest, historicalSource=hist, syncStatus='SYNCED')
            # Same day/area with different inputs could be a revision or repeat inspection.
            # Compare all observed source fields, including raw operator and notes, excluding formula age and provenance.
            identity = [strval(row[3]),strval(row[4]),n,condition,pest,notes,
                        strval(row[13] if sheet=='OKTOBER ' else row[14]),strval(row[15])]
            result.update(status='candidate',record=rec,fingerprint=hashlib.sha256(json.dumps(identity,ensure_ascii=False,sort_keys=True).encode()).hexdigest())
            groups[(day,area)].append(result)
    for group in groups.values():
        candidates=[r for r in group if r['status']=='candidate']
        if len(group)>1 and (len(candidates)!=len(group) or len({r['fingerprint'] for r in candidates})>1):
            for r in candidates: r['status']='conflicting_observation'
        elif len(candidates)>1:
            for r in candidates[1:]: r['status']='duplicate_exact'
    for r in results:
        counts[r['status']]+=1
        if r['status']!='candidate': r.pop('record',None)
        r.pop('fingerprint',None)
    accepted=[r for r in results if r['status']=='candidate']
    report=dict(fileSha=sha,sourceDatedRows=len(results),statuses=dict(counts),
       acceptedDateStart=min(r['date'] for r in accepted),acceptedDateEnd=max(r['date'] for r in accepted),
       acceptedAreas=len({r['areaCode'] for r in accepted}),
       acceptedPhCount=sum(r['record']['ph'] is not None for r in accepted),
       acceptedPpmCount=sum(r['record']['ppm'] is not None for r in accepted))
    args.output.write_text(json.dumps({'report':report,'rows':results},ensure_ascii=False,separators=(',',':')))
    print(json.dumps(report,indent=2))

if __name__=='__main__':
    main()
