import type { ScientificModelSpec } from '../shared/schemas';
import { curatedSpecs } from '../shared/curated';
import lotka from '../sim/lotka.js?raw';
import pendulum from '../sim/pendulum.js?raw';
import schelling from '../sim/schelling.js?raw';
import sir from '../sim/sir.js?raw';
import { formatValue } from './format';

export type Specimen = { slug: string; name: string; bundle: string; presets: string[]; spec: ScientificModelSpec };
const make = (slug: string, name: string, bundle: string, presets: string[]): Specimen => ({ slug, name, bundle, presets, spec: curatedSpecs[slug] });

export const specimens = [
  make('sir-1927', 'SIR epidemic', sir, ['Masks cut transmission by 45% from day 18', 'A variant spreads 60% faster from day 18', 'Treatment doubles recovery speed from day 18']),
  make('lotka-volterra', 'Predators and prey', lotka, ['Hunting doubles predator deaths halfway through', 'Prey reproduce 30% slower from the start', 'Predators catch prey half as often']),
  make('double-pendulum', 'Double pendulum', pendulum, ['Start the first arm 1 degree higher', 'Drop the first arm from only 20 degrees', 'Make the second arm half as long']),
  make('schelling-1971', 'Schelling segregation', schelling, ['People want 60% similar neighbors', 'Nobody minds being in a 10% minority', 'Triple the number of empty homes']),
];

/** Starting points for compiled papers. They stay inside the slider ranges, so the model can always express them. */
export const defaultPresets = (spec: ScientificModelSpec) =>
  spec.parameters.slice(0, 3).flatMap((p, i) => {
    const far = p.default < (p.min + p.max) / 2 ? [p.max, p.min] : [p.min, p.max];
    // Claims are mostly about the first parameter, so offer both directions for it.
    return far.slice(0, i ? 1 : 2).filter((target) => target !== p.default)
      .map((target) => `Change ${p.label} from ${formatValue(p.default, p.unit)} to ${formatValue(target, p.unit)}`);
  }).slice(0, 3);
