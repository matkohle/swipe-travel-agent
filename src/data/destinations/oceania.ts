import { act, day, type Entry } from "./helpers";

const WK = "https://en.wikivoyage.org/wiki/";
const WP = "https://en.wikipedia.org/wiki/";

export const OCEANIA: Entry[] = [
  {
    slug: "sydney", city: "Sydney", country: "Australia", iata: "SYD",
    kinds: ["beach", "city", "nature", "food", "relaxing"], bestMonths: [10, 11, 12, 1, 2, 3], swimMonths: [1, 2, 3, 4, 11, 12],
    climate: "warm", pace: "balanced", stayType: "design-hotel", stayArea: "Surry Hills", roomFactor: 1.08,
    tagline: "Harbour ferries and surf beaches",
    tags: ["Harbour", "Bondi", "Ferries"], contrast: "surf and harbour in one city",
    downside: "It is about a day's travel from Europe, and rooms are expensive.",
    activities: [
      act("coastwalk", "Morning", "3h", 0, "Bondi to Coogee walk", "Clifftop path between the beaches."),
      act("manly", "Afternoon", "3h", 15, "Manly ferry", "The harbour ride to another beach."),
      act("opera", "Evening", "2h", 30, "Opera House tour", "Inside the sails."),
    ],
    days: [
      day("Harbour", "Circular Quay, The Rocks and the Opera House.", ["The Rocks"], ["opera"]),
      day("Coast", "Walk from Bondi to Coogee and swim between the flags.", ["Bondi", "Coogee"], ["coastwalk"], {
        months: [1, 2, 3, 4, 11, 12],
        otherwise: { title: "Coast", text: "Walk from Bondi to Coogee.", areas: ["Bondi", "Coogee"] },
      }),
      day("Manly", "Ferry over and walk to Shelly Beach.", ["Manly"], ["manly"]),
      day("Surry Hills", "Breakfast and shops before you leave.", ["Surry Hills"]),
    ],
    sources: [WK + "Sydney", "https://www.sydney.com/"],
  },
  {
    slug: "melbourne", city: "Melbourne", country: "Australia", iata: "MEL",
    kinds: ["city", "food", "culture", "shopping", "party"], bestMonths: [2, 3, 4, 10, 11],
    climate: "mild", pace: "balanced", stayType: "boutique-hotel", stayArea: "Fitzroy", roomFactor: 0.93,
    tagline: "Laneway coffee, street art and live music",
    tags: ["Laneways", "Markets", "Live music"], contrast: "laneways, galleries and pub gigs",
    downside: "The weather can turn several times in one day.",
    activities: [
      act("ocean", "Morning", "12h", 70, "Great Ocean Road", "Coast drive to the Twelve Apostles."),
      act("market", "Morning", "2h", 20, "Queen Victoria Market", "Food halls and stalls."),
      act("night", "Evening", "4h", 35, "Fitzroy gigs", "Live bands and bars.", { night: true }),
    ],
    days: [
      day("Lanes", "Flinders Street, Hosier Lane and the gallery.", ["CBD", "Southbank"]),
      day("Fitzroy", "Market, shops and a gig.", ["Fitzroy"], ["market", "night"]),
      day("Ocean Road", "A long coast day.", ["Great Ocean Road"], ["ocean"]),
      day("St Kilda", "Pier and esplanade before you leave.", ["St Kilda"]),
    ],
    sources: [WK + "Melbourne", "https://www.visitmelbourne.com/"],
  },
  {
    slug: "auckland", city: "Auckland", country: "New Zealand", iata: "AKL",
    kinds: ["city", "nature", "food"], bestMonths: [12, 1, 2, 3],
    climate: "mild", pace: "balanced", stayType: "boutique-hotel", stayArea: "Ponsonby", roomFactor: 0.95,
    tagline: "Volcanic hills and island ferries",
    tags: ["Harbour", "Waiheke", "Volcanoes"], contrast: "islands and old volcanoes",
    downside: "Public transport is thin, so trips outside town take planning.",
    activities: [
      act("waiheke", "Morning", "7h", 45, "Waiheke Island", "Ferry to vineyards and bays."),
      act("rangitoto", "Morning", "5h", 30, "Rangitoto summit", "Walk a young volcano across the harbour."),
      act("museum", "Morning", "3h", 18, "Auckland War Memorial Museum", "Māori and Pacific collections."),
    ],
    days: [
      day("City", "The Domain, the museum and Mount Eden.", ["Parnell", "Mount Eden"], ["museum"]),
      day("Waiheke", "A day on the island.", ["Waiheke"], ["waiheke"]),
      day("Volcano", "Ferry to Rangitoto.", ["Rangitoto"], ["rangitoto"]),
      day("West coast", "Black sand at Piha before you leave.", ["Piha"]),
    ],
    sources: [WK + "Auckland", WP + "Auckland"],
  },
  {
    slug: "queenstown", city: "Queenstown", country: "New Zealand", iata: "ZQN",
    kinds: ["nature", "party", "relaxing"], bestMonths: [1, 2, 3, 7, 8, 12],
    climate: "alpine", pace: "active", stayType: "boutique-hotel", stayArea: "town centre", roomFactor: 1.15,
    tagline: "A lake town under sharp mountains",
    tags: ["Lake Wakatipu", "Fiordland", "Bungy"], contrast: "mountains, lake and adrenaline",
    downside: "Adventure activities are expensive and rooms book out in peak weeks.",
    activities: [
      act("milford", "Morning", "12h", 140, "Milford Sound", "Coach and cruise into the fiord."),
      act("gondola", "Afternoon", "2h", 35, "Skyline gondola", "The view over lake and Remarkables."),
      act("night", "Evening", "3h", 35, "Town bars", "A compact and busy après scene.", { night: true }),
    ],
    days: [
      day("Lake", "Gondola and lakeside, bars after.", ["Town"], ["gondola", "night"]),
      day("Milford", "The long day to the fiord.", ["Milford Sound"], ["milford"]),
      day("Arrowtown", "Old gold town and river walk.", ["Arrowtown"]),
      day("Glenorchy", "Drive to the head of the lake before you leave.", ["Glenorchy"]),
    ],
    sources: [WK + "Queenstown_(New_Zealand)", WP + "Queenstown,_New_Zealand"],
  },
  {
    slug: "cairns", city: "Cairns", country: "Australia", iata: "CNS",
    kinds: ["nature", "relaxing"], bestMonths: [6, 7, 8, 9, 10], swimMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    climate: "warm", pace: "active", stayType: "airbnb-apartment", stayArea: "Cairns centre or Palm Cove", roomFactor: 0.8,
    tagline: "The Great Barrier Reef on one side, rainforest on the other",
    tags: ["Reef", "Daintree", "Tropics"], contrast: "coral reef and old rainforest",
    downside: "The town has no real beach, and crocodiles and stingers limit where you can go in the water.",
    activities: [
      act("reef", "Morning", "9h", 160, "Barrier Reef boat", "Snorkel from a pontoon or boat on the outer reef."),
      act("daintree", "Morning", "11h", 130, "Daintree and Cape Tribulation", "Old rainforest meeting the sea."),
      act("kuranda", "Morning", "6h", 70, "Kuranda rail and cableway", "Train up, cableway down over the canopy."),
    ],
    days: [
      day("Arrive", "The Esplanade and its lagoon pool.", ["Esplanade"]),
      day("Reef", "Out on the water.", ["Great Barrier Reef"], ["reef"]),
      day("Rainforest", "North to the Daintree.", ["Daintree"], ["daintree"]),
      day("Kuranda", "The village in the hills before you leave.", ["Kuranda"], ["kuranda"]),
    ],
    sources: [WK + "Cairns", WP + "Cairns"],
  },
  {
    slug: "fiji", city: "Nadi & the Mamanucas", country: "Fiji", aliases: ["Nadi", "Fiji"], iata: "NAN",
    kinds: ["beach", "relaxing", "nature"], bestMonths: [5, 6, 7, 8, 9, 10], swimMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    climate: "warm", pace: "relaxed", stayType: "resort-villa", stayArea: "Denarau", roomFactor: 1.2,
    tagline: "Small reef islands off a green coast",
    tags: ["Islands", "Reefs", "Village visits"], contrast: "island boats and reef water",
    downside: "It is very far from Europe, and November to April is cyclone season.",
    activities: [
      act("islands", "Morning", "8h", 90, "Mamanuca day cruise", "Boat to a small island with a reef."),
      act("garden", "Morning", "2h", 12, "Garden of the Sleeping Giant", "Orchids at the foot of the hills."),
      act("mud", "Afternoon", "3h", 20, "Sabeto mud pools", "Mud bath and warm springs."),
    ],
    days: [
      day("Denarau", "Arrive and slow down.", ["Denarau"]),
      day("Islands", "Snorkel and swim in the Mamanucas.", ["Mamanuca Islands"], ["islands"]),
      day("Inland", "Gardens and mud pools.", ["Sabeto"], ["garden", "mud"]),
      day("Nadi", "Market and temple before you leave.", ["Nadi"]),
    ],
    sources: [WK + "Nadi", WK + "Fiji"],
  },
];
