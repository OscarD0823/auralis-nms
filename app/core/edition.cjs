const { read, list, integer } = require('./save-data.cjs');
const { rewardStatus, unlockRewards, plainId, GROUPS } = require('./catalog.cjs');
const fleet = require('./fleet.cjs');
const { describeInventories, updateCharge } = require('./inventories.cjs');
const { describeSettlements, updateSettlement } = require('./settlements.cjs');
const { describeBlueprints, unlockBlueprints } = require('./technology.cjs');
const modules = require('./modules.cjs');

function unlockedFor(account) {
  return Object.fromEntries(Object.keys(GROUPS).map((kind) => [kind, [...rewardStatus(account, kind)]]));
}

function summary(document) {
  if (!document) return null;
  return {
    filename: document.filename, format: document.format, dirty: document.dirty, demo: Boolean(document.demo),
    writable: Boolean(document.writable), paired: Boolean(document.paired), pendingApply: Boolean(document.pendingApply),
    savedAs: document.savedAs || '', version: integer(read(document.root, 'Version')),
  };
}

function describeEdition(state, sameProfile) {
  const { account, slot, context, catalog } = state;
  const player = slot?.contexts.find((entry) => entry.id === context)?.player;
  const rewardPlayer = sameProfile || (account?.demo && slot?.demo) ? player : null;
  return {
    catalog, context, account: summary(account), slot: summary(slot),
    contexts: slot?.contexts.map(({ id, label }) => ({ id, label })) ?? [],
    unlocked: unlockedFor(account), savedRewards: state.accountSaved,
    redeemed: {
      twitch: list(rewardPlayer, 'RedeemedTwitchRewards').map(plainId).filter(Boolean),
      expedition: list(rewardPlayer, 'RedeemedSeasonRewards').map(plainId).filter(Boolean),
    },
    rewardLists: Object.fromEntries(Object.entries(GROUPS).map(([kind, key]) => [kind, Array.isArray(read(account?.settings, key))])),
    ships: player ? fleet.describeShips(player, catalog) : [],
    archivedShips: player ? fleet.describeArchivedShips(player) : [],
    rareShips: player ? fleet.describeRareDesigns(player) : null,
    corvettes: player ? fleet.describeCorvettes(player) : [],
    freighter: player ? fleet.describeFreighter(player) : null,
    frigates: player ? fleet.describeFrigates(player) : [],
    settlements: describeSettlements(slot, context),
    inventories: describeInventories(slot, context),
    blueprints: describeBlueprints(slot, context),
    modules: modules.describeModules(slot, context),
  };
}

function draftCommands(state, loadFeatured) {
  return {
    'reward:unlock': (payload) => {
      const count = unlockRewards(state.account, state.catalog, payload);
      return count ? `${count} ${count === 1 ? 'recompensa añadida' : 'recompensas añadidas'} al borrador de cuenta.` : 'Esas recompensas ya están desbloqueadas.';
    },
    'ship:update': async (payload) => {
      const changed = fleet.updateShip(state.slot, state.catalog, { ...payload, context: state.context });
      if (changed) await loadFeatured();
      return changed ? 'Nave actualizada en el borrador.' : 'La nave ya tiene esos valores.';
    },
    'ship:add-rare': async (payload) => {
      const index = fleet.addRareShip(state.slot, { ...payload, context: state.context });
      await loadFeatured();
      return `Diseño añadido en la plaza ${index + 1} del hangar.`;
    },
    'ship:apply-design': async (payload) => {
      const changed = fleet.applyRareDesign(state.slot, state.catalog, { ...payload, context: state.context });
      if (changed) await loadFeatured();
      return changed ? 'Apariencia aplicada a la nave en el borrador.' : 'La nave ya tiene ese diseño.';
    },
    'settlement:update': (payload) => updateSettlement(state.slot, state.context, payload) ? 'Asentamiento actualizado en el borrador.' : 'El asentamiento ya tiene esos valores.',
    'slot:supercharge': (payload) => updateCharge(state.slot, state.context, payload) ? 'Ranura actualizada en el borrador.' : 'La ranura ya tiene ese estado.',
    'technology:unlock': (payload) => {
      const count = unlockBlueprints(state.slot, state.context, payload);
      return count ? `${count} ${count === 1 ? 'plano añadido' : 'planos añadidos'} al borrador.` : 'Los planos seleccionados ya están desbloqueados.';
    },
    'freighter:update': async (payload) => {
      const changed = fleet.updateFreighter(state.slot, { ...payload, context: state.context });
      if (changed) await loadFeatured();
      return changed ? 'Carguero actualizado en el borrador.' : 'El carguero ya tiene esos valores.';
    },
    'module:update': (payload) => modules.updateModule(state.slot, state.context, payload) ? 'Semilla actualizada en el borrador.' : 'El módulo ya tiene esa semilla.',
    'frigate:update': (payload) => fleet.updateFrigate(state.slot, { ...payload, context: state.context }) ? 'Fragata actualizada en el borrador.' : 'La fragata ya tiene esos valores.',
    'corvette:update': (payload) => fleet.updateCorvette(state.slot, state.catalog, { ...payload, context: state.context }) ? 'Pieza actualizada en el borrador.' : 'La pieza ya tiene esos valores.',
  };
}

module.exports = { unlockedFor, describeEdition, draftCommands };
