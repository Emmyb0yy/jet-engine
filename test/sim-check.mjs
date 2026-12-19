// Checks the engine numbers without a browser:  node test/sim-check.mjs
import { createEngine, targets, thrustLbf, FACTS, speedLabel } from '../js/sim.js';
let fails = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) fails++; };

const e = createEngine({ throttle: 0 });
ok(Math.abs(e.st.n1 - 21) < 0.01 && Math.abs(e.st.n2 - 59) < 0.01, `idle starts at N1 ${e.st.n1}%, N2 ${e.st.n2}% (modelled)`);
e.setThrottle(1);
let t = 0, t90 = null;
while (t < 15) { e.step(1 / 60); t += 1 / 60; if (t90 === null && e.st.n1 >= 90) t90 = t; }
ok(Math.abs(e.n1Rpm() - FACTS.n1Max) < 15, `takeoff N1 ${e.n1Rpm().toFixed(0)} rpm (published 5,175)`);
ok(Math.abs(e.n2Rpm() - FACTS.n2Max) < 40, `takeoff N2 ${e.n2Rpm().toFixed(0)} rpm (published 14,460)`);
ok(t90 > 3 && t90 < 9, `idle to 90% N1 in ${t90.toFixed(1)} s (modelled spool lag)`);
ok(Math.abs(e.thrust() - 27300) < 300, `full thrust ${e.thrust().toFixed(0)} lbf (top published rating 27,300)`);
const tip = e.tipSpeed();
ok(tip > 400 && tip < 440, `fan tip speed ${tip.toFixed(0)} m/s from 61 in at 5,175 rpm, above 340 m/s`);
// slow motion changes only the picture
const a = createEngine({ throttle: 1, slow: 200 });
const b = createEngine({ throttle: 1, slow: 1 });
for (let i = 0; i < 60; i++) { a.step(1 / 60); b.step(1 / 60); }
ok(Math.abs(a.st.n1 - b.st.n1) < 1e-9, 'slow motion leaves the spool speeds alone');
ok(Math.abs(b.st.a1 / a.st.a1 - 200) < 1, `1/200 turns the fan 200 times slower on screen (${(b.st.a1 / a.st.a1).toFixed(1)}x)`);
ok(a.shownRpm() > 25 && a.shownRpm() < 26.5, `shown fan speed at 1/200: ${a.shownRpm().toFixed(1)} rpm`);
// pause freezes the picture
a.st.playing = false; const a1 = a.st.a1; a.step(0.5);
ok(a.st.a1 === a1, 'pause freezes the rotors');
ok(speedLabel(1) === 'REAL SPEED' && speedLabel(200) === 'SHOWN AT 1/200 SPEED', 'speed chip text');
// throttle back
e.setThrottle(0); for (let i = 0; i < 60 * 10; i++) e.step(1 / 60);
ok(e.st.n1 < 23, `back to idle: N1 ${e.st.n1.toFixed(1)}%`);
ok(targets(0.5).n1 > 55 && targets(0.5).n1 < 65, 'half throttle asks for about 60% N1');
ok(thrustLbf(21) < 2000, 'idle thrust is small');
console.log(fails ? `${fails} check(s) failed` : 'all checks pass');
process.exit(fails ? 1 : 0);
