
import json
p='engine.js'
s=open(p).read()
old='''      if (bonusRes && bonusRes.total > 0 && bonusRes.ok) {
        bonusOk = rules.evolutionRules.bonusRequiresBase ? baseMetAny : true;
      }'''
new='''      if (bonusRes && bonusRes.total > 0 && bonusRes.ok) {
        if (!rules.evolutionRules.bonusRequiresBase) bonusOk = true;
        else {
          // the backbone condition is care mistakes: the bonus route only opens if the
          // entry's care-mistake condition is met (or the entry has none)
          var sets = entry.anyOf && entry.anyOf.length ? entry.anyOf : [{}];
          var withCM = sets.filter(function (st) { return st.careMistakes; });
          bonusOk = withCM.length ? withCM.some(function (st) { return inRange(m.careMistakes, st.careMistakes); }) : baseOk;
        }
      }'''
assert old in s
s=s.replace(old,new)
open(p,'w').write(s)
p='rules.json'
r=json.load(open(p))
for e in r['evolutions']:
    if e['from'] in ['greymon','devimon','airdramon','tyrannomon','meramon','seadramon','numemon','kabuterimon','angemon','birdramon','garurumon','frigimon','whamon','vegiemon'] and e.get('kind')!='dna':
        e.pop('bonus',None)
        e['anyOf']=[{'battles':[15,None],'winScore':[9,None],'bond':[40,None]}]
json.dump(r,open(p,'w'),indent=2)
print('ok')
