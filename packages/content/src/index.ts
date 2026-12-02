import type { Content } from '@lr/sim-core';
import { links, regions } from './regions';
import { refuges } from './refuges';
import { preps } from './preps';
import { nodes, origins, projects } from './bio';
import { discoveries } from './discoveries';

export const content: Content = {
  regions,
  links,
  refuges,
  preps,
  bio: { origins, nodes, projects },
  discoveries,
};

export { PREP_ORDER } from './preps';
export { TIER_COST, validateContent } from './validate';
export * from './text';
