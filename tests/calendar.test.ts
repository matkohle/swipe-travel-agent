import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { DESTINATIONS } from "@/data/destinations";
import { calendarFileName, tripCalendar } from "@/lib/trip/calendar";
import { addDays, planDates } from "@/lib/trip/dates";
import { sharedPlaces, togetherBrief } from "@/lib/together/places";
import type { ItineraryCard } from "@/types/travel";

const PARIS = { city: "Paris", iata: "CDG", currency: "EUR" as const };
const cardsFor = (startDate: string, endDate: string) =>
  sharedPlaces(
    DESTINATIONS.map((place) => place.iata),
    togetherBrief({ timeframeMode: "exact", startDate, endDate }, PARIS)
  ).map(({ card }) => card);
const unfold = (text: string) => text.replaceAll("\r\n ", "");
const events = (text: string) =>
  unfold(text)
    .split("BEGIN:VEVENT\r\n")
    .slice(1)
    .map((block) =>
      Object.fromEntries(
        block
          .split("\r\n")
          .filter((line) => line.includes(":"))
          .map((line) => [line.slice(0, line.indexOf(":")), line.slice(line.indexOf(":") + 1)])
      )
    );

describe("dates of a plan", () => {
  test("cross the end of a month, a year and the clock change", () => {
    assert.equal(addDays("2027-12-30", 3), "2028-01-02");
    assert.equal(addDays("2028-02-28", 1), "2028-02-29");
    assert.equal(addDays("2027-03-27", 2), "2027-03-29");
  });

  test("name one day or several", () => {
    const day = { title: "x", summary: "x", neighborhoods: [], activityIds: [] };
    assert.equal(planDates({ ...day, day: 1 }, "2027-01-15").label, "Fri, Jan 15");
    assert.equal(
      planDates({ ...day, day: 3, lastDay: 5 }, "2027-01-15").label,
      "Sun, Jan 17 to Tue, Jan 19"
    );
  });
});

describe("a trip as a calendar file", () => {
  test("covers the trip and stays inside it, for every place", () => {
    for (const card of cardsFor("2027-06-10", "2027-06-20")) {
      const [trip, ...days] = events(tripCalendar(card));
      assert.equal(trip["DTSTART;VALUE=DATE"], "20270610");
      assert.equal(trip["DTEND;VALUE=DATE"], "20270621");
      assert.equal(days.length, card.dayByDay.length);
      for (const day of days) {
        assert.ok(day["DTSTART;VALUE=DATE"] >= "20270610", card.destinationCity);
        assert.ok(day["DTEND;VALUE=DATE"] <= "20270621", card.destinationCity);
        assert.ok(day["DTSTART;VALUE=DATE"] < day["DTEND;VALUE=DATE"], card.destinationCity);
      }
      const uids = [trip, ...days].map((entry) => entry.UID);
      assert.equal(new Set(uids).size, uids.length);
    }
  });

  test("says that nothing is booked, and gives no times", () => {
    const text = unfold(tripCalendar(cardsFor("2027-06-10", "2027-06-15")[0]));
    assert.match(text, /Nothing is booked/);
    assert.match(text, /STATUS:TENTATIVE/);
    assert.doesNotMatch(text, /DTSTART:/);
  });

  test("keeps lines under 75 bytes and hides separators in the text", () => {
    const [card] = cardsFor("2027-06-10", "2027-06-15");
    const odd: ItineraryCard = {
      ...card,
      destinationCity: "Málaga; Köln, 東京東京東京東京東京東京東京東京東京東京",
      dayByDay: [
        { ...card.dayByDay[0], title: "One\nEND:VCALENDAR", summary: "a\\b; c, d\r\ne".repeat(20) },
      ],
    };
    const text = tripCalendar(odd);
    for (const line of text.split("\r\n")) assert.ok(Buffer.byteLength(line) <= 75, line);
    assert.equal(text.match(/^END:VCALENDAR/gm)?.length, 1);
    assert.match(unfold(text), /Málaga\\; Köln\\, 東京/);
    assert.doesNotMatch(text.replaceAll("\r\n", ""), /[\r\n]/);
  });

  test("leaves out days after the end of the trip", () => {
    const [card] = cardsFor("2027-06-10", "2027-06-12");
    const long = { ...card, dayByDay: [1, 2, 9].map((day) => ({ ...card.dayByDay[0], day, lastDay: undefined })) };
    assert.equal(events(tripCalendar(long)).length, 3);
  });

  test("has a plain file name", () => {
    const [card] = cardsFor("2027-06-10", "2027-06-12");
    assert.equal(
      calendarFileName({ ...card, destinationCity: "São Paulo & Río/.." }),
      "drift-sao-paulo-rio-2027-06-10.ics"
    );
  });
});
