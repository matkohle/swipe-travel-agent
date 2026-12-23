import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import {
  deleteUserData,
  getScopedStorageKey,
  loadApiKeys,
  loadKeySetupDone,
  loadOnboarded,
  saveApiKeys,
  saveKeySetupDone,
  saveOnboarded,
  saveTripBrief,
  DEFAULT_TRIP_BRIEF,
} from "@/lib/preferences/storage";

const stored = new Map<string, string>();

beforeEach(() => {
  stored.clear();
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      localStorage: {
        getItem: (key: string) => stored.get(key) ?? null,
        setItem: (key: string, value: string) => stored.set(key, value),
        removeItem: (key: string) => stored.delete(key),
      },
    },
  });
});

afterEach(() => {
  Reflect.deleteProperty(globalThis, "window");
});

function fillAccount(email: string) {
  saveApiKeys({ serpApiKey: "fake-key" }, email);
  saveTripBrief(DEFAULT_TRIP_BRIEF, email);
  saveOnboarded(true, email);
  saveKeySetupDone(email);
  for (const slot of ["taste", "saved", "provider"] as const) {
    stored.set(getScopedStorageKey(slot, email), "[]");
  }
}

test("deleting an account removes all of its data and nobody else's", () => {
  fillAccount("a@example.test");
  fillAccount("b@example.test");
  assert.equal(stored.size, 14);

  deleteUserData("A@example.test ");

  assert.equal(stored.size, 7);
  assert.deepEqual(loadApiKeys("a@example.test"), {});
  assert.equal(loadOnboarded("a@example.test"), false);
  assert.equal(loadApiKeys("b@example.test").serpApiKey, "fake-key");
});

test("the key setup is remembered per person", () => {
  assert.equal(loadKeySetupDone("a@example.test"), false);
  saveKeySetupDone("a@example.test");
  assert.equal(loadKeySetupDone("a@example.test"), true);
  assert.equal(loadKeySetupDone("b@example.test"), false);
});
