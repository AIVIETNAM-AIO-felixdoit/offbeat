const REFS = [
  ['So RQ, Kent AR, Grill WM (2012). Relative contributions of local cell and passing fiber activation and silencing to changes in thalamic fidelity during deep brain stimulation and lesioning: a computational modeling study. J Comput Neurosci 32:499-519.', 'https://doi.org/10.1007/s10827-011-0366-4', 'Lab network and error index'],
  ['So RQ, Kent AR, Grill WM. Basal ganglia-thalamic network model, MATLAB source. ModelDB 141699.', 'https://modeldb.science/141699', 'Source code that was ported'],
  ['Rubin JE, Terman D (2004). High frequency stimulation of the subthalamic nucleus eliminates pathological thalamic rhythmicity in a computational model. J Comput Neurosci 16:211-235.', 'https://doi.org/10.1023/B:JCNS.0000025686.47117.67', 'The model that the lab network descends from'],
  ['Nevado Holgado AJ, Terry JR, Bogacz R (2010). Conditions for the generation of beta oscillations in the subthalamic nucleus-globus pallidus network. J Neurosci 30:12340-12352.', 'https://doi.org/10.1523/JNEUROSCI.0817-10.2010', 'Rhythm model'],
  ['Pavlides A, Hogan SJ, Bogacz R (2012). Improved conditions for the generation of beta oscillations in the subthalamic nucleus-globus pallidus network. Eur J Neurosci 36:2229-2239.', 'https://doi.org/10.1111/j.1460-9568.2012.08105.x', 'Rhythm model parameters'],
  ['Little S et al. (2013). Adaptive deep brain stimulation in advanced Parkinson disease. Ann Neurol 74:449-457.', 'https://doi.org/10.1002/ana.23951', 'Adaptive stimulation tested in 8 patients'],
  ['World Health Organization. Parkinson disease: fact sheet.', 'https://www.who.int/news-room/fact-sheets/detail/parkinson-disease', 'Global numbers'],
]

export function Science() {
  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 pt-4 pb-14 sm:px-6">
      <section className="prose-w space-y-4 text-[17px]">
        <h1 className="text-[clamp(1.8rem,3.6vw,3rem)] font-bold">Why a pacemaker for the brain has to keep good time</h1>
        <p>More than 8.5 million people were living with Parkinson's disease in 2019, by the World Health Organization's estimate. The disease destroys cells that supply dopamine to the basal ganglia, a set of deep structures that help control movement.</p>
        <p>One of those structures, GPi, constantly holds the thalamus back. In a healthy circuit that brake is steady enough for the thalamus to pass on signals from the cortex. In this model's parkinsonian state the brake is about as strong on average, but it comes unevenly, and signals are missed or doubled.</p>
        <p>Deep brain stimulation sends pulses through a thin lead, often into the STN. Most devices pulse at a fixed rate all day. Adaptive stimulation senses the brain and adjusts. A 2013 study tested the idea in 8 patients and found it can be more efficient and effective than continuous stimulation. Offbeat lets you see why that could work, one spike at a time.</p>
      </section>
      <section className="grid gap-8 md:grid-cols-2">
        <div className="space-y-3">
          <h2 className="text-2xl font-bold">What is taken from published work</h2>
          <ul className="list-disc space-y-2 pl-5">
            <li>Every equation, conductance and time constant in the lab network, and its 0.01 ms time step</li>
            <li>The healthy and parkinsonian settings</li>
            <li>The error index that scores the thalamus</li>
            <li>The rate model behind the rhythm page, with its 6 ms delay</li>
          </ul>
        </div>
        <div className="space-y-3">
          <h2 className="text-2xl font-bold">What Offbeat adds</h2>
          <ul className="list-disc space-y-2 pl-5">
            <li>The adaptive controller, which raises the pulse rate until average GPe firing reaches 60 spikes per second</li>
            <li>States between healthy and parkinsonian, blended in a straight line</li>
            <li>40 cells per nucleus in the lab. The original has 10, and so do the challenge and all reported results</li>
            <li>The disease episode that rises and fades over 8 seconds. Real fluctuations take hours</li>
          </ul>
        </div>
      </section>
      <section className="prose-w space-y-3">
        <h2 className="text-2xl font-bold">What this cannot tell you</h2>
        <p>The model has no dopamine molecules, no striatal cells and no muscles, so it cannot show tremor or predict a person's symptoms. It treats every STN cell as equally close to the lead. Sensing average GPe firing is convenient in a simulation, while real adaptive devices usually sense beta activity from the lead itself. Its cells are arranged for clarity, not to anatomical scale.</p>
        <p className="font-semibold">Offbeat is for learning. Do not use it to choose or change anyone's treatment.</p>
      </section>
      <section>
        <h2 className="mb-3 text-2xl font-bold">References</h2>
        <ul className="max-w-4xl divide-y divide-line">
          {REFS.map(([text, url, use]) => <li key={url} className="py-3"><a href={url} target="_blank" rel="noreferrer">{text}</a><span className="block text-haze">{use}</span></li>)}
        </ul>
      </section>
    </div>
  )
}
