import { randomUUID } from 'node:crypto';
import { requireThat, snowflake } from './policy.js';
import { adventure, settle } from '../web/adventure.js';
const get = (s, g, u) => s.get(g, 'profiles', u);
const put = (s, g, u, p) => s.put(g, 'profiles', u, p, 10000);
function valid(g, u) {
  requireThat(snowflake(g) && snowflake(u));
}
export function playAdventure(s, g, u, action, cfg, now) {
  valid(g, u);
  return s.atomic(() => {
    const p = get(s, g, u) ?? { coins: 0, xp: 0, cards: {} };
    const next = adventure(p, action, cfg, now);
    put(s, g, u, next);
    return next;
  });
}
export function listItem(s, g, u, item, price, fee, now = Date.now()) {
  valid(g, u);
  requireThat(
    typeof item === 'string' &&
      /^[a-z0-9-]{1,24}$/.test(item) &&
      Number.isSafeInteger(price) &&
      price >= 1 &&
      price <= 100000 &&
      Number.isInteger(fee) &&
      fee >= 0 &&
      fee <= 20
  );
  return s.atomic(() => {
    const p = get(s, g, u),
      stock = p?.inventory?.[item];
    requireThat(stock && Number.isSafeInteger(stock.count) && stock.count > 0, 409);
    const offers = s.list(g, 'market', 100);
    for (const x of offers) if (x.data.until <= now) s.remove(g, 'market', x.key);
    requireThat(!offers.some((x) => x.data.owner === u && x.data.item === item && x.data.until > now), 409);
    const id = randomUUID();
    s.put(g, 'market', id, { owner: u, item, price, fee, until: now + 7 * 86400000 }, 100);
    return id;
  });
}
export function exchange(s, g, buyer, id, agreedPrice, now = Date.now()) {
  valid(g, buyer);
  return s.atomic(() => {
    const sale = s.get(g, 'market', id);
    requireThat(sale && sale.owner !== buyer && sale.price === agreedPrice && sale.until > now, 409);
    const { owner, item, price, fee } = sale,
      seller = get(s, g, owner),
      customer = get(s, g, buyer);
    const stock = seller?.inventory?.[item];
    requireThat(
      stock &&
        Number.isSafeInteger(stock.count) &&
        stock.count > 0 &&
        customer &&
        Number.isSafeInteger(customer.coins) &&
        customer.coins >= price,
      409
    );
    customer.inventory ??= {};
    const existing = customer.inventory[item];
    requireThat(
      existing
        ? existing.name === stock.name &&
            Number.isInteger(existing.count) &&
            existing.count > 0 &&
            existing.count < 100000
        : Object.keys(customer.inventory).length < 100,
      409
    );
    const amounts = settle(customer.coins, seller.coins, price, fee),
      charge = amounts.charge;
    requireThat(
      Number.isSafeInteger(seller.coins) && seller.coins >= 0 && seller.coins + price - charge <= 100000000,
      409
    );
    customer.coins = amounts.buyer;
    seller.coins = amounts.seller;
    customer.inventory[item] = { name: stock.name, count: (existing?.count || 0) + 1 };
    if (--stock.count === 0) delete seller.inventory[item];
    requireThat(s.remove(g, 'market', id), 409);
    put(s, g, owner, seller);
    put(s, g, buyer, customer);
    return { price, charge, item };
  });
}
export function removeProfile(s, g, u) {
  valid(g, u);
  return s.atomic(() => {
    for (const x of s.list(g, 'market', 100)) if (x.data.owner === u) s.remove(g, 'market', x.key);
    return s.remove(g, 'profiles', u);
  });
}
