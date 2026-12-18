/**
 * src/kit.ts
 *
 * Creates and configures a kit engine instance with all defaults registered.
 * In production this would be a singleton or provided via React context.
 */

import { KitEngine } from './core/engine';
import { registerDefaultOps } from './core/ops';
import { makeContactAddFlow, registerDefaultIntents } from './core/flows';

export function createKit(): KitEngine {
  const kit = new KitEngine();

  registerDefaultOps(kit);

  const contactAddFlow = makeContactAddFlow(kit);
  kit.flows.register('contact.add', contactAddFlow);

  registerDefaultIntents(kit);

  return kit;
}
