// The engine's numbers. Pure functions and one small state object, shared by
// the page, the video renderer and the check script. No DOM, no three.js.
//
// Published figures (CFM56-7B, see README for sources):
//   N1 (fan and low-pressure spool) 100% = 5,175 rpm
//   N2 (core, high-pressure spool)  100% = 14,460 rpm
//   61 in fan, 24 blades, 3 booster stages, 9 HP compressor stages,
//   single annular combustor, 1 HP turbine stage, 4 LP turbine stages,
//   bypass ratio 5.1 to 5.5, overall pressure ratio up to 32.8,
//   thrust 19,500 to 27,300 lbf depending on rating.
// Everything else here (idle speeds, spool lag, EGT, fuel flow, the thrust
// curve) is MODELLED: shaped to behave like a real engine, not taken from
// a data sheet. The page labels those readouts as modelled.

export const FACTS = {
  n1Max: 5175, n2Max: 14460,
  fanBlades: 24, fanInches: 61,
  boosterStages: 3, hpcStages: 9, hptStages: 1, lptStages: 4,
  bypass: [5.1, 5.5], opr: 32.8,
  thrustLbf: [19500, 27300],
  built: 32645, builtBy: 'June 2018',
};

// modelled
const IDLE_N1 = 21, IDLE_N2 = 59;      // percent, ground idle
const TAU_UP = 2.1, TAU_DOWN = 1.6;    // seconds, spool lag
const MAX_RATE = 14;                   // percent per second, N1 acceleration limit

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
export const easeIO = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** N1 and N2 the throttle asks for, in percent. */
export function targets(throttle) {
  const t = clamp(throttle);
  return { n1: IDLE_N1 + (100 - IDLE_N1) * t, n2: IDLE_N2 + (100 - IDLE_N2) * Math.pow(t, 0.62) };
}
/** Modelled thrust in lbf for a -7B27 rating, from N1. */
export function thrustLbf(n1) { return FACTS.thrustLbf[1] * Math.pow(clamp(n1 / 100, 0, 1.05), 3.2); }
/** Modelled exhaust gas temperature, deg C. */
export function egt(n1) { return 420 + 480 * Math.pow(clamp((n1 - IDLE_N1) / (100 - IDLE_N1)), 1.4); }
/** Modelled fuel flow, kg per hour. */
export function fuelFlow(n1) { return 300 + 4100 * Math.pow(clamp((n1 - IDLE_N1) / (100 - IDLE_N1)), 1.8); }

export const SPEEDS = [1, 20, 200, 2000];

export function createEngine(opts = {}) {
  const st = {
    throttle: opts.throttle ?? 1,
    n1: 0, n2: 0,
    a1: 0, a2: 0,          // spool angles, degrees, shown motion (divided by slow)
    flow: 0,               // particle travel, path lengths, shown motion
    slow: opts.slow ?? 1, slowTarget: opts.slow ?? 1,
    playing: true,
    burn: 0,               // smoothed fuel, 0..1, for flame size and heat
  };
  const t0 = targets(st.throttle);
  st.n1 = opts.n1 ?? t0.n1; st.n2 = opts.n2 ?? t0.n2;
  st.burn = clamp((st.n1 - IDLE_N1) / (100 - IDLE_N1));

  function step(dt) {
    // slow motion eases in log space so "slowing down" reads as a smooth drop
    const ls = Math.log(st.slow), lt = Math.log(st.slowTarget);
    const k = 1 - Math.exp(-dt * 2.6);
    st.slow = Math.abs(lt - ls) < 1e-3 ? st.slowTarget : Math.exp(ls + (lt - ls) * k);
    // spools (real time; the engine itself never slows down, only the picture)
    const tg = targets(st.throttle);
    const tau1 = tg.n1 > st.n1 ? TAU_UP : TAU_DOWN;
    let d1 = (tg.n1 - st.n1) * (1 - Math.exp(-dt / tau1));
    d1 = clamp(d1, -MAX_RATE * dt * 1.4, MAX_RATE * dt);
    st.n1 += d1;
    const tau2 = tg.n2 > st.n2 ? TAU_UP * 0.8 : TAU_DOWN;
    st.n2 += (tg.n2 - st.n2) * (1 - Math.exp(-dt / tau2));
    st.burn += (clamp((st.n1 - IDLE_N1) / (100 - IDLE_N1)) - st.burn) * (1 - Math.exp(-dt * 3));
    if (!st.playing) return;
    const s = dt / st.slow;
    st.a1 = (st.a1 + n1Rpm() / 60 * 360 * s) % 360000;
    st.a2 = (st.a2 + n2Rpm() / 60 * 360 * s) % 360000;
    // air through the engine: about 40 engine lengths a second at full power (visual, modelled)
    st.flow = (st.flow + (6 + 34 * st.n1 / 100) * s) % 1000;
  }
  const n1Rpm = () => st.n1 / 100 * FACTS.n1Max;
  const n2Rpm = () => st.n2 / 100 * FACTS.n2Max;
  return {
    st, step, n1Rpm, n2Rpm,
    shownRpm: () => n1Rpm() / st.slow,
    thrust: () => thrustLbf(st.n1),
    egt: () => egt(st.n1),
    fuel: () => fuelFlow(st.n1),
    /** fan tip speed in m/s from the published 61 in diameter */
    tipSpeed: () => Math.PI * FACTS.fanInches * 0.0254 * n1Rpm() / 60,
    setThrottle(x) { st.throttle = clamp(x); },
    setSlow(x, now = false) { st.slowTarget = x; if (now) st.slow = x; },
  };
}

export function speedLabel(slow) {
  if (slow < 1.05) return 'REAL SPEED';
  const s = slow >= 100 ? Math.round(slow / 10) * 10 : Math.round(slow);
  return `SHOWN AT 1/${s.toLocaleString('en-US')} SPEED`;
}
export const fmt = (n, d = 0) => n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
