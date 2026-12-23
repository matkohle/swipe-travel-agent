import type { FlightSearchSpec } from "@/types/travel";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const IATA_RE = /^[A-Z]{3}$/;

function encodeVarint(value: number): number[] {
  const bytes: number[] = [];
  let v = value >>> 0;
  while (v >= 0x80) {
    bytes.push((v & 0x7f) | 0x80);
    v >>>= 7;
  }
  bytes.push(v);
  return bytes;
}

function encodeTag(fieldNumber: number, wireType: 0 | 2): number[] {
  return encodeVarint((fieldNumber << 3) | wireType);
}

function encodeVarintField(fieldNumber: number, value: number): number[] {
  return [...encodeTag(fieldNumber, 0), ...encodeVarint(value)];
}

function encodeBytesField(fieldNumber: number, payload: number[]): number[] {
  return [
    ...encodeTag(fieldNumber, 2),
    ...encodeVarint(payload.length),
    ...payload,
  ];
}

function encodeStringField(fieldNumber: number, text: string): number[] {
  const encoded = Array.from(new TextEncoder().encode(text));
  return encodeBytesField(fieldNumber, encoded);
}

function encodeAirport(iata: string): number[] {
  // message Airport { int32 place_type = 1; string code = 2; }
  return [...encodeVarintField(1, 1), ...encodeStringField(2, iata)];
}

function encodeFlightLeg(
  date: string,
  originIata: string,
  destinationIata: string
): number[] {
  // message FlightData { string date = 2; Airport from = 13; Airport to = 14; }
  return [
    ...encodeStringField(2, date),
    ...encodeBytesField(13, encodeAirport(originIata)),
    ...encodeBytesField(14, encodeAirport(destinationIata)),
  ];
}

function toBase64Url(bytes: number[]): string {
  const uint8 = Uint8Array.from(bytes);
  let base64: string;

  if (typeof Buffer !== "undefined") {
    base64 = Buffer.from(uint8).toString("base64");
  } else {
    let binary = "";
    for (const byte of uint8) {
      binary += String.fromCharCode(byte);
    }
    base64 = btoa(binary);
  }

  return base64.replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

/** Google's trip type codes in the `tfs` payload (field 19). */
const TRIP_TYPE_CODES: Record<FlightSearchSpec["tripType"], number> = {
  "round-trip": 1,
  "one-way": 2,
  "multi-city": 3,
};

/**
 * Encodes a flight search into Google's native protobuf `tfs=` format, so the link opens
 * the exact airports, dates and passenger count. Returns null if a leg is malformed.
 */
export function buildGoogleFlightsTfsUrl(
  search: FlightSearchSpec
): string | null {
  const legs = search.legs.map((leg) => ({
    from: leg.originIata.trim().toUpperCase(),
    to: leg.destinationIata.trim().toUpperCase(),
    date: leg.date.trim(),
  }));
  if (
    legs.length === 0 ||
    legs.some(
      ({ from, to, date }) =>
        !IATA_RE.test(from) || !IATA_RE.test(to) || !ISO_DATE_RE.test(date)
    )
  ) {
    return null;
  }

  const travelers = Math.min(9, Math.max(1, Math.round(search.travelers)));
  const infoBytes: number[] = [
    ...encodeVarintField(1, 28),
    ...encodeVarintField(2, 2),
  ];
  for (const { from, to, date } of legs) {
    infoBytes.push(...encodeBytesField(3, encodeFlightLeg(date, from, to)));
  }
  // Field 8: repeated Passenger enum (1 = ADULT)
  for (let i = 0; i < travelers; i++) {
    infoBytes.push(...encodeVarintField(8, 1));
  }
  // Field 9: Seat (1 = Economy)
  infoBytes.push(...encodeVarintField(9, 1));
  infoBytes.push(...encodeVarintField(19, TRIP_TYPE_CODES[search.tripType]));

  const tfs = toBase64Url(infoBytes);
  // Without "/search", Google drops the airports of one-way and multi-city trips.
  return `https://www.google.com/travel/flights/search?tfs=${encodeURIComponent(
    tfs
  )}&hl=en&curr=${encodeURIComponent(search.currency)}`;
}
