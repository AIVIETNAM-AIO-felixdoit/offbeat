<p align="center">
  <img src="docs/banner.jpg" alt="Offbeat: tune a brain circuit out of Parkinson's" width="100%">
</p>

# Offbeat

**Offbeat lets students tune deep brain stimulation on a working model of the Parkinson's circuit and see which movement signals get through.**

![The model circuit recovering as stimulation rises from 20 to 130 pulses per second](docs/demo.gif)

[![Live demo](https://img.shields.io/badge/demo-offbeat--dbs.vercel.app-1b5fd0)](https://offbeat-dbs.vercel.app)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Three.js](https://img.shields.io/badge/Three.js-0.188-000000?logo=threedotjs)](https://threejs.org)
[![NeuroQuest 2026](https://img.shields.io/badge/NeuroQuest-2026-b81b78)](https://devpost.com/software/offbeat-cqblx5)
[![License: MIT](https://img.shields.io/badge/license-MIT-08756f)](LICENSE)

- **[Live demo](https://offbeat-dbs.vercel.app)**: runs in the browser, no account, no install
- **[Demo video](https://youtu.be/jFrjJwXfuUQ)**: 2 minutes 13 seconds
- **[Devpost page](https://devpost.com/software/offbeat-cqblx5)**
- Built from scratch for **NeuroQuest 2026** (Devpost, deadline December 30, 2026)
- Areas: computational neuroscience, neurological disorders

## The problem

In the model used here, a healthy thalamus makes about 1 error in every 100 movement signals. In the parkinsonian state it makes about 34. The surprising part is that GPi, the structure that holds the thalamus back, fires almost equally often in both: 78 spikes per second against 81. What changes is the timing.

That idea is hard to get from a textbook diagram, which shows arrows getting thicker or thinner. It matters because more than 8.5 million people were living with Parkinson's disease in 2019 (WHO), and deep brain stimulation, one of its treatments, works by changing the timing of this circuit. Research models that show it exist, but they are MATLAB scripts that take minutes per run and draw a static plot.

## What it does

The lab opens on a parkinsonian circuit of 160 spiking neurons that is already running. The headline counts errors as they happen.

| Lab | Challenge | Evidence |
| --- | --- | --- |
| ![3D circuit with stimulation at 130 per second](docs/lab.png) | ![Player and controller racing on identical networks](docs/challenge.png) | ![Spike patterns in three conditions](docs/evidence.png) |

1. Move the circuit from healthy to parkinsonian and watch red rings appear among the blue dots.
2. Stimulate at 20 pulses per second. Almost nothing changes.
3. Raise the rate to 130. The signals come back.
4. Switch to adaptive, which senses the circuit and spends pulses only when they are needed.
5. Open the challenge and steer the stimulator yourself against that controller.
6. Open the rhythm page to see how a 6 ms delay can produce a beta rhythm.

"Play the tour" runs steps 1 to 4 by itself in under a minute.

## Results

Everything below is simulated. No person or animal was tested and no patient data was used.

**Adaptive against fixed-rate stimulation.** 24 networks, each through an 8-second episode in which the parkinsonian state rises and fades. The controller was tuned on seeds 1 to 3, then frozen and evaluated on seeds 101 to 124.

| Stimulation | Errors per 100 signals (95% CI) | Charge |
| --- | --- | --- |
| Off | 13.6 ± 0.9 | 0% |
| Fixed at 46 per second, same charge as adaptive | 7.7 ± 0.7 | 35% |
| Adaptive | 1.5 ± 0.2 | 36% |
| Nonstop 130 per second | 0.1 ± 0.1 | 100% |

Nonstop stimulation still makes the fewest errors. Adaptive uses 64% less charge, and a fixed rate on the same budget makes five times as many errors.

**Timing, not amount.** 12 networks per condition. Unevenness is the coefficient of variation of the gaps between GPi spikes.

| Condition | GPi spikes per second | Unevenness |
| --- | --- | --- |
| Healthy | 78 | 0.32 |
| Parkinsonian | 81 | 0.77 |
| Parkinsonian with 130 per second | 126 | 0.13 |

```bash
npm run experiment   # first table and the rate sweep, about two minutes
npm run pattern      # second table, a few seconds
```

## How it works

```mermaid
flowchart LR
  C[Cortex: 14 signals per second] --> T[Thalamus]
  S[STN] -- excites --> E[GPe]
  S -- excites --> I[GPi]
  E -- inhibits --> S
  E -- inhibits --> I
  I -- inhibits --> T
  D[Stimulating lead] --> S
  E -. sensed firing rate .-> A[Adaptive controller]
  A -. pulse rate .-> D
```

The simulation runs in a web worker with a 0.01 ms time step, and the page only draws what it reports.

- [`src/sim/network.ts`](src/sim/network.ts): the spiking network, ported from the MATLAB code of So, Kent and Grill (2012), [ModelDB 141699](https://modeldb.science/141699)
- [`src/sim/run.ts`](src/sim/run.ts): cortical input and the published error index
- [`src/sim/stimulators.ts`](src/sim/stimulators.ts): the pulse generator and the adaptive controller
- [`src/sim/meanfield.ts`](src/sim/meanfield.ts): the beta rhythm model of Nevado Holgado, Terry and Bogacz (2010)
- [`src/ui/circuit.ts`](src/ui/circuit.ts): the 3D circuit, wired like the model

The controller is a short rule: average GPe firing drops in the parkinsonian state of this model, so it raises the pulse rate until firing is back at 60 spikes per second.

## What is published and what is new

The equations, parameters, healthy and parkinsonian settings and error index come from the papers. The additions are the adaptive controller, the states between healthy and parkinsonian (a straight-line blend), the 8-second episode, and a 40-cell version of each nucleus for the lab. All reported results use the original 10 cells.

## Run it locally

Requires Node.js 22.18 or newer.

```bash
git clone https://github.com/AIVIETNAM-AIO-felixdoit/offbeat.git
cd offbeat
npm ci
npm run dev
```

No `.env` file, key or database is needed. `npm run build` writes the static site to `dist/`.

## Checks

`npm test` runs 11 tests in about two seconds. Three compare the TypeScript network with a separate NumPy transcription of the MATLAB source, started from identical conditions. Over 150 ms the spike counts are identical in the healthy, parkinsonian and stimulated cases. The others cover relay behaviour in each state, the error index, repeatability, delivered charge and the beta rhythm. `npm run reference` regenerates the NumPy fixture and needs Python with NumPy.

## Bugs fixed along the way

**The first adaptive controller made things worse.** Switching stimulation on and off in blocks looked like an easy way to save charge, but errors stayed between 12 and 22 per 100 because the circuit relapsed in every gap. The current controller changes the rate instead.

**The lab froze on its own buttons.** The spike record redrew about 13,000 marks per frame. It now writes each spike once into a rolling image, and the page holds 60 frames per second on integrated Intel graphics.

## Limits

**This is a teaching model, not a medical tool.** It cannot show tremor, predict anyone's symptoms or guide treatment.

**The lab network has no clear beta peak.** Beta rhythms are shown with a second, separate model, and the two are not connected.

**The controller senses average GPe firing.** That is easy in a simulation. Real adaptive devices usually sense beta activity from the lead.

**The episode is compressed.** Real symptoms change over hours, not 8 seconds.

## What's next

1. Sense a field potential from STN instead of GPe firing, closer to real devices.
2. Give each STN cell its own distance from the lead.
3. Test the tour and challenge with students, with consent and proper approval.

## References and credits

- So RQ, Kent AR, Grill WM (2012). J Comput Neurosci 32:499-519. [doi](https://doi.org/10.1007/s10827-011-0366-4)
- Rubin JE, Terman D (2004). J Comput Neurosci 16:211-235. [doi](https://doi.org/10.1023/B:JCNS.0000025686.47117.67)
- Nevado Holgado AJ, Terry JR, Bogacz R (2010). J Neurosci 30:12340-12352. [doi](https://doi.org/10.1523/JNEUROSCI.0817-10.2010)
- Pavlides A, Hogan SJ, Bogacz R (2012). Eur J Neurosci 36:2229-2239. [doi](https://doi.org/10.1111/j.1460-9568.2012.08105.x)
- Little S et al. (2013). Ann Neurol 74:449-457. [doi](https://doi.org/10.1002/ana.23951)
- World Health Organization. [Parkinson disease fact sheet](https://www.who.int/news-room/fact-sheets/detail/parkinson-disease)

Built with React, Three.js, Tailwind CSS and Vite (MIT). Fonts: Bricolage Grotesque and Instrument Sans (SIL Open Font License). The code in this repository is under the [MIT License](LICENSE); the scientific model belongs to its authors.
