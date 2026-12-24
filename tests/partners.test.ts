import assert from "node:assert/strict";
import { test } from "node:test";
import { PARTNERS, outgoingLink } from "@/lib/booking/partners";

const partner = { name: "Example Stays", hosts: ["www.stays.test"], params: { aid: "42" } };

test("partner links are switched off", () => {
  assert.deepEqual(PARTNERS, []);
  const url = "https://www.google.com/travel/hotels?q=a%20b&x=1";
  assert.deepEqual(outgoingLink(url), { url });
});

test("a partner only touches its own links, and is always named", () => {
  assert.deepEqual(outgoingLink("https://www.stays.test/a?x=1", [partner]), {
    url: "https://www.stays.test/a?x=1&aid=42",
    partner: "Example Stays",
  });
  for (const url of [
    "https://www.stays.test.evil.test/",
    "https://stays.test/",
    "http://www.stays.test/",
    "not a link",
  ]) {
    assert.deepEqual(outgoingLink(url, [partner]), { url });
  }
});
