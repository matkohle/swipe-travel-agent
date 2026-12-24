import assert from "node:assert/strict";
import { test } from "node:test";
import { DESTINATIONS, activitiesIn, daysIn, destinationByIata } from "@/data/destinations";
import { DestinationSchema, PhotoSchema } from "@/data/destinations/schema";
import { AIRPORT_COORDINATES } from "@/lib/constants/airportCoordinates";
import { regionOfAirport } from "@/lib/constants/airports";
import { cardPhoto } from "@/lib/constants/images";
import { generateOfflineBatch } from "@/lib/demo/offlineData";
import { DEFAULT_TRIP_BRIEF } from "@/lib/preferences/storage";
import { estimateStay } from "@/lib/pricing/stay";
import { cityCostLevel } from "@/lib/pricing/cityCosts";
import { RegionPreferenceSchema, TripKindSchema, kindsOf, type TripBrief } from "@/types/travel";

const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const WATER = /swim|snorkel|\bdip\b|surf lesson|bathe/i;
const EVERY = DESTINATIONS.length;
const january: TripBrief = {
  ...DEFAULT_TRIP_BRIEF,
  originCity: "Munich",
  originIata: "MUC",
  timeframeMode: "exact",
  startDate: "2027-01-12",
  endDate: "2027-01-19",
  tripKinds: ["beach"],
};
const search = (brief: TripBrief, count = EVERY) =>
  generateOfflineBatch({ brief, excludeDestinations: [], count, batchIndex: 0 }).itineraries;

test("every entry is valid", () => {
  for (const { region, photo, ...entry } of DESTINATIONS) {
    DestinationSchema.parse(entry);
    PhotoSchema.parse(photo);
    assert.ok(region);
    const ids = entry.activities.map((activity) => activity.id);
    assert.equal(new Set(ids).size, ids.length, entry.slug);
    for (const id of ids) assert.ok(entry.days.some((day) => day.activities.includes(id)), `${entry.slug}: ${id} unused`);
    for (const day of entry.days) {
      for (const id of day.activities) assert.ok(ids.includes(id), `${entry.slug}: ${id}`);
    }
  }
});

test("enough places for every region and kind", () => {
  assert.ok(EVERY >= 60);
  for (const region of RegionPreferenceSchema.options.filter((r) => r !== "anywhere")) {
    assert.ok(DESTINATIONS.filter((p) => p.region === region).length >= 6, region);
  }
  for (const kind of TripKindSchema.options) {
    assert.ok(DESTINATIONS.filter((p) => p.kinds.includes(kind)).length >= 10, kind);
  }
});

test("slugs and airports are unique, and every airport is known", () => {
  assert.equal(new Set(DESTINATIONS.map((p) => p.slug)).size, EVERY);
  assert.equal(new Set(DESTINATIONS.map((p) => p.iata)).size, EVERY);
  for (const place of DESTINATIONS) {
    assert.ok(AIRPORT_COORDINATES[place.iata], place.iata);
    assert.equal(regionOfAirport(place.iata), place.region, place.iata);
    assert.ok(cityCostLevel(place.city, place.country), place.country);
  }
});

test("every photo names its author and an allowed licence", () => {
  for (const { slug, photo } of DESTINATIONS) {
    assert.match(photo.url, /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/\w\/\w\w\/[^/?]+\.jpe?g$/i, slug);
    assert.match(photo.page, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/, slug);
    assert.match(photo.license, /^(CC0|Public domain|CC BY(-SA)? )/, slug);
    assert.doesNotMatch(photo.license, /NC|ND/, slug);
    assert.ok(photo.author && photo.licenseUrl.startsWith("https://"), slug);
    assert.ok(photo.width >= 1600 && photo.width > photo.height, slug);
  }
  assert.equal(new Set(DESTINATIONS.map((p) => p.photo.url)).size, EVERY);
});

test("out of swim season nothing mentions swimming", () => {
  for (const place of DESTINATIONS) {
    const always = [place.tagline, place.contrast, ...place.tags].join(" ");
    for (const month of MONTHS) {
      if (place.swimMonths?.includes(month)) continue;
      const plan = JSON.stringify([activitiesIn(place, month), daysIn(place, month).map(({ title, text }) => [title, text])]);
      assert.doesNotMatch(`${plan} ${always}`, WATER, `${place.slug} in month ${month}`);
    }
  }
});

test("a party place has an evening out in every month", () => {
  for (const place of DESTINATIONS.filter((p) => p.kinds.includes("party"))) {
    for (const month of MONTHS) {
      const nights = activitiesIn(place, month).filter((a) => a.night && a.time === "Evening");
      assert.ok(nights.length > 0, place.slug);
      assert.ok(daysIn(place, month).some((day) => day.activities.includes(nights[0].id)), place.slug);
    }
  }
});

test("a January beach search from Munich shows beaches in season, near and far", () => {
  const warm = search(january, 8).filter(
    (card) =>
      kindsOf(card).includes("beach") &&
      destinationByIata(card.destinationIata)!.swimMonths!.includes(1)
  );
  assert.ok(warm.length >= 5, String(warm.length));
  const flights = new Set(warm.map((card) => card.flight.durationText));
  assert.ok(flights.size >= 4);
  assert.ok(warm.some((card) => /January is one of its good months/.test(card.whyThisFits)));
});

test("only months from the data are called good", () => {
  for (const card of search({ ...january, tripKinds: [] })) {
    const place = destinationByIata(card.destinationIata)!;
    const claim = /January is (not )?one of its good months/.exec(card.whyThisFits);
    if (claim) assert.equal(claim[1] === undefined, place.bestMonths.includes(1), place.slug);
  }
});

test("prices do not depend on the budget", () => {
  const priced = (totalBudget: number) =>
    Object.fromEntries(
      search({ ...january, totalBudget })
        .map((card) => [card.destinationIata, [card.flight.price, ...card.stayOptions!.map((stay) => stay.price), ...card.activities.map((a) => a.price)]])
        .sort()
    );
  assert.deepEqual(priced(100), priced(20_000));
});

test("places of one cost level do not all cost the same", () => {
  const night = (city: string, country: string) =>
    estimateStay({ city, country, comfortLevel: "comfortable", currency: "EUR" }).amount;
  const three = [night("Split & Hvar", "Croatia"), night("Kraków", "Poland"), night("Prague", "Czechia")];
  assert.equal(new Set(three).size, 3, String(three));
  for (const level of ["low", "moderate", "high"] as const) {
    const amounts = DESTINATIONS.filter((p) => cityCostLevel(p.city, p.country) === level).map((p) =>
      night(p.city, p.country)
    );
    assert.ok(new Set(amounts).size >= amounts.length / 3, level);
  }
});

test("a trip saved with an earlier photo shows the credited one", () => {
  const porto = cardPhoto({
    destinationCity: "Porto",
    heroImageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e5/a.jpg/3840px-a.jpg",
    heroImageAlt: "old",
  });
  assert.ok(porto.credit);
  const other = cardPhoto({ destinationCity: "Atlantis", heroImageUrl: "data:,x", heroImageAlt: "old" });
  assert.equal(other.credit, undefined);
  assert.equal(other.url, "data:,x");
});
