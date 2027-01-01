import type { ScientificModelSpec } from './schemas';

const sir: ScientificModelSpec = {
  simulatable: true,
  rejection_reason: '',
  title: 'A Contribution to the Mathematical Theory of Epidemics',
  authors: 'W. O. Kermack, A. G. McKendrick (1927)',
  domain: 'Epidemiology',
  summary: 'A population moves from susceptible to infected to recovered. An epidemic grows only above a threshold.',
  equations: [
    { id: 'dS', latex: '\\frac{dS}{dt} = -\\htmlData{var=beta}{\\beta} S I', meaning: 'New infections leave the susceptible group', page: null },
    { id: 'dI', latex: '\\frac{dI}{dt} = \\htmlData{var=beta}{\\beta} S I - \\htmlData{var=gamma}{\\gamma} I', meaning: 'Infections minus recoveries', page: null },
    { id: 'dR', latex: '\\frac{dR}{dt} = \\htmlData{var=gamma}{\\gamma} I', meaning: 'Recoveries accumulate', page: null },
  ],
  parameters: [
    { key: 'beta', symbol: '\\beta', label: 'Transmission rate', unit: '/day', min: 0.05, max: 0.8, step: 0.01, default: 0.38, origin: 'assumed', page: null },
    { key: 'gamma', symbol: '\\gamma', label: 'Recovery rate', unit: '/day', min: 0.04, max: 0.4, step: 0.01, default: 0.12, origin: 'assumed', page: null },
    { key: 'i0', symbol: 'I_0', label: 'Initially infected', unit: 'fraction', min: 0.0005, max: 0.05, step: 0.0005, default: 0.001, origin: 'assumed', page: null },
  ],
  metrics: [
    { key: 'peak_infected', label: 'Peak infected', unit: '%' },
    { key: 'peak_day', label: 'Peak day', unit: 'days' },
    { key: 'final_size', label: 'Total ever infected', unit: '%' },
  ],
  claims: [
    { id: 'threshold', statement: 'An epidemic grows only when the transmission rate times the susceptible share exceeds the recovery rate.', quote: '', page: null, metric_key: 'peak_infected' },
    { id: 'burnout', statement: 'An epidemic ends before every susceptible person has been infected.', quote: '', page: null, metric_key: 'final_size' },
  ],
  assumptions: ['Everyone mixes evenly', 'Recovery gives lasting immunity', 'Population size is constant'],
  reference: null,
};

export const curatedSpecs: Record<string, ScientificModelSpec> = { 'sir-1927': sir };
