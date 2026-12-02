import assert from "node:assert/strict";
import { test } from "node:test";
import { cardRequests } from "../server/dashboard-api.mjs";

const columns = [{ id: "price", label: "Price", kind: "text", layer: "Price", maxLength: 12 }];
const campaign = {
  config: { columns },
  version: { id: "v-template", projectId: "p1" },
  versions: new Map([["slam", { id: "v-slam", projectId: "p1" }]]),
  layerIds: new Map([["Price", "/layers/3"]]),
  texts: new Map([["Price", "$9"]]),
};
const saved = (names) => ({ variationNames: async (projectId, prefix) => (assert.equal(prefix, "card-"), new Set(names)) });

test("new cards are made by one batch of variations per motion, from that motion's version, and one batch renders every card", async () => {
  const rows = [
    { name: "Veggie", price: "$11", effect: "slam" },
    { name: "Classic", price: "$9" },
    { name: "Spicy", price: "$12", effect: "slam" },
  ];

  const requests = await cardRequests(saved([]), campaign, rows);

  assert.deepEqual(requests, [
    { kind: "variations", path: "/v1/projects/p1/variations/batch", body: { fromVersionId: "v-slam", variations: [
      { name: "card-veggie", replacements: [{ layer: "/layers/3", text: "$11" }], message: "Veggie" },
      { name: "card-spicy", replacements: [{ layer: "/layers/3", text: "$12" }], message: "Spicy" },
    ] } },
    { kind: "variations", path: "/v1/projects/p1/variations/batch", body: { fromVersionId: "v-template", variations: [
      { name: "card-classic", message: "Classic" },
    ] } },
    { kind: "render", path: "/v1/projects/p1/renders/batch", body: { renders: [
      { variation: "card-veggie", name: "Veggie", format: "hls", quality: "high" },
      { variation: "card-classic", name: "Classic", format: "hls", quality: "high" },
      { variation: "card-spicy", name: "Spicy", format: "hls", quality: "high" },
    ] } },
  ]);
});

test("a card that is already a variation gets a partial edit that starts again from its motion's version", async () => {
  const requests = await cardRequests(saved(["card-veggie"]), campaign, [{ name: "Veggie", price: "$10", effect: "slam" }]);

  assert.deepEqual(requests.map((r) => r.kind), ["edit", "render"]);
  assert.deepEqual(requests[0], {
    kind: "edit",
    path: "/v1/projects/p1/versions",
    body: { variation: "card-veggie", restoreFromVersionId: "v-slam", replacements: [{ layer: "/layers/3", text: "$10" }], message: "Veggie" },
  });
});
