import type { Currency } from "@/types/travel";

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

/**
 * Encodes a Google Flights round-trip search into Google's native protobuf `tfs=` query format
 * so clicking opens exact origin/destination IATA codes, outbound/return dates, and passenger count.
 */
export function buildGoogleFlightsTfsUrl(params: {
  originIata: string;
  destinationIata: string;
  startDate: string;
  endDate: string;
  travelers: number;
  currency: Currency;
}): string | null {
  const origin = params.originIata.trim().toUpperCase();
  const dest = params.destinationIata.trim().toUpperCase();
  const start = params.startDate.trim();
  const end = params.endDate.trim();
  const travelers = Math.min(9, Math.max(1, Math.round(params.travelers)));

  if (
    !IATA_RE.test(origin) ||
    !IATA_RE.test(dest) ||
    !ISO_DATE_RE.test(start) ||
    !ISO_DATE_RE.test(end)
  ) {
    return null;
  }

  const outboundLeg = encodeFlightLeg(start, origin, dest);
  const returnLeg = encodeFlightLeg(end, dest, origin);

  const infoBytes: number[] = [
    ...encodeVarintField(1, 28),
    ...encodeVarintField(2, 2),
    ...encodeBytesField(3, outboundLeg),
    ...encodeBytesField(3, returnLeg),
  ];

  // Field 8: repeated Passenger enum (1 = ADULT)
  for (let i = 0; i < travelers; i++) {
    infoBytes.push(...encodeVarintField(8, 1));
  }

  // Field 9: Seat (1 = Economy), Field 19: Trip (1 = Round-trip)
  infoBytes.push(...encodeVarintField(9, 1));
  infoBytes.push(...encodeVarintField(19, 1));

  const tfs = toBase64Url(infoBytes);
  return `https://www.google.com/travel/flights?tfs=${encodeURIComponent(
    tfs
  )}&hl=en&curr=${encodeURIComponent(params.currency)}`;
}
