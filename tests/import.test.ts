import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { isCountryCode } from "@/data/countries";
import { AIRPORT_BY_IATA, COUNTRY_BY_CITY } from "@/lib/import/airports";
import { findCountries } from "@/lib/import/findCountries";
import { MAX_IMPORT_BYTES, readImportFile, readImportText } from "@/lib/import/readImport";

const NOW = new Date("2026-06-15T12:00:00Z");
const codes = (text: string) => findCountries(text).map((found) => found.code).sort();
const evidence = (text: string, code: string) =>
  findCountries(text).find((found) => found.code === code)?.evidence;

const event = (...lines: string[]) => ["BEGIN:VEVENT", ...lines, "END:VEVENT"];
const calendar = (...events: string[][]) =>
  ["BEGIN:VCALENDAR", "VERSION:2.0", ...events.flat(), "END:VCALENDAR", ""].join("\r\n");
const read = (text: string) => {
  const result = readImportText(text, NOW);
  assert.equal(result.problem, null);
  return { ...result, codes: result.countries.map((found) => found.code).sort() };
};

describe("airports", () => {
  test("every airport and city belongs to a country in the list", () => {
    for (const [iata, { code, city }] of AIRPORT_BY_IATA) {
      assert.match(iata, /^[A-Z]{3}$/);
      assert.ok(isCountryCode(code), iata);
      assert.match(city, /^\p{Lu}/u, iata);
    }
    for (const [city, code] of COUNTRY_BY_CITY) assert.ok(isCountryCode(code), city);
  });
});

describe("pasted text", () => {
  test("a flight confirmation gives both ends with the airport as evidence", () => {
    const text = [
      "Booking confirmation",
      "Your booking code: X7K2PQ",
      "LH1790  MUC 10:30  LIS 12:45",
      "LH1791  LIS 13:30  MUC 17:40",
      "Total: 231.40 EUR incl. VAT. See the PDF.",
    ].join("\n");
    assert.deepEqual(codes(text), ["DE", "PT"]);
    assert.deepEqual(evidence(text, "PT"), ["LIS, Lisbon"]);
  });

  test("codes are read in the usual ways to write a route", () => {
    for (const route of [
      "MUC-LIS", "MUC → LIS", "MUC – LIS", "MUC/LIS", "MUC to LIS", "MUC -> LIS",
      "LH1234 MUC LIS", "Munich (MUC) Lisbon (LIS)", "From: MUC\nTo: LIS",
    ]) {
      assert.deepEqual(codes(route), ["DE", "PT"], route);
    }
    assert.deepEqual(codes("MUC-LIS-MUC"), ["DE", "PT"]);
    assert.deepEqual(codes("MUC-QQQ"), ["DE"]);
    assert.deepEqual(codes("QQQ-LIS"), ["PT"]);
  });

  test("codes that are also words count on a flight only", () => {
    assert.deepEqual(codes("BA1394 LHR MAN"), ["GB"]);
    assert.deepEqual(codes("Flight HAM-MAN"), ["DE", "GB"]);
    assert.deepEqual(codes("FRA-DEL"), ["DE", "IN"]);
    assert.deepEqual(codes("THE MAN AND THE SEA. ADD PER DEN (CAN) 10:30"), []);
    assert.deepEqual(codes("Your OTP FOR today is 123456. SSH, TLS and SVG."), []);
  });

  test("a hotel confirmation is read by city and country", () => {
    const text = "Your stay is confirmed\nCasa do Sol\nRua Augusta 12, 1100-053 Lisboa, Portugal\nCheck-in 15:00";
    assert.deepEqual(codes(text), ["PT"]);
    assert.deepEqual(evidence(text, "PT"), ["Lisboa"]);
    assert.deepEqual(evidence("Hotel Sol, Coimbra, Portugal", "PT"), ["Hotel Sol, Coimbra, Portugal"]);
  });

  test("a country in a company footer or passport line is only a maybe", () => {
    const found = findCountries(
      "Hotel Sol, Lisbon\n\nBookings B.V.\nMain Street 1\n1017 CE Amsterdam, Netherlands\n\nNationality: Austria"
    );
    assert.deepEqual(
      found.map(({ code, isLikely }) => [code, isLikely]),
      [["PT", true], ["AT", false], ["NL", false]]
    );
  });

  test("ordinary capitals, words and names are not places", () => {
    for (const text of [
      "THE TOTAL IN EUR AND USD INCL. VAT, SEE PDF OR ICS",
      "Contact us. Have a nice day. Nice to meet you!",
      "Split payment. Family Reunion. Gender: Male",
      "Passenger: Jordan Miller, Chad Smith and Florence Hill",
      "Operated by Air France, Emirates, Oman Air and Singapore Airlines",
      "Bank of America. Time zone: Europe/Berlin",
      "https://example.com/Portugal/Lisbon mail Lisbon@example.com",
      "Ko Phi Phi Island",
    ]) {
      assert.deepEqual(codes(text), [], text);
    }
  });

  test("words that are also places count when a place is meant", () => {
    assert.deepEqual(codes("Your flight to Nice"), ["FR"]);
    assert.deepEqual(codes("Three nights in Split."), ["HR"]);
    assert.deepEqual(codes("Amman, Jordan"), ["JO"]);
    assert.deepEqual(codes("Hotel in Georgia"), ["GE"]);
    assert.deepEqual(codes("Atlanta, Georgia"), ["US"]);
    assert.deepEqual(codes("Newark, New Jersey"), ["US"]);
    assert.deepEqual(codes("Belfast, Northern Ireland"), ["GB"]);
  });

  test("a city that is its own entry counts as that entry", () => {
    assert.deepEqual(codes("Flight FRA-HKG"), ["DE", "HK"]);
    assert.deepEqual(codes("Hotel in Mexico City"), ["MX"]);
  });

  test("German and accented names", () => {
    assert.deepEqual(codes("Flug von München nach Lissabon"), ["DE", "PT"]);
    assert.deepEqual(codes("Hotel in Österreich, danach Griechenland"), ["AT", "GR"]);
    assert.deepEqual(codes("Urlaub in Island"), ["IS"]);
    assert.deepEqual(codes("Abidjan, Co\u0302te d\u2019Ivoire"), ["CI"]);
    assert.deepEqual(codes("Unterkunft: Ko\u0308ln"), ["DE"]);
  });
});

describe("calendar", () => {
  test("folded and escaped lines are put together again", () => {
    const { codes: found, countries } = read(
      calendar(
        event("DTSTART;TZID=Europe/Berlin:20250501T103000", "SUMMARY:Flight MUC-L", " IS", "LOCATION:Munich\\, Ger", "\tmany"),
        event("DTSTART;VALUE=DATE:20240810", "SUMMARY;LANGUAGE=en:Holiday", "DESCRIPTION:Day one\\nHotel in Kra", " ków\\; breakfast")
      )
    );
    assert.deepEqual(found, ["DE", "PL", "PT"]);
    assert.deepEqual(countries.find(({ code }) => code === "PT")?.evidence, ["LIS, Lisbon"]);
  });

  test("future, cancelled and undated events are left out and counted", () => {
    const { codes: found, skipped } = read(
      calendar(
        event("DTSTART:20250501T100000Z", "SUMMARY:Hotel in Lisbon"),
        event("DTSTART:20260615T120001Z", "SUMMARY:Hotel in Rome"),
        event("DTSTART:20250501T100000Z", "SUMMARY:Hotel in Paris", "STATUS:CANCELLED"),
        event("DTSTART:20250501T100000Z", "SUMMARY:Canceled: Hotel in Oslo"),
        event("DTSTART:soon", "SUMMARY:Hotel in Tokyo")
      )
    );
    assert.deepEqual(found, ["PT"]);
    assert.deepEqual(skipped, { future: 1, cancelled: 2, undated: 1 });
  });

  test("a cancelled calendar holds no trips", () => {
    const text = calendar(event("DTSTART:20250501", "SUMMARY:Hotel in Rome")).replace("VERSION:2.0", "METHOD:CANCEL");
    assert.deepEqual(read(text).codes, []);
  });

  test("reminders, time zones and organisers are not read", () => {
    const { codes: found } = read(
      calendar(
        ["BEGIN:VTIMEZONE", "TZID:Paris", "BEGIN:STANDARD", "DTSTART:19701025T030000", "END:STANDARD", "END:VTIMEZONE"],
        event(
          "DTSTART:20250501T100000Z", "ORGANIZER;CN=\"Rome: Office\":mailto:a@example.test",
          "BEGIN:VALARM", "DESCRIPTION:Hotel in Tokyo", "END:VALARM", "SUMMARY:Hotel in Lisbon"
        )
      )
    );
    assert.deepEqual(found, ["PT"]);
  });

  test("line ends of any kind work", () => {
    const text = calendar(event("DTSTART:20250501T100000Z", "SUMMARY:Hotel in Lis", " bon"));
    for (const end of ["\r\n", "\n", "\r"]) {
      assert.deepEqual(read(text.replaceAll("\r\n", end)).codes, ["PT"], JSON.stringify(end));
    }
    assert.deepEqual(codes("MUC-LIS\r\nHotel in Rome\r\n"), ["DE", "IT", "PT"]);
  });

  test("a calendar that breaks off keeps its whole events", () => {
    const whole = calendar(event("DTSTART:20250501T100000Z", "SUMMARY:Hotel in Lisbon"));
    const cut = whole.replace("END:VCALENDAR", "BEGIN:VEVENT\r\nDTSTART:2025");
    assert.deepEqual(read(cut).codes, ["PT"]);
    assert.deepEqual(readImportText("BEGIN:VCALENDAR\r\nBEGIN:VEV", NOW), { problem: "unreadable" });
    assert.deepEqual(read(calendar()).codes, []);
  });
});

describe("files and limits", () => {
  const problem = async (content: BlobPart, name: string, type = "") =>
    (await readImportFile(new File([content], name, { type }), NOW)).problem;

  test("each wrong file has its own answer", async () => {
    assert.equal(await problem("%PDF-1.7", "ticket.pdf", "application/pdf"), "wrong-file");
    assert.equal(await problem("hello", "trips.ics"), "unreadable");
    assert.equal(await problem("a\0b", "trips.txt"), "unreadable");
    assert.equal(await problem("", "trips.ics"), "empty");
    assert.equal(await problem("a".repeat(MAX_IMPORT_BYTES + 1), "trips.txt"), "too-large");
    assert.equal(await problem(calendar(), "trips.ics"), null);
    assert.equal(await problem("MUC-LIS", "trips.txt", "text/plain"), null);
    assert.equal(readImportText(" \n", NOW).problem, "empty");
    assert.equal(readImportText("a".repeat(MAX_IMPORT_BYTES + 1), NOW).problem, "too-large");
  });

  test("text made to be slow is still read quickly", () => {
    let distinct = "";
    for (let i = 0; distinct.length < 200_000; i++) distinct += `S${i.toString(36)} `;
    for (const [name, text] of Object.entries({
      distinct,
      ...Object.fromEntries(
        ["A", " ", "<", "@", "a@", "MUC ", "MUC-", "Saint ", "Congo ", "\n ", "é", "(", "1:"].map((part) => [
          part,
          part.repeat(Math.floor(200_000 / part.length)),
        ])
      ),
    })) {
      for (const source of [text, `BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART:20250101\nSUMMARY:${text}\nEND:VEVENT\nEND:VCALENDAR`]) {
        const start = performance.now();
        readImportText(source, NOW);
        const took = performance.now() - start;
        assert.ok(took < 3000, `${name.slice(0, 8)} took ${took} ms`);
      }
    }
  });
});
