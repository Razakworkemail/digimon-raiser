
p='engine.js'
s=open(p).read()
old='''        if (state.strength < max) state.strength = Math.min(max, state.strength + rules.care.vitaminStrength);\n        if (state.call && state.call.type === "strength") { addBond(rules.bond.feedOnTime); clearCall("strength"); }\n        state.vitaminOverdose++;'''
new='''        var wasFull = state.strength >= max;\n        if (state.strength < max) state.strength = Math.min(max, state.strength + rules.care.vitaminStrength);\n        if (state.call && state.call.type === "strength") { addBond(rules.bond.feedOnTime); clearCall("strength"); }\n        if (wasFull) state.vitaminOverdose++;'''
assert old in s
s=s.replace(old,new)
open(p,'w').write(s)
print("patched")
