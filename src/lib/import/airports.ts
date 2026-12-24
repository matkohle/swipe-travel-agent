import { DESTINATIONS } from "@/data/destinations";
import { AIRPORTS } from "@/lib/constants/airports";
import { countryCodeOfTrip } from "@/lib/preferences/beenThere";

/*
 * Airports beyond the ones Drift already knows, by country: "CODE City|Other name".
 * A star marks a city whose name alone does not say which country is meant.
 */
const MORE_AIRPORTS: Record<string, string> = {
  AE: "AUH Abu Dhabi, DWC Dubai, SHJ Sharjah",
  AL: "TIA Tirana",
  AM: "EVN Yerevan|Eriwan",
  AR: "AEP Buenos Aires, BRC Bariloche, IGR Puerto Iguazú, MDZ *Mendoza, USH Ushuaia",
  AT: "GRZ Graz, INN Innsbruck, KLU Klagenfurt, LNZ Linz, SZG Salzburg",
  AU: "ADL Adelaide, ASP Alice Springs, BNE Brisbane, CBR Canberra, DRW *Darwin, HBA Hobart, OOL Gold Coast, PER *Perth",
  AZ: "GYD Baku",
  BA: "SJJ Sarajevo",
  BB: "BGI Bridgetown",
  BD: "DAC Dhaka",
  BE: "BRU Brussels|Brüssel|Bruxelles, CRL Charleroi",
  BG: "BOJ Burgas, SOF Sofia, VAR Varna",
  BH: "BAH *Bahrain",
  BO: "LPB *La Paz",
  BR: "BSB Brasília, CGH São Paulo, FLN Florianópolis, FOR Fortaleza, GRU São Paulo, IGU Foz do Iguaçu, MAO Manaus, REC Recife, SDU Rio de Janeiro, SSA *Salvador",
  CA: "YEG Edmonton, YHZ *Halifax, YOW Ottawa, YQB Quebec City, YTZ Toronto, YWG Winnipeg, YYC Calgary",
  CH: "GVA Geneva|Genève|Genf, ZRH Zurich|Zürich|Zuerich",
  CI: "ABJ Abidjan",
  CL: "SCL *Santiago|Santiago de Chile",
  CN: "CAN Guangzhou, CKG Chongqing, CTU Chengdu, HGH Hangzhou, KMG Kunming, NKG Nanjing, PEK Beijing|Peking, PKX Beijing, SHA Shanghai, SZX Shenzhen, TAO Qingdao, TFU Chengdu, WUH Wuhan, XIY Xi'an, XMN Xiamen",
  CO: "BOG Bogotá, MDE Medellín",
  CU: "HAV Havana|Havanna|La Habana, VRA Varadero",
  CY: "LCA Larnaca|Larnaka, PFO Paphos",
  CZ: "BRQ Brno, PRG Prague|Prag",
  DE: "BRE Bremen, CGN Cologne|Köln|Koeln, DRS Dresden, DTM Dortmund, DUS Düsseldorf|Duesseldorf, FKB Karlsruhe, FMM Memmingen, HAJ Hanover|Hannover, HHN *Hahn, LEJ Leipzig, MUC Munich|München|Muenchen, NRN Weeze, NUE Nuremberg|Nürnberg|Nuernberg, STR Stuttgart",
  DK: "AAL Aalborg, AAR Aarhus, BLL Billund, CPH Copenhagen|Kopenhagen",
  DO: "SDQ Santo Domingo",
  DZ: "ALG Algiers",
  EC: "GYE Guayaquil, UIO Quito",
  EE: "TLL Tallinn",
  EG: "CAI Cairo|Kairo, LXR Luxor, RMF Marsa Alam, SSH Sharm el Sheikh",
  ES: "ACE Lanzarote, AGP Málaga, ALC Alicante, BIO Bilbao, GRO Girona, GRX *Granada, IBZ Ibiza, MAH Menorca, SCQ Santiago de Compostela, TFN Tenerife|Teneriffa, ZAZ Zaragoza",
  ET: "ADD Addis Ababa",
  FI: "HEL Helsinki, RVN Rovaniemi, TKU Turku, TMP Tampere",
  FR: "BIA Bastia, BIQ Biarritz, BOD Bordeaux, BVA Paris, LIL Lille, MPL Montpellier, MRS Marseille, NTE Nantes, ORY Paris, SXB Strasbourg|Straßburg, TLS Toulouse",
  GB: "ABZ Aberdeen, BFS Belfast, BHX *Birmingham, BRS Bristol, CWL Cardiff, GLA Glasgow, INV Inverness, LBA Leeds, LCY London, LGW London, LPL Liverpool, LTN London, NCL *Newcastle, STN London",
  GE: "BUS Batumi, KUT Kutaisi, TBS Tbilisi|Tiflis",
  GH: "ACC Accra",
  GR: "ATH Athens|Athen, CFU Corfu|Korfu, CHQ Chania, JMK Mykonos, JTR Santorini, KGS Kos, RHO Rhodes|Rhodos, SKG Thessaloniki",
  GT: "GUA Guatemala City",
  HR: "DBV Dubrovnik, PUY Pula, ZAD Zadar, ZAG Zagreb",
  ID: "CGK Jakarta, LOP Lombok, SUB Surabaya, YIA Yogyakarta",
  IE: "ORK Cork, SNN Shannon",
  IL: "TLV Tel Aviv",
  IN: "BLR Bengaluru|Bangalore, BOM Mumbai, CCU Kolkata, COK Kochi, DEL Delhi|New Delhi, GOI Goa, HYD *Hyderabad, JAI Jaipur, MAA Chennai",
  IQ: "BGW Baghdad, EBL Erbil",
  IR: "IKA Tehran|Teheran",
  IS: "RKV Reykjavik",
  IT: "BGY Bergamo, BRI Bari, CAG Cagliari, CIA Rome, CTA Catania, FCO Rome|Rom, FLR Florence|Firenze|Florenz, GOA Genoa|Genova|Genua, LIN Milan, MXP Milan|Mailand, NAP Naples|Napoli|Neapel, OLB Olbia, PMO Palermo, PSA Pisa, TRN Turin|Torino, TSF Treviso, VCE Venice|Venezia|Venedig, VRN Verona",
  JM: "KIN *Kingston, MBJ Montego Bay",
  JO: "AQJ Aqaba",
  JP: "CTS Sapporo, FUK Fukuoka, HIJ Hiroshima, ITM Osaka, KIX Osaka|Kyoto, NGO Nagoya, NRT Tokyo|Tokio, OKA Okinawa|Naha",
  KE: "MBA Mombasa, NBO Nairobi",
  KH: "PNH Phnom Penh, REP Siem Reap",
  KR: "CJU Jeju, GMP Seoul, PUS Busan",
  KW: "KWI Kuwait City",
  KZ: "ALA Almaty",
  LA: "LPQ Luang Prabang, VTE Vientiane",
  LB: "BEY Beirut",
  LT: "KUN Kaunas, VNO Vilnius",
  LU: "LUX *Luxembourg",
  LV: "RIX Riga",
  MA: "AGA Agadir, CMN Casablanca, FEZ Fès, TNG Tangier",
  ME: "TGD Podgorica, TIV Tivat",
  MG: "TNR Antananarivo",
  MK: "SKP Skopje",
  MM: "RGN Yangon",
  MO: "MFM Macau",
  MX: "GDL *Guadalajara, MTY Monterrey, PVR Puerto Vallarta, SJD Los Cabos",
  MY: "BKI Kota Kinabalu, KCH Kuching, LGK Langkawi, PEN Penang",
  MZ: "MPM Maputo",
  NA: "WDH Windhoek",
  NG: "ABV Abuja, LOS *Lagos",
  NL: "EIN Eindhoven, RTM Rotterdam",
  NO: "BGO Bergen, BOO Bodø|Bodo, SVG Stavanger, TOS Tromsø|Tromso, TRD Trondheim",
  NP: "KTM Kathmandu",
  NZ: "CHC Christchurch, DUD Dunedin, WLG *Wellington",
  OM: "MCT Muscat|Maskat",
  PA: "PTY *Panama City",
  PE: "LIM Lima",
  PF: "PPT Papeete",
  PH: "CEB Cebu, MNL Manila, PPS Puerto Princesa",
  PK: "ISB Islamabad, KHI Karachi, LHE Lahore",
  PL: "GDN Gdańsk|Danzig, KTW Katowice, POZ Poznań|Posen, WAW Warsaw|Warszawa|Warschau, WMI Warsaw, WRO Wrocław|Wroclaw|Breslau",
  PR: "SJU *San Juan",
  PT: "FAO Faro, LIS Lisbon|Lissabon, PDL Ponta Delgada",
  QA: "DOH Doha",
  RE: "RUN *Réunion",
  RO: "CLJ Cluj-Napoca|Cluj, OTP Bucharest|Bukarest, TSR Timișoara",
  RS: "BEG Belgrade|Belgrad|Beograd",
  RU: "DME Moscow, LED *St Petersburg, SVO Moscow|Moskau, VKO Moscow",
  RW: "KGL Kigali",
  SA: "JED Jeddah, RUH Riyadh",
  SC: "SEZ *Mahé",
  SE: "BMA Stockholm, GOT Gothenburg|Göteborg, LLA Luleå, MMX Malmö",
  SK: "BTS Bratislava, KSC Košice",
  SN: "DSS Dakar",
  TH: "CEI Chiang Rai, CNX Chiang Mai, DMK Bangkok, KBV Krabi, USM Koh Samui|Ko Samui",
  TN: "DJE Djerba, TUN Tunis",
  TR: "ADB Izmir, AYT Antalya, BJV Bodrum, DLM Dalaman, ESB Ankara, SAW Istanbul",
  TT: "POS Port of Spain",
  TW: "KHH Kaohsiung, TSA Taipei",
  TZ: "DAR Dar es Salaam, JRO Kilimanjaro",
  UA: "KBP Kyiv|Kiev|Kiew, LWO Lviv",
  UG: "EBB Entebbe",
  US: "ANC Anchorage, ATL Atlanta, AUS Austin, BNA Nashville, BWI Baltimore, CLT Charlotte, DCA Washington, DEN Denver, DFW Dallas, DTW Detroit, EWR Newark, FLL Fort Lauderdale, IAD Washington, IAH Houston, LGA New York, MCO Orlando, MDW Chicago, MSP Minneapolis, OAK Oakland, OGG Maui, PDX *Portland, PHL Philadelphia, PHX Phoenix, SAN San Diego, SJC *San Jose, SLC Salt Lake City, TPA Tampa",
  UY: "MVD Montevideo",
  UZ: "SKD Samarkand, TAS Tashkent",
  VN: "CXR Nha Trang, DAD Da Nang|Danang, PQC Phu Quoc, SGN Ho Chi Minh City|Saigon",
  XK: "PRN Pristina|Prishtina",
  ZA: "DUR Durban, JNB Johannesburg",
  ZM: "LUN Lusaka",
  ZW: "HRE Harare, VFA Victoria Falls",
};

/** Regions whose name contains a country they are not in. */
const REGIONS: Record<string, string> = {
  "New Jersey": "US",
  "New Mexico": "US",
  "New England": "US",
  "Rhode Island": "US",
  "New South Wales": "AU",
};

/** In the catalogue, but there are well-known places of that name elsewhere. */
const AMBIGUOUS = new Set(["san jose", "santa maria"]);

export const WORD = /[\p{L}\p{M}\d]+/gu;

/** Ignores case, accents and what stands between the words. */
export const plain = (name: string): string =>
  (name.normalize("NFD").replaceAll(/\p{M}/gu, "").toLowerCase().match(WORD) ?? []).join(" ");

export interface Airport {
  code: string;
  city: string;
}

/** By IATA code. */
export const AIRPORT_BY_IATA = new Map<string, Airport>();
/** Country code by plain city name. */
export const COUNTRY_BY_CITY = new Map<string, string>();

function add(iata: string, code: string, names: string[]) {
  const [first] = names;
  if (!AIRPORT_BY_IATA.has(iata)) {
    AIRPORT_BY_IATA.set(iata, { code, city: first.replace("*", "") });
  }
  for (const name of names) {
    const key = plain(name);
    if (!name.startsWith("*") && !AMBIGUOUS.has(key)) COUNTRY_BY_CITY.set(key, code);
  }
}

for (const { city, country, iata } of AIRPORTS) {
  const code = countryCodeOfTrip({
    destinationCity: city,
    destinationCountry: country,
    destinationIata: iata,
  });
  // "Osaka / Kyoto" and "Bali (Denpasar)" are two names each.
  if (code) add(iata, code, city.split(/[/()]/).map((name) => name.trim()).filter(Boolean));
}
for (const { city, country, iata, aliases } of DESTINATIONS) {
  const code = countryCodeOfTrip({
    destinationCity: city,
    destinationCountry: country,
    destinationIata: iata,
  });
  if (code) add(iata, code, [...city.split(" & "), ...aliases]);
}
for (const [code, list] of Object.entries(MORE_AIRPORTS)) {
  for (const entry of list.split(", ")) add(entry.slice(0, 3), code, entry.slice(4).split("|"));
}
for (const [name, code] of Object.entries(REGIONS)) COUNTRY_BY_CITY.set(plain(name), code);
