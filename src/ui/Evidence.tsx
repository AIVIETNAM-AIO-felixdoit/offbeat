import pattern from '../data/pattern.json'
import results from '../data/results.json'

const { off, fixed130, matched, adaptive } = results.episode
const e100 = (x: number) => (x * 100).toFixed(1)
const share = (c: number) => Math.round((c / fixed130.charge) * 100)
const ARMS = [
  { name: 'No stimulation', r: off, color: '#c93612' },
  { name: `Fixed ${matched.hz} per second, same charge as adaptive`, r: matched, color: '#5a5480' },
  { name: 'Adaptive', r: adaptive, color: '#1b5fd0' },
  { name: 'Nonstop 130 per second', r: fixed130, color: '#1c1440' },
]

export function Evidence() {
  const W = 760, H = 330
  const x = (hz: number) => 52 + (hz / 165) * (W - 76), y = (e: number) => H - 48 - (e / 0.42) * (H - 66)
  const sw = results.sweep
  return (
    <div className="mx-auto max-w-6xl space-y-12 px-4 pt-4 pb-14 sm:px-6">
      <section>
        <h1 className="max-w-[26ch] text-[clamp(1.8rem,3.6vw,3rem)] font-bold">Listening first saved {100 - share(adaptive.charge)}% of the charge and kept errors at {e100(adaptive.error)} per 100</h1>
        <p className="prose-w mt-3 text-[17px] text-haze">
          {adaptive.n} simulated networks went through an 8-second episode in which the parkinsonian state rises and fades. Each network faced the same episode four times. The controller was tuned on three other networks and then frozen.
        </p>
        <div tabIndex={0} role="group" aria-label="Results by stimulation type" className="mt-6 relative overflow-x-auto">
          <table className="w-full min-w-[640px] text-left tabular-nums">
            <thead><tr className="border-b-2 border-ink"><th className="py-2 pr-4">Stimulation</th><th className="w-[45%]">Errors per 100 signals (95% CI)</th><th>Charge</th></tr></thead>
            <tbody>
              {ARMS.map((a) => (
                <tr key={a.name} className="border-b border-line">
                  <td className="py-3 pr-4 font-semibold">{a.name}</td>
                  <td>
                    <svg viewBox="0 0 300 26" className="inline-block h-7 w-full max-w-[330px]" aria-hidden="true">
                      <rect y="4" height="18" rx="3" width={Math.max(2, a.r.error * 1300)} fill={a.color} />
                      <text x={a.r.error * 1300 + 8} y="18" fontSize="14" fontWeight="600" fill="#1c1440">{e100(a.r.error)} ± {e100(a.r.ci95)}</text>
                    </svg>
                    <span className="sr-only">{e100(a.r.error)}</span>
                  </td>
                  <td>{share(a.r.charge)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="prose-w mt-4">
          Nonstop stimulation still makes the fewest errors. The controller's advantage is what it achieves per unit of charge: a fixed rate with the same budget makes {(matched.error / adaptive.error).toFixed(0)} times as many. It spends its pulses while the circuit is failing and stays quiet when it is not.
        </p>
      </section>
      <section>
        <h2 className="max-w-[30ch] text-3xl font-bold">The brake is not stronger in the parkinsonian state. It is off the beat</h2>
        <p className="prose-w mt-2 text-haze">GPi firing in {pattern.length} conditions, 12 networks each. Unevenness is the coefficient of variation of the gaps between spikes, where 0 is a perfect metronome. The marks are spikes from five cells over 600 ms.</p>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {pattern.map((p) => (
            <figure key={p.name} className="rounded-2xl bg-slide p-4">
              <figcaption className="font-semibold">{p.name}</figcaption>
              <svg viewBox="0 0 300 90" className="my-3 w-full" aria-hidden="true">
                {p.example.map((c, i) => c.map((t) => <rect key={`${i}-${t}`} x={t / 2} y={i * 18 + 2} width="1.8" height="13" fill="#08756f" />))}
              </svg>
              <p className="tabular-nums"><b>{p.rate.mean.toFixed(0)}</b> spikes per second, unevenness <b>{p.cv.mean.toFixed(2)}</b></p>
            </figure>
          ))}
        </div>
      </section>
      <section>
        <h2 className="text-3xl font-bold">Below 50 pulses per second, stimulation does almost nothing</h2>
        <p className="prose-w mt-2 text-haze">Fully parkinsonian state, {sw[0].n} networks at each rate. Bars are 95% confidence intervals. The dashed line is the healthy network.</p>
        <div tabIndex={0} role="group" aria-label="Errors by pulse rate" className="mt-4 overflow-x-auto rounded-2xl bg-slide p-4">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[560px]" role="img" aria-label="Errors stay near 34 per 100 up to 40 pulses per second, fall to 5 at 60 and to about zero from 110">
            {[0, 0.1, 0.2, 0.3, 0.4].map((v) => <g key={v}><line x1={52} x2={W - 20} y1={y(v)} y2={y(v)} stroke="#c3c8e2" /><text x={44} y={y(v) + 5} textAnchor="end" fontSize="14" fill="#5a5480">{v * 100}</text></g>)}
            <line x1={52} x2={W - 20} y1={y(results.healthy.error)} y2={y(results.healthy.error)} stroke="#08756f" strokeWidth="2" strokeDasharray="6 5" />
            <polyline fill="none" stroke="#1b5fd0" strokeWidth="3" points={sw.map((p) => `${x(p.hz)},${y(p.error)}`).join(' ')} />
            {sw.map((p) => <g key={p.hz}><line x1={x(p.hz)} x2={x(p.hz)} y1={y(p.error + p.ci95)} y2={y(Math.max(0, p.error - p.ci95))} stroke="#1b5fd0" strokeWidth="2" /><circle cx={x(p.hz)} cy={y(p.error)} r="5.5" fill="#1b5fd0"><title>{`${p.hz} per second: ${e100(p.error)} errors per 100`}</title></circle><text x={x(p.hz)} y={H - 26} textAnchor="middle" fontSize="14" fill="#5a5480">{p.hz}</text></g>)}
            <text x={(W + 32) / 2} y={H - 5} textAnchor="middle" fontSize="14" fill="#5a5480">Pulses per second</text>
          </svg>
        </div>
        <p className="prose-w mt-3">This agrees with the general finding that motivated the original model: high-frequency stimulation restores the relay and low-frequency stimulation does not.</p>
      </section>
      <section className="prose-w space-y-3">
        <h2 className="text-3xl font-bold">How the code was checked</h2>
        <p>The lab network is a port of published MATLAB code. A second version, written separately in Python from the same source, was started from identical conditions. Spike counts matched exactly in the healthy, parkinsonian and 130-per-second conditions.</p>
        <p>These are simulations. No person, patient or animal was tested, and no patient data was used.</p>
      </section>
    </div>
  )
}
