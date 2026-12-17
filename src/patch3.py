
p='engine.js'
s=open(p).read()
anchor='''    function act(name, payload) {
      if (!actions[name]) return result(false, "Unknown action: " + name);
      return actions[name](payload);
    }'''
new='''    function refreshDangers() {
      if (!state || !state.alive) return;
      var death = rules.death, d = state.danger;
      if (state.hunger > 0) state.emptyHungerMinutes = 0;
      if (state.strength > 0) state.emptyStrengthMinutes = 0;
      var checks = {
        hunger: state.hunger === 0 && state.emptyHungerMinutes >= death.emptyHeartsHours * 60,
        strength: state.strength === 0 && state.emptyStrengthMinutes >= death.emptyHeartsHours * 60,
        injured: state.injured && state.injuredMinutes >= death.injuredHours * 60,
        sick: state.sickCount >= death.sickCountLimit
      };
      Object.keys(checks).forEach(function (k) { if (!checks[k] && d[k] != null) { delete d[k]; log("Recovered from danger."); emit("recovered", { key: k }); } });
    }
    function act(name, payload) {
      if (!actions[name]) return result(false, "Unknown action: " + name);
      var r = actions[name](payload);
      refreshDangers();
      return r;
    }'''
assert anchor in s
s=s.replace(anchor,new)
open(p,'w').write(s)
print("ok")
