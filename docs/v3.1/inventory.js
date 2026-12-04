// Transfers operate on the authoritative player and settlement inventories.
export const PACK_LIMIT = 12;
export const itemCount = inventory => Object.values(inventory || {}).reduce((sum, n) => sum + n, 0);

export function transferItem(state, action, resource, warehouseLimit) {
  if (!['deposit','withdraw'].includes(action) || !Object.hasOwn(state.stock,resource)) return 'Mercancía desconocida.';
  const cell = state.cells[state.pos];
  const inStore = cell?.owned && cell.structures?.some(site => site.key === 'store' || site.key === 'granary');
  if (state.pos !== state.capital && !inStore) return 'Visita el campamento, un almacén o un granero propio para transferir bienes.';
  const pack = state.player.pack || {};
  if (action === 'withdraw') {
    if (state.stock[resource] < 1) return 'No quedan unidades disponibles.';
    if (itemCount(pack) >= PACK_LIMIT) return 'La mochila está llena.';
    state.stock[resource]--;
    pack[resource] = (pack[resource] || 0) + 1;
  } else {
    if (!(pack[resource] >= 1)) return 'No llevas este recurso.';
    if (itemCount(state.stock) >= warehouseLimit) return 'El almacén está lleno.';
    state.stock[resource]++;
    pack[resource]--;
  }
  state.player.pack = pack;
  return action === 'withdraw' ? 'Una unidad en la mochila.' : 'Una unidad depositada.';
}
