import test from "node:test";
import assert from "node:assert/strict";
import {
  endpoints,
  loadDirectory,
  scrollPrices,
  cityPrices,
  ministryPrices,
  retailRows,
} from "../scripts/moa.mjs";
import { mergePrices } from "../scripts/markets.mjs";

const day = "2026-12-13";
const catalog = {
  commodityNameList: [
    { value: 682, text_bn: "ডিম ফার্ম- লাল", unit_retail: 5 },
    { value: 1016, text_bn: "চাল -বোরো - মাঝারি", unit_retail: 2 },
    { value: 612, text_bn: "চাল -বোরো - হাইব্রিড - মাঝারি", unit_retail: 2 },
    { value: 760, text_bn: "চিনি- দেশী", unit_retail: 2 },
  ],
  measurementUnitList: [
    { value: 5, text_bn: "৪ পিছ", text_en: "4 Pieces" },
    { value: 2, text_bn: "কিলোগ্রাম", text_en: "Kilogram" },
  ],
  marketList: [
    {
      value: 51,
      district_id: 36,
      division_id: 5,
      upazila_id: 281,
      text_bn: "সিলেট সদর বাজার",
    },
    {
      value: 355,
      district_id: 36,
      division_id: 5,
      upazila_id: 273,
      text_bn: "বিয়ানীবাজার বাজার",
    },
  ],
  priceTypeList: [{ org_id: 13, text_en: "Retail" }],
};
const egg = {
  price_date: day,
  commodity_id: 682,
  a_r_lowestPrice: "42.00",
  a_r_howestPrice: "45.50",
  a_w_lowestPrice: "900",
  a_w_howestPrice: "950",
};
const cityRow = {
  commodity_id: 682,
  r_lowestPrice: "44",
  r_highestPrice: "48",
  unit_retail: 5,
};
function setup(t, fail = "") {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, body: options.body && JSON.parse(options.body) });
    if (url === fail) return new Response(null, { status: 503 });
    if (url === endpoints.common)
      return Response.json({
        success: true,
        data: {
          orgList: [{ value: 13, abbreviation: "DAM", text_bn: "পরীক্ষার উৎস" }],
        },
      });
    if (url === endpoints.catalog)
      return Response.json({ success: true, data: catalog });
    if (url === endpoints.scroll)
      return Response.json({
        success: true,
        data: [egg, { ...egg, commodity_id: 760 }],
        prevPrice: [
          { ...egg, price_date: "2026-12-10", a_r_lowestPrice: "40" },
        ],
        datasWholeSale: [{ ...egg, commodity_id: 612 }],
      });
    if (url === endpoints.market)
      return Response.json({ success: true, data: [cityRow] });
    throw Error("unexpected request");
  });
  return calls;
}
test("MOA scroll keeps date, agency and original retail units separate from the city report", async (t) => {
  const calls = setup(t);
  const directory = await loadDirectory();
  const rows = await ministryPrices(day, directory);
  assert.equal(calls.length, 4);
  assert.equal(rows.length, 3);
  const general = rows.find((a) => a.city === "portal" && a.product === "egg");
  assert.equal(general.agency, "পরীক্ষার উৎস");
  assert.deepEqual(general.original, [42, 45.5]);
  assert.equal(general.min, 10.5);
  assert.equal(general.max, 11.375);
  assert.equal(rows.find((a) => a.city === "sylhet").min, 11);
  const body = calls.find((c) => c.url === endpoints.market).body;
  assert.deepEqual(body.market_id, [51]);
  assert.deepEqual(body.price_type_id, ["Retail"]);
  assert.equal(body.price_date, day);
  assert.deepEqual(scrollPrices(directory, "2026-12-12"), []);
  assert.equal(scrollPrices(directory, "2026-12-10")[0].min, 10);
  const sugar = rows.find((a) => a.product === "sugar");
  assert.equal(sugar.alternative, true);
  const exact = { ...sugar, provider: undefined, alternative: false };
  assert.deepEqual(mergePrices(exact, sugar), [exact]);
  assert.deepEqual(mergePrices(rows, rows), rows);
});
test("unpublished dates, wrong units, reversed ranges and wholesale prices cannot become retail", async (t) => {
  setup(t);
  const d = await loadDirectory();
  for (const changes of [
    { price_date: "2026-12-10" },
    { unit_retail: 2 },
    { r_highestPrice: null },
    { r_lowestPrice: "0" },
    { r_lowestPrice: 49 },
    { r_lowestPrice: null, w_lowestPrice: "1200" },
    { commodity_id: 100000 },
  ]) {
    assert.deepEqual(
      retailRows(d, [{ ...cityRow, ...changes }], day, "sylhet", "বাজার"),
      [],
    );
  }
  assert.deepEqual(await cityPrices(d, "dhaka", day), []);
  assert.deepEqual(
    retailRows(d, [{ ...egg, price_date: undefined }], day, "portal", ""),
    [],
  );
});
test("a failed portal request leaves independently reported city prices available", async (t) => {
  setup(t, endpoints.scroll);
  const rows = await ministryPrices(day);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].city, "sylhet");
});
