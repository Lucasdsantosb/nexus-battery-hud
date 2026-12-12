'use strict';

function createModuleHost(modules, publish) {
  const registered = new Map(modules.map((module) => [module.id, module]));
  if (registered.size !== modules.length) throw new Error('Identificador de módulo duplicado.');
  const cleanup = [];

  return {
    read(id) { return registered.get(id).read(); },
    start() {
      for (const module of registered.values()) {
        cleanup.push(module.start((state) => publish(module.id, state)));
      }
    },
    perform(id, action, ...args) {
      const actions = registered.get(id)?.actions;
      if (!actions || !Object.hasOwn(actions, action)) throw new Error('Ação não registrada.');
      return actions[action](...args);
    },
    stop() {
      for (const stop of cleanup.splice(0).reverse()) stop();
    },
  };
}

module.exports = { createModuleHost };
