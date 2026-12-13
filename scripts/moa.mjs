// Read-only sources used by the Ministry of Agriculture's public market directory.
import products from "../lib/products.json" with { type: "json" };
const base = "https://moa-services.com";
const reports = base + "/agri-service/crop-price-info/reports/price-report/";
export const endpoints = {
  scroll: reports + "daily-price-scroll",
  common: base + "/comon-service/portal-common-dropdowns",
  catalog: base + "/agri-service/common-all-dropdowns",
  market: reports + "market-daily-price-report",
  portal: base + "/market-directory/market-daily-price-report",
};

// Only these urban/sadar areas belong to a city, never the entire district.
const areas = {
  dhaka: [47, 493, 494],
  chattogram: [8, 499],
  rajshahi: [15, 496],
  khulna: [27, 495],
  barishal: [33, 249],
  sylhet: [36, 281],
  rangpur: [59, 502],
  mymensingh: [62, 466],
};
// Ordered preferences keep varieties separate. Display the actual commodity name,
// especially for sugar and lentils where the portal doesn't specify our usual grade.
const ids = {
  rice: [1016, 612, 603, 618, 1003],
  flour: [627],
  oil: [818],
  lentil: [798, 2994],
  sugar: [760, 759],
  egg: [682, 683],
  chicken: [2998, 1010],
  beef: [677],
  potato: [943, 945, 947],
  onion: [831],
  garlic: [834],
  chilli: [837],
};
const units = {
  কেজি: [2, "Kilogram", 1],
  লিটার: [3, "Liter", 1],
  পিস: [5, "4 Pieces", 4],
};
const clean = (value) =>
  String(value ?? "")
    .replace(/[\u200b-\u200d]/g, "")
    .replace(/\s+/g, " ")
    .trim();
async function request(url, body) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(12000),
    redirect: "error",
    headers: {
      Accept: "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) throw Error("MOA HTTP " + res.status);
  const json = await res.json();
  return json?.success === true ? json : null;
}

export async function loadDirectory() {
  const [common, catalog, scroll] = await Promise.allSettled([
    request(endpoints.common),
    request(endpoints.catalog),
    request(endpoints.scroll),
  ]);
  const get = (r) => (r.status === "fulfilled" ? r.value : null);
  const ref = get(catalog)?.data;
  if (
    !Array.isArray(ref?.commodityNameList) ||
    !Array.isArray(ref?.measurementUnitList)
  )
    throw Error("MOA commodity directory unavailable");
  const agency = get(common)?.data?.orgList?.find(
    (o) => o.abbreviation === "DAM",
  );
  const retail = ref.priceTypeList?.find(
    (t) => t.org_id === (agency?.value ?? 13) && t.text_en === "Retail",
  );
  const commodities = new Map(ref.commodityNameList.map((x) => [x.value, x]));
  const measures = new Map(ref.measurementUnitList.map((x) => [x.value, x]));
  return {
    agency: clean(agency?.text_bn) || "কৃষি বিপণন অধিদপ্তর",
    retail: retail?.text_en,
    commodities,
    measures,
    markets: ref.marketList ?? [],
    scroll: get(scroll),
  };
}
const price = (v) => (/^\d+(?:\.\d+)?$/.test(String(v)) ? Number(v) : NaN);
export function retailRows(directory, rows, day, city, market) {
  if (!Array.isArray(rows)) return [];
  const summary = city === "portal";
  const data = new Map(
    rows
      .filter(
        (row) =>
          row &&
          (row.price_date === day || (!summary && row.price_date == null)),
      )
      .map((r) => [r.commodity_id, r]),
  );
  const out = [];
  for (const p of products) {
    for (const id of ids[p.id]) {
      const item = directory.commodities.get(id),
        row = data.get(id);
      if (!row || !clean(item?.text_bn)) continue;
      const [unit, english, divisor] = units[p.unit];
      const measure = directory.measures.get(unit);
      if (
        item.unit_retail !== unit ||
        measure?.text_en !== english ||
        (!summary && row.unit_retail !== unit)
      )
        continue;
      const lo = price(summary ? row.a_r_lowestPrice : row.r_lowestPrice);
      // "howest" is the spelling in daily-price-scroll.
      const hi = price(summary ? row.a_r_howestPrice : row.r_highestPrice);
      if (!(lo > 0 && hi >= lo && hi <= 100000)) continue;
      out.push({
        city,
        day,
        product: p.id,
        unit: p.unit,
        min: lo / divisor,
        max: hi / divisor,
        originalUnit: clean(measure.text_bn),
        original: [lo, hi],
        market,
        official: true,
        source: endpoints.portal,
        provider: "moa",
        agency: directory.agency,
        commodity: id,
        variety: clean(item.text_bn),
        alternative: p.id === "sugar" || p.id === "lentil",
      });
      break;
    }
  }
  return out;
}
export function scrollPrices(directory, day) {
  const s = directory.scroll;
  const rows = [
    ...(Array.isArray(s?.prevPrice) ? s.prevPrice : []),
    ...(Array.isArray(s?.data) ? s.data : []),
  ];
  return retailRows(directory, rows, day, "portal", "পোর্টালের খুচরা দর");
}
export async function cityPrices(directory, city, day) {
  if (!directory.retail || !Object.hasOwn(areas, city)) return [];
  const [district, ...urban] = areas[city];
  const markets = directory.markets.filter(
    (m) =>
      m.district_id === district &&
      urban.includes(m.upazila_id) &&
      Number.isInteger(m.value),
  );
  if (!markets.length) return [];
  const division = markets[0].division_id;
  if (
    !Number.isInteger(division) ||
    markets.some((m) => m.division_id !== division)
  )
    return [];
  const response = await request(endpoints.market, {
    division_id: [division],
    district_id: [district],
    upazila_id: urban,
    market_id: markets.map((m) => m.value),
    price_type_id: [directory.retail],
    select_type: "Daily",
    price_date: day,
    year: 0,
    month_id: 0,
    week_id: 0,
  });
  if (!response || (response.price_date && response.price_date !== day))
    return [];
  const label =
    markets.length === 1 ? clean(markets[0].text_bn) : "শহরভিত্তিক প্রতিবেদন";
  return retailRows(directory, response.data, day, city, label);
}
export async function ministryPrices(day, directory) {
  const ref = directory ?? (await loadDirectory());
  const prices = scrollPrices(ref, day);
  const cities = Object.keys(areas);
  for (let i = 0; i < cities.length; i += 2) {
    const results = await Promise.allSettled(
      cities.slice(i, i + 2).map((city) => cityPrices(ref, city, day)),
    );
    for (const [index, r] of results.entries()) {
      if (r.status === "fulfilled") prices.push(...r.value);
      else console.warn("MOA city report unavailable", cities[i + index], day);
    }
  }
  return prices;
}
