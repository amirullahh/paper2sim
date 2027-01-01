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
    { id: 'infectivity', statement: 'Faster infection or slower recovery leads to a larger epidemic. Slower infection or faster recovery leads to a smaller one.', quote: '', page: null, metric_key: 'final_size' },
    { id: 'threshold', statement: 'An epidemic grows only when the transmission rate times the susceptible share exceeds the recovery rate.', quote: '', page: null, metric_key: 'peak_infected' },
    { id: 'burnout', statement: 'An epidemic ends before every susceptible person has been infected.', quote: '', page: null, metric_key: 'final_size' },
  ],
  assumptions: ['Everyone mixes evenly', 'Recovery gives lasting immunity', 'Population size is constant'],
  reference: null,
};

const lotka: ScientificModelSpec = {
  simulatable: true,
  rejection_reason: '',
  title: 'Fluctuations in the Abundance of a Species Considered Mathematically',
  authors: 'V. Volterra (1926), after A. J. Lotka (1925)',
  domain: 'Ecology',
  summary: 'Prey grow on their own and predators grow by eating them. Together they rise and fall in repeating cycles.',
  equations: [
    { id: 'dx', latex: '\\frac{dx}{dt} = \\htmlData{var=alpha}{\\alpha} x - \\htmlData{var=beta}{\\beta} x y', meaning: 'Prey reproduce and are eaten', page: null },
    { id: 'dy', latex: '\\frac{dy}{dt} = \\htmlData{var=delta}{\\delta} x y - \\htmlData{var=gamma}{\\gamma} y', meaning: 'Predators grow by eating prey and die', page: null },
  ],
  parameters: [
    { key: 'alpha', symbol: '\\alpha', label: 'Prey growth rate', unit: '/year', min: 0.5, max: 2, step: 0.01, default: 1.1, origin: 'assumed', page: null },
    { key: 'beta', symbol: '\\beta', label: 'Predation rate', unit: '/year', min: 0.1, max: 0.8, step: 0.01, default: 0.4, origin: 'assumed', page: null },
    { key: 'delta', symbol: '\\delta', label: 'Predator growth per prey', unit: '/year', min: 0.03, max: 0.3, step: 0.01, default: 0.1, origin: 'assumed', page: null },
    { key: 'gamma', symbol: '\\gamma', label: 'Predator death rate', unit: '/year', min: 0.2, max: 1, step: 0.01, default: 0.4, origin: 'assumed', page: null },
  ],
  metrics: [
    { key: 'prey_peak', label: 'Prey peak', unit: '' },
    { key: 'predator_peak', label: 'Predator peak', unit: '' },
    { key: 'predator_mean', label: 'Average predators', unit: '' },
  ],
  claims: [
    { id: 'averages', statement: 'The average number of predators approaches α/β: it rises with prey growth, falls with the predation rate, and barely depends on the predator death rate.', quote: '', page: null, metric_key: 'predator_mean' },
    { id: 'cycles', statement: 'Predator and prey numbers keep cycling instead of settling down.', quote: '', page: null, metric_key: 'prey_peak' },
  ],
  assumptions: ['Prey always have enough food', 'Predators eat only this prey', 'Starts with 10 prey and 5 predators (arbitrary units)'],
  reference: null,
};

const pendulum: ScientificModelSpec = {
  simulatable: true,
  rejection_reason: '',
  title: 'Chaos in a Double Pendulum',
  authors: 'T. Shinbrot, C. Grebogi, J. Wisdom, J. A. Yorke (1992)',
  domain: 'Classical mechanics',
  summary: 'One pendulum hangs from another. A tiny difference in the starting angle soon gives a completely different motion.',
  equations: [
    { id: 'a', latex: '\\begin{aligned}\\ddot\\theta_1 = \\tfrac{1}{D}\\big[&-3g\\sin\\htmlData{var=theta1}{\\theta_1} - g\\sin(\\theta_1 - 2\\theta_2)\\\\&- 2\\sin\\Delta\\,(\\dot\\theta_2^2\\,\\htmlData{var=length_ratio}{\\ell} + \\dot\\theta_1^2\\cos\\Delta)\\big]\\end{aligned}', meaning: 'Angular acceleration of the first arm', page: null },
    { id: 'b', latex: '\\begin{aligned}\\ddot\\theta_2 = \\tfrac{2\\sin\\Delta}{\\htmlData{var=length_ratio}{\\ell} D}\\big[&2\\dot\\theta_1^2 + 2g\\cos\\theta_1\\\\&+ \\dot\\theta_2^2\\,\\ell\\cos\\Delta\\big]\\end{aligned}', meaning: 'Angular acceleration of the second arm', page: null },
    { id: 'd', latex: '\\Delta = \\theta_1 - \\htmlData{var=theta2}{\\theta_2},\\quad D = 3 - \\cos 2\\Delta', meaning: 'Shorthand for equal masses and a first arm of 1 m', page: null },
  ],
  parameters: [
    { key: 'theta1', symbol: '\\theta_1', label: 'Starting angle, first arm', unit: '°', min: 5, max: 175, step: 1, default: 120, origin: 'assumed', page: null },
    { key: 'theta2', symbol: '\\theta_2', label: 'Starting angle, second arm', unit: '°', min: -175, max: 175, step: 1, default: -10, origin: 'assumed', page: null },
    { key: 'length_ratio', symbol: '\\ell', label: 'Second arm length', unit: 'm', min: 0.5, max: 1.5, step: 0.05, default: 1, origin: 'assumed', page: null },
  ],
  metrics: [
    { key: 'flips', label: 'Flips, second arm', unit: '' },
    { key: 'max_speed', label: 'Top speed', unit: 'rad/s' },
    { key: 'time_above', label: 'Time above pivot', unit: '%' },
  ],
  claims: [
    { id: 'sensitive', statement: 'Two double pendulums released from almost the same angle end up moving completely differently.', quote: '', page: null, metric_key: 'flips' },
  ],
  assumptions: ['No friction or air resistance', 'Equal point masses on weightless rods', 'Released from rest'],
  reference: null,
};

const schelling: ScientificModelSpec = {
  simulatable: true,
  rejection_reason: '',
  title: 'Dynamic Models of Segregation',
  authors: 'T. C. Schelling (1971)',
  domain: 'Social science',
  summary: 'Two groups share a grid. People move when too few neighbors are like them, and even mild preferences separate the groups.',
  equations: [
    { id: 'move', latex: '\\text{agent } i \\text{ moves when } \\frac{\\text{like}_i}{\\text{neighbors}_i} < \\htmlData{var=tolerance}{\\tau}', meaning: 'Moving rule', page: null },
    { id: 'mix', latex: 'N_1 = \\htmlData{var=share}{s}\\,(1 - \\htmlData{var=vacancy}{v})\\cdot 1600', meaning: 'Size of the first group on a 40 by 40 grid', page: null },
  ],
  parameters: [
    { key: 'tolerance', symbol: '\\tau', label: 'Like neighbors wanted', unit: 'share', min: 0, max: 0.8, step: 0.05, default: 0.3, origin: 'assumed', page: null },
    { key: 'vacancy', symbol: 'v', label: 'Empty homes', unit: 'share', min: 0.05, max: 0.4, step: 0.05, default: 0.1, origin: 'assumed', page: null },
    { key: 'share', symbol: 's', label: 'Size of the first group', unit: 'share', min: 0.2, max: 0.8, step: 0.05, default: 0.5, origin: 'assumed', page: null },
  ],
  metrics: [
    { key: 'similarity', label: 'Like neighbors', unit: '%' },
    { key: 'unhappy', label: 'Still unhappy', unit: '%' },
    { key: 'moves', label: 'Total moves', unit: '' },
  ],
  claims: [
    { id: 'mild', statement: 'Even mild preferences for similar neighbors produce strongly separated neighborhoods.', quote: '', page: null, metric_key: 'similarity' },
  ],
  assumptions: ['Unhappy agents move to a random empty home', 'Everyone has the same preference', 'Agents without neighbors are content'],
  reference: null,
};

export const curatedSpecs: Record<string, ScientificModelSpec> = {
  'sir-1927': sir,
  'lotka-volterra': lotka,
  'double-pendulum': pendulum,
  'schelling-1971': schelling,
};
