import { mergeTasteProfiles } from "@/lib/preferences/engine";
import {
  deleteUserData,
  getScopedStorageKey,
  hasStoredBeenThere,
  hasStoredTripBrief,
  loadBeenThere,
  loadOnboarded,
  loadSavedTrips,
  loadTasteProfile,
  loadTripBrief,
  readStoredJson,
  saveBeenThere,
  saveOnboarded,
  saveSavedTrips,
  saveTasteProfile,
  saveTripBrief,
} from "@/lib/preferences/storage";
import type { ItineraryCard } from "@/types/travel";

/*
 * Drift works without an account, so a browser can hold a visitor's data next to
 * the data of one or more accounts. They never mix by themselves: a shared
 * computer cannot tell whose trips a visitor saved. After signing in, the person
 * is asked, and only a yes moves the visitor's data into the account.
 */

/** What a visitor left in this browser that the account could take over. Null if nothing. */
export function findVisitorData(
  email: string
): { tripCount: number; hasCountries?: boolean } | null {
  const tripCount = loadSavedTrips().length;
  const known = loadBeenThere(email).countries;
  const hasCountries = loadBeenThere().countries.some((code) => !known.includes(code));
  const hasNews =
    hasCountries ||
    tripCount > 0 ||
    loadTasteProfile().totalSwipes > 0 ||
    (hasStoredTripBrief() && !hasStoredTripBrief(email));
  return hasNews ? { tripCount, ...(hasCountries ? { hasCountries } : {}) } : null;
}

function isSameTrip(a: ItineraryCard, b: ItineraryCard): boolean {
  return JSON.stringify({ ...a, id: "" }) === JSON.stringify({ ...b, id: "" });
}

/** Keeps every trip. An id says nothing about budget or travelers, so it can be taken already. */
function joinTrips(
  accountTrips: ItineraryCard[],
  visitorTrips: ItineraryCard[]
): ItineraryCard[] {
  const added: ItineraryCard[] = [];
  for (const trip of visitorTrips) {
    const known = [...accountTrips, ...added];
    if (known.some((other) => isSameTrip(other, trip))) continue;
    let id = trip.id;
    for (let n = 2; known.some((other) => other.id === id); n += 1) {
      id = `${trip.id}-${n}`;
    }
    added.push({ ...trip, id });
  }
  return [...added, ...accountTrips];
}

/** Every marked country counts. The account's own switch wins. */
function moveBeenThere(email: string): boolean {
  if (!hasStoredBeenThere()) return true;
  const account = loadBeenThere(email);
  const visitor = loadBeenThere();
  return saveBeenThere(
    {
      countries: [...account.countries, ...visitor.countries],
      onlyNew: hasStoredBeenThere(email) ? account.onlyNew : visitor.onlyNew,
    },
    email
  );
}

/**
 * Moves the visitor's trips and taste into an account. The account's own trip
 * settings win. Returns false, with the visitor's data untouched, if the browser
 * refused to store something.
 */
export function moveVisitorDataToAccount(email: string): boolean {
  const isStored =
    saveSavedTrips(joinTrips(loadSavedTrips(email), loadSavedTrips()), email) &&
    moveBeenThere(email) &&
    (hasStoredTripBrief(email) ||
      !hasStoredTripBrief() ||
      (saveTripBrief(loadTripBrief(), email) &&
        saveOnboarded(loadOnboarded() || loadOnboarded(email), email))) &&
    // Last, because repeating this step after a failure would count swipes twice.
    saveTasteProfile(
      mergeTasteProfiles(loadTasteProfile(email), loadTasteProfile()),
      email
    );
  if (isStored) deleteUserData(null);
  return isStored;
}

/** True if any account has saved trips in this browser. Says nothing about whose they are. */
export function hasAccountTrips(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const prefix = getScopedStorageKey("saved");
    const suffix = prefix.slice(prefix.indexOf(":"));
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (!key?.startsWith("drift:u:") || !key.endsWith(suffix)) continue;
      const trips = readStoredJson(key);
      if (Array.isArray(trips) && trips.length > 0) return true;
    }
  } catch {
    // Storage is blocked, so there is nothing to find
  }
  return false;
}
