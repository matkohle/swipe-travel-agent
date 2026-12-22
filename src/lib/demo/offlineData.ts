import {
  attachVerifiedBookingLinks,
  resolveTripDates,
} from "@/lib/booking/links";
import { AIRPORTS } from "@/lib/constants/airports";
import { resolveDestinationHeroImage } from "@/lib/constants/images";
import {
  ACCOMMODATION_LABELS,
  CLIMATE_LABELS,
  CURRENCY_RATES_FROM_EUR,
  PACE_LABELS,
  TRAVEL_STYLE_LABELS,
  formatMoney,
  type AccommodationType,
  type ActivityItem,
  type Climate,
  type DayPlan,
  type GenerateItinerariesRequest,
  type GenerateItinerariesResponse,
  type ItineraryCard,
  type LearnedTasteProfile,
  type Pace,
  type RegionPreference,
  type TravelStyle,
  type TripBrief,
} from "@/types/travel";

type ConcreteRegion = Exclude<RegionPreference, "anywhere">;

interface TemplateActivity {
  idSuffix: string;
  title: string;
  day: number;
  timeOfDay: "Morning" | "Afternoon" | "Evening";
  durationText: string;
  description: string;
  eurPerPerson: number;
}

interface TemplateDay {
  day: number;
  title: string;
  summary: string;
  neighborhoods: string[];
  activitySuffixes: string[];
}

interface RegionalFlightPreset {
  airline: string;
  stops: number;
  durationText: string;
  eurPerPerson: number;
}

interface OfflineTemplate {
  slug: string;
  city: string;
  country: string;
  iata: string;
  region: ConcreteRegion;
  tagline: string;
  vibeTags: string[];
  styles: TravelStyle[];
  climate: Climate;
  pace: Pace;
  stayName: string;
  stayType: AccommodationType;
  stayNeighborhood: string;
  stayHighlights: string[];
  baseNightlyEur: number;
  sameRegionFlight: RegionalFlightPreset;
  honestTradeOff: string;
  contrastNote: string;
  activities: TemplateActivity[];
  dayPlans: TemplateDay[];
  sources: Array<{ title: string; url: string }>;
}

const OFFLINE_TEMPLATES: OfflineTemplate[] = [
  {
    slug: "lisbon",
    city: "Lisbon",
    country: "Portugal",
    iata: "LIS",
    region: "europe",
    tagline: "Sun-washed hills, azulejo courtyards & late-night tascas",
    vibeTags: ["Tilework & Trams", "Specialty Coffee", "Ocean Light"],
    styles: ["city-culture", "food-coffee", "art-design"],
    climate: "warm",
    pace: "balanced",
    stayName: "The Lumiares Hotel & Spa",
    stayType: "boutique-hotel",
    stayNeighborhood: "Bairro Alto / Príncipe Real",
    stayHighlights: [
      "Rooftop terrace overlooking the Tagus",
      "Walkable to Chiado coffee roasters",
      "Apartment-style suites with kitchens",
    ],
    baseNightlyEur: 180,
    sameRegionFlight: {
      airline: "Lufthansa / TAP Air Portugal",
      stops: 0,
      durationText: "3h 15m",
      eurPerPerson: 215,
    },
    honestTradeOff:
      "Steep cobbled hills between Baixa and Bairro Alto add up quickly on foot — plan a couple of tram or Bolt hops.",
    contrastNote:
      "Warm Atlantic light and hilltop café terraces for a sunnier urban rhythm",
    activities: [
      {
        idSuffix: "azulejo",
        title: "Traditional Azulejo Tile Painting Workshop in Alfama",
        day: 2,
        timeOfDay: "Morning",
        durationText: "2h 30m",
        description:
          "Hand-paint two tin-glazed ceramic tiles with local artisans in a historic Alfama studio.",
        eurPerPerson: 48,
      },
      {
        idSuffix: "coffee-nata",
        title: "Chiado Specialty Coffee & Pastel de Nata Walk",
        day: 1,
        timeOfDay: "Afternoon",
        durationText: "3h",
        description:
          "Taste warm custard tarts straight from century-old ovens alongside third-wave roasters in Chiado.",
        eurPerPerson: 42,
      },
      {
        idSuffix: "tagus-sail",
        title: "Golden-Hour Tagus River Sail from Belém",
        day: 3,
        timeOfDay: "Evening",
        durationText: "2h",
        description:
          "Glide past the 25 de Abril Bridge and Praça do Comércio at sunset with local Vinho Verde.",
        eurPerPerson: 45,
      },
    ],
    dayPlans: [
      {
        day: 1,
        title: "Chiado Cafés & Sunset Miradouros",
        summary:
          "Drop bags in Príncipe Real, wander Chiado bookshops, and catch golden light from Miradouro de São Pedro de Alcântara.",
        neighborhoods: ["Príncipe Real", "Chiado", "Bairro Alto"],
        activitySuffixes: ["coffee-nata"],
      },
      {
        day: 2,
        title: "Alfama Lanes & Tilework Craft",
        summary:
          "Morning azulejo studio in Alfama, lunch in Graça, and an unhurried afternoon ride along Tram 28's quieter eastern stretch.",
        neighborhoods: ["Alfama", "Graça"],
        activitySuffixes: ["azulejo"],
      },
      {
        day: 3,
        title: "Belém Riverfront & LX Factory",
        summary:
          "Browse independent studios under the bridge at LX Factory before boarding a sunset sail along the Tagus.",
        neighborhoods: ["Alcântara", "Belém"],
        activitySuffixes: ["tagus-sail"],
      },
      {
        day: 4,
        title: "Mercado da Ribeira & Slow Departure",
        summary:
          "Morning espresso in Santos, botanical garden stroll, and last bites before heading to LIS.",
        neighborhoods: ["Santos", "Cais do Sodré"],
        activitySuffixes: [],
      },
    ],
    sources: [
      {
        title: "Visit Lisboa Official Guide",
        url: "https://www.visitlisboa.com/en",
      },
      {
        title: "Lisbon Travel Guide — Wikivoyage",
        url: "https://en.wikivoyage.org/wiki/Lisbon",
      },
    ],
  },
  {
    slug: "kyoto",
    city: "Kyoto",
    country: "Japan",
    iata: "KIX",
    region: "asia",
    tagline: "Cedar temples, craft kissaten & lantern-lit backstreets",
    vibeTags: ["Design Machiya", "Matcha & Izakaya", "Dawn Shrines"],
    styles: ["city-culture", "food-coffee", "art-design", "hidden-gems"],
    climate: "mild",
    pace: "active",
    stayName: "Ace Hotel Kyoto",
    stayType: "design-hotel",
    stayNeighborhood: "Nakagyo / Karasuma Oike",
    stayHighlights: [
      "Kengo Kuma timber-and-brick architecture",
      "Direct subway access to Kyoto Station",
      "In-house Stumptown coffee & vinyl lounge",
    ],
    baseNightlyEur: 205,
    sameRegionFlight: {
      airline: "ANA / Peach Aviation",
      stops: 0,
      durationText: "2h 55m",
      eurPerPerson: 310,
    },
    honestTradeOff:
      "Long-haul flights from Europe absorb a large share of shorter-trip budgets — stretching to 6+ nights dramatically improves value per day.",
    contrastNote:
      "Quiet temple gardens, wooden craft studios, and disciplined culinary precision",
    activities: [
      {
        idSuffix: "arashiyama-dawn",
        title: "Arashiyama Dawn Bamboo & Tenryu-ji Garden Walk",
        day: 2,
        timeOfDay: "Morning",
        durationText: "3h",
        description:
          "Beat peak crowds through Arashiyama's bamboo groves before exploring UNESCO Zen landscape gardens.",
        eurPerPerson: 52,
      },
      {
        idSuffix: "nishiki-pontocho",
        title: "Nishiki Market & Pontocho Alley Tasting Tour",
        day: 1,
        timeOfDay: "Evening",
        durationText: "3h",
        description:
          "Sample yuba, grilled skewers, and small-batch Kyoto sake across lantern-lit alleyways.",
        eurPerPerson: 78,
      },
      {
        idSuffix: "uji-matcha",
        title: "Private Machiya Matcha Whisking & Wagashi Session",
        day: 3,
        timeOfDay: "Afternoon",
        durationText: "1h 45m",
        description:
          "Learn ceremonial tea preparation with stone-milled Uji matcha in a restored wooden townhouse.",
        eurPerPerson: 56,
      },
    ],
    dayPlans: [
      {
        day: 1,
        title: "Karasuma Arrival & Pontocho Evening",
        summary:
          "Take the Haruka Express from KIX, settle into Nakagyo, and dine along the Kamo River and Pontocho.",
        neighborhoods: ["Nakagyo", "Pontocho", "Gion"],
        activitySuffixes: ["nishiki-pontocho"],
      },
      {
        day: 2,
        title: "Arashiyama Morning & Philosophers Path",
        summary:
          "Early train west to Arashiyama, followed by afternoon coffee in Sakyo Ward and quiet canal temples.",
        neighborhoods: ["Arashiyama", "Sakyo Ward"],
        activitySuffixes: ["arashiyama-dawn"],
      },
      {
        day: 3,
        title: "Higashiyama Craft & Tea Ceremony",
        summary:
          "Explore Kiyomizu ceramic lanes, enjoy a machiya tea ceremony, and browse independent stationery shops.",
        neighborhoods: ["Higashiyama", "Teramachi"],
        activitySuffixes: ["uji-matcha"],
      },
      {
        day: 4,
        title: "Fushimi Inari Ridge & Kamo Stroll",
        summary:
          "Hike the quieter upper trails of Mount Inari before picking up ekiben for the train back to KIX.",
        neighborhoods: ["Fushimi", "Shimogyo"],
        activitySuffixes: [],
      },
    ],
    sources: [
      {
        title: "Kyoto Official Travel Guide",
        url: "https://kyoto.travel/en/",
      },
      {
        title: "Japan National Tourism Organization — Kyoto",
        url: "https://www.japan.travel/en/destinations/kansai/kyoto/",
      },
    ],
  },
  {
    slug: "san-sebastian",
    city: "San Sebastián",
    country: "Spain",
    iata: "EAS",
    region: "europe",
    tagline: "Crescent bay beaches, pintxos bars & Atlantic surf energy",
    vibeTags: ["Pintxos Crawl", "La Concha Bay", "Slow Basque Pace"],
    styles: ["food-coffee", "beach-sun", "relaxed-pace"],
    climate: "mild",
    pace: "relaxed",
    stayName: "Hotel Villa Favorita",
    stayType: "boutique-hotel",
    stayNeighborhood: "Centro / La Concha Promenade",
    stayHighlights: [
      "19th-century beachfront villa facing La Concha",
      "Steps from Parte Vieja pintxos counters",
      "Sea-view breakfast terrace",
    ],
    baseNightlyEur: 195,
    sameRegionFlight: {
      airline: "Iberia / Vueling",
      stops: 1,
      durationText: "3h 40m",
      eurPerPerson: 225,
    },
    honestTradeOff:
      "Direct flights into small EAS are sparse outside Madrid/Barcelona — routing via Bilbao (BIO) plus a 75-minute express bus often saves money.",
    contrastNote:
      "Trading museum schedules for ocean-bay walks and world-class counter dining",
    activities: [
      {
        idSuffix: "pintxos-crawl",
        title: "Parte Vieja & Gros Curated Pintxos Tasting",
        day: 1,
        timeOfDay: "Evening",
        durationText: "3h",
        description:
          "Hop five family-run Basque bars for charred txuleta, sea urchin, and burnt Basque cheesecake.",
        eurPerPerson: 75,
      },
      {
        idSuffix: "zurriola-surf",
        title: "Small-Group Surf Lesson at Zurriola Beach",
        day: 2,
        timeOfDay: "Morning",
        durationText: "2h",
        description:
          "Beginner-friendly Atlantic surf session with wetsuit and board in vibrant Gros.",
        eurPerPerson: 45,
      },
      {
        idSuffix: "txakoli-cider",
        title: "Astigarraga Cider House & Txakoli Vineyard Visit",
        day: 3,
        timeOfDay: "Afternoon",
        durationText: "3h 30m",
        description:
          "Tour rolling Basque hillsides for crisp coastal white wine and traditional cider poured from the kupela.",
        eurPerPerson: 65,
      },
    ],
    dayPlans: [
      {
        day: 1,
        title: "La Concha Promenade & First Pintxos",
        summary:
          "Stroll the Belle Époque bayfront before diving into Parte Vieja's bustling old-town bars.",
        neighborhoods: ["Centro", "Parte Vieja"],
        activitySuffixes: ["pintxos-crawl"],
      },
      {
        day: 2,
        title: "Zurriola Waves & Monte Igueldo",
        summary:
          "Morning surf session in Gros, funicular ride up Monte Igueldo, and relaxed seafood dinner overlooking the harbor.",
        neighborhoods: ["Gros", "Antiguo"],
        activitySuffixes: ["zurriola-surf"],
      },
      {
        day: 3,
        title: "Basque Countryside Cider & Txakoli",
        summary:
          "Afternoon tasting in Astigarraga hillsides followed by sunset drinks along the Urumea river.",
        neighborhoods: ["Astigarraga", "Centro"],
        activitySuffixes: ["txakoli-cider"],
      },
      {
        day: 4,
        title: "San Telmo Market & Bay Swim",
        summary:
          "Grab artisanal Idiazabal cheese at Bretxa Market and enjoy a final seaside espresso.",
        neighborhoods: ["Parte Vieja", "La Concha"],
        activitySuffixes: [],
      },
    ],
    sources: [
      {
        title: "San Sebastián Turismo",
        url: "https://www.sansebastianturismoa.eus/en/",
      },
      {
        title: "San Sebastián — Wikivoyage",
        url: "https://en.wikivoyage.org/wiki/San_Sebasti%C3%A1n",
      },
    ],
  },
  {
    slug: "ljubljana",
    city: "Ljubljana & Lake Bled",
    country: "Slovenia",
    iata: "LJU",
    region: "europe",
    tagline: "Emerald alpine valleys, car-free river cafés & Julian trails",
    vibeTags: ["Alpine Lakes", "Car-Free Old Town", "Hidden Gem"],
    styles: ["nature-hiking", "hidden-gems", "relaxed-pace"],
    climate: "alpine",
    pace: "balanced",
    stayName: "Zlata Ladjica Boutique Hotel",
    stayType: "boutique-hotel",
    stayNeighborhood: "Ljubliana Old Town / Ljubljanica River",
    stayHighlights: [
      "16th-century merchant house right on the river",
      "Craft beer tavern & quiet courtyard spa",
      "Zero-traffic cobbled pedestrian zone",
    ],
    baseNightlyEur: 165,
    sameRegionFlight: {
      airline: "Lufthansa",
      stops: 0,
      durationText: "1h 10m",
      eurPerPerson: 185,
    },
    honestTradeOff:
      "Compact and serene compared to mega-capitals — nightlife winds down early, keeping the focus on alpine air and riverside bistros.",
    contrastNote:
      "Crisp Julian Alps scenery and emerald glacial lakes instead of crowded city boulevards",
    activities: [
      {
        idSuffix: "bled-vintgar",
        title: "Lake Bled Pletna Boat & Vintgar Gorge Boardwalk Hike",
        day: 2,
        timeOfDay: "Morning",
        durationText: "5h",
        description:
          "Walk turquoise rapids along wooden gorge boardwalks and row across Lake Bled to the island church.",
        eurPerPerson: 58,
      },
      {
        idSuffix: "ljubljana-wine",
        title: "Ljubljana Riverside Natural Wine & Culinary Walk",
        day: 1,
        timeOfDay: "Evening",
        durationText: "2h 45m",
        description:
          "Sample Vipava Valley orange wines and hearty Carniolan dishes with a local sommelier.",
        eurPerPerson: 62,
      },
      {
        idSuffix: "bohinj-ebike",
        title: "Lake Bohinj & Savica Valley Guided E-Bike Loop",
        day: 3,
        timeOfDay: "Afternoon",
        durationText: "4h",
        description:
          "Cycle past alpine pastures and wooden hayracks inside Triglav National Park.",
        eurPerPerson: 68,
      },
    ],
    dayPlans: [
      {
        day: 1,
        title: "Triple Bridge & Old Town Wine Cellars",
        summary:
          "Check into your riverside boutique stay, walk Plečnik's bridges, and explore Slovenia's natural wine scene.",
        neighborhoods: ["Old Town", "Trnovo"],
        activitySuffixes: ["ljubljana-wine"],
      },
      {
        day: 2,
        title: "Vintgar Gorge & Lake Bled",
        summary:
          "Morning canyon hike through Vintgar followed by lakeside kremšnita pastry and rowing on Bled.",
        neighborhoods: ["Bled", "Gorje"],
        activitySuffixes: ["bled-vintgar"],
      },
      {
        day: 3,
        title: "Triglav Park & Lake Bohinj",
        summary:
          "Ride electric bikes along Bohinj's wilder glacial shore and take the Vogel cable car for panorama views.",
        neighborhoods: ["Bohinj", "Triglav National Park"],
        activitySuffixes: ["bohinj-ebike"],
      },
      {
        day: 4,
        title: "Central Market & Tivoli Park",
        summary:
          "Morning espresso at the riverside open-air market and climb up to Ljubljana Castle before departure.",
        neighborhoods: ["Vodnikov Trg", "Tivoli"],
        activitySuffixes: [],
      },
    ],
    sources: [
      {
        title: "Visit Ljubljana Official Site",
        url: "https://www.visitljubljana.com/en/visitors/",
      },
      {
        title: "I Feel Slovenia — Lake Bled & Bohinj",
        url: "https://www.slovenia.info/en",
      },
    ],
  },
  {
    slug: "copenhagen",
    city: "Copenhagen",
    country: "Denmark",
    iata: "CPH",
    region: "europe",
    tagline: "Harbour architecture, cardamom buns & Nordic design lanes",
    vibeTags: ["Nordic Design", "Bakery Crawl", "Bike-Friendly"],
    styles: ["art-design", "food-coffee", "city-culture"],
    climate: "cool",
    pace: "balanced",
    stayName: "Hotel Sanders",
    stayType: "design-hotel",
    stayNeighborhood: "Indre By / Nyhavn Corner",
    stayHighlights: [
      "Intimate theatre-district townhouse interior",
      "Conservatory rooftop & courtyard fireplace",
      "3 minutes from Kongens Nytorv Metro",
    ],
    baseNightlyEur: 235,
    sameRegionFlight: {
      airline: "Lufthansa / SAS",
      stops: 0,
      durationText: "1h 45m",
      eurPerPerson: 195,
    },
    honestTradeOff:
      "Dining and craft coffee carry Nordic price tags — balancing one signature restaurant with bakery lunches at Hart or Reffen keeps total spend grounded.",
    contrastNote:
      "Crisp Scandinavian air, minimalist architecture, and bike-lane fluidity",
    activities: [
      {
        idSuffix: "harbour-arch",
        title: "Harbour Architecture Canal Cruise & DAC Pass",
        day: 1,
        timeOfDay: "Afternoon",
        durationText: "2h",
        description:
          "See BLOX, the Opera House, and timber-clad harbour baths from an open electric canal boat.",
        eurPerPerson: 38,
      },
      {
        idSuffix: "bakery-bike",
        title: "Christianshavn & Refshaleøen Bakery Bike Tour",
        day: 2,
        timeOfDay: "Morning",
        durationText: "3h",
        description:
          "Pedal across harbour bridges tasting laminated cardamom knots and sourdough rye.",
        eurPerPerson: 59,
      },
      {
        idSuffix: "louisiana-art",
        title: "Louisiana Museum of Modern Art Coastal Rail Excursion",
        day: 3,
        timeOfDay: "Afternoon",
        durationText: "4h",
        description:
          "Short Øresund train north to Denmark's celebrated seaside sculpture park and modern galleries.",
        eurPerPerson: 44,
      },
    ],
    dayPlans: [
      {
        day: 1,
        title: "Indre By Design & Canal Architecture",
        summary:
          "Arrive at CPH (15 minutes by metro), browse Hay House & Studio Arhoj, and cruise the harbour canals.",
        neighborhoods: ["Indre By", "Christianshavn"],
        activitySuffixes: ["harbour-arch"],
      },
      {
        day: 2,
        title: "Bakery Bike Loop & Vesterbro Evening",
        summary:
          "Morning ride through Refshaleøen bakeries and afternoon browsing in Vesterbro's Kødbyen Meatpacking District.",
        neighborhoods: ["Refshaleøen", "Vesterbro"],
        activitySuffixes: ["bakery-bike"],
      },
      {
        day: 3,
        title: "Louisiana Museum & Nørrebro Wine Bars",
        summary:
          "Coastal modern art excursion in Humlebæk followed by natural wine along Jægersborggade.",
        neighborhoods: ["Humlebæk", "Nørrebro"],
        activitySuffixes: ["louisiana-art"],
      },
      {
        day: 4,
        title: "Torvehallerne Smørrebrød & Departure",
        summary:
          "Open-faced rye sandwiches and coffee at Torvehallerne glass market before the quick metro to CPH.",
        neighborhoods: ["Nørreport", "Frederiksberg"],
        activitySuffixes: [],
      },
    ],
    sources: [
      {
        title: "VisitCopenhagen Official Guide",
        url: "https://www.visitcopenhagen.com/",
      },
      {
        title: "Copenhagen — Wikivoyage",
        url: "https://en.wikivoyage.org/wiki/Copenhagen",
      },
    ],
  },
  {
    slug: "porto",
    city: "Porto",
    country: "Portugal",
    iata: "OPO",
    region: "europe",
    tagline: "Granite riverbanks, Douro terraced vines & slow studio streets",
    vibeTags: ["Douro Wine", "Tile & Granite", "Laid-Back Rhythm"],
    styles: ["food-coffee", "city-culture", "hidden-gems", "relaxed-pace"],
    climate: "mild",
    pace: "relaxed",
    stayName: "Cedofeita Terrace Residence",
    stayType: "airbnb-apartment",
    stayNeighborhood: "Cedofeita / Miguel Bombarda",
    stayHighlights: [
      "Sunlit private balcony overlooking terracotta roofs",
      "Surrounded by independent galleries and bakeries",
      "Quiet residential block 10 min from Clérigos",
    ],
    baseNightlyEur: 145,
    sameRegionFlight: {
      airline: "Lufthansa / Ryanair",
      stops: 0,
      durationText: "3h 05m",
      eurPerPerson: 195,
    },
    honestTradeOff:
      "Atlantic mist drifts in quickly on mornings and riverside Ribeira gets busy on weekends — Cedofeita gives you a calmer creative neighborhood base.",
    contrastNote:
      "Intimate granite alleyways, historic wine cellars, and relaxed Atlantic pacing",
    activities: [
      {
        idSuffix: "gaia-cellars",
        title: "Vila Nova de Gaia Historic Port Cellar Tasting",
        day: 1,
        timeOfDay: "Afternoon",
        durationText: "2h",
        description:
          "Cross the Dom Luís I Bridge for a guided tasting of aged tawny and vintage ports overlooking Porto.",
        eurPerPerson: 34,
      },
      {
        idSuffix: "douro-valley",
        title: "Douro Valley Scenic Train & Quinta Vineyard Lunch",
        day: 2,
        timeOfDay: "Morning",
        durationText: "7h",
        description:
          "Ride the riverside Linha do Douro into Pinhão for terraced vineyard tastings and a slow river cruise.",
        eurPerPerson: 95,
      },
      {
        idSuffix: "tiles-walk",
        title: "Miguel Bombarda Galleries & Azulejo Churches Walk",
        day: 3,
        timeOfDay: "Morning",
        durationText: "2h 30m",
        description:
          "Explore São Bento station, Carmo Church, and independent ceramic studios across Cedofeita.",
        eurPerPerson: 32,
      },
    ],
    dayPlans: [
      {
        day: 1,
        title: "Cedofeita Roasters & Gaia Sunset",
        summary:
          "Settle into your apartment on Rua de Miguel Bombarda and cross the upper bridge deck for port tastings at dusk.",
        neighborhoods: ["Cedofeita", "Vila Nova de Gaia"],
        activitySuffixes: ["gaia-cellars"],
      },
      {
        day: 2,
        title: "Douro Valley Vineyards by Rail",
        summary:
          "Spend a full unhurried day amid schist terraces, olive groves, and family-owned wine quintas.",
        neighborhoods: ["Pinhão", "Douro Valley"],
        activitySuffixes: ["douro-valley"],
      },
      {
        day: 3,
        title: "Gallery Lanes & Foz Atlantic Walk",
        summary:
          "Morning architecture walk through São Bento and Carmo, then take the vintage tram out to Foz do Douro's ocean boardwalk.",
        neighborhoods: ["Baixa", "Foz do Douro"],
        activitySuffixes: ["tiles-walk"],
      },
      {
        day: 4,
        title: "Mercado do Bolhão & Farewell Espresso",
        summary:
          "Pick up tinned sardines and regional cheeses at renovated Bolhão Market before heading to OPO.",
        neighborhoods: ["Bolhão", "Cedofeita"],
        activitySuffixes: [],
      },
    ],
    sources: [
      {
        title: "Visit Porto Official Tourism",
        url: "https://visitporto.travel/en-GB",
      },
      {
        title: "Porto — Wikivoyage",
        url: "https://en.wikivoyage.org/wiki/Porto",
      },
    ],
  },
  {
    slug: "marrakesh",
    city: "Marrakesh",
    country: "Morocco",
    iata: "RAK",
    region: "middle-east-africa",
    tagline: "Terracotta riads, spice souks & Atlas dusk from rooftop terraces",
    vibeTags: ["Courtyard Riads", "Spice & Craft", "Desert Horizons"],
    styles: ["city-culture", "art-design", "food-coffee", "hidden-gems"],
    climate: "warm",
    pace: "active",
    stayName: "Riad El Fenn",
    stayType: "boutique-hotel",
    stayNeighborhood: "Medina (Mouassine)",
    stayHighlights: [
      "Tadelakt plaster courtyards & plunge pools",
      "Sweeping Koutoubia views from rooftop dining",
      "10-minute walk to Jemaa el-Fnaa & souks",
    ],
    baseNightlyEur: 195,
    sameRegionFlight: {
      airline: "Royal Air Maroc",
      stops: 0,
      durationText: "2h 15m",
      eurPerPerson: 210,
    },
    honestTradeOff:
      "The Medina's sensory buzz is exhilarating yet intense — building in quiet afternoon rooftop breaks or hammam time keeps energy high.",
    contrastNote:
      "Warm terracotta courtyards, Berber textile craft, and dramatic Atlas light",
    activities: [
      {
        idSuffix: "tagine-souk",
        title: "Spice Souk Walk & Courtyard Tagine Cooking Class",
        day: 2,
        timeOfDay: "Morning",
        durationText: "4h",
        description:
          "Shop saffron, preserved lemons, and ras el hanout in the Medina before cooking over clay braziers.",
        eurPerPerson: 52,
      },
      {
        idSuffix: "majorelle-ysl",
        title: "Jardin Majorelle & Yves Saint Laurent Museum Entry",
        day: 1,
        timeOfDay: "Afternoon",
        durationText: "2h 30m",
        description:
          "Step out of the Medina bustle into cobalt-blue botanical gardens and Berber heritage exhibits.",
        eurPerPerson: 34,
      },
      {
        idSuffix: "agafay-dusk",
        title: "Agafay Stone Desert Sunset & Lantern Dinner",
        day: 3,
        timeOfDay: "Evening",
        durationText: "4h 30m",
        description:
          "Head 45 minutes south toward the High Atlas foothills for mint tea and dinner under desert skies.",
        eurPerPerson: 75,
      },
    ],
    dayPlans: [
      {
        day: 1,
        title: "Gueliz Gardens & Medina Rooftops",
        summary:
          "Check into your courtyard riad, explore cobalt Majorelle gardens in Gueliz, and watch sunset call to prayer from a rooftop.",
        neighborhoods: ["Mouassine", "Gueliz"],
        activitySuffixes: ["majorelle-ysl"],
      },
      {
        day: 2,
        title: "Souk Artisans & Ben Youssef Architecture",
        summary:
          "Morning market-to-table cooking session followed by carved cedar geometry at Ben Youssef Madrasa.",
        neighborhoods: ["Medina", "Rahba Kedima"],
        activitySuffixes: ["tagine-souk"],
      },
      {
        day: 3,
        title: "Kasbah Palaces & Agafay Desert Evening",
        summary:
          "Wander Bahia Palace courtyards and ceramic ateliers before escaping to the Agafay desert ridge at sunset.",
        neighborhoods: ["Kasbah", "Agafay"],
        activitySuffixes: ["agafay-dusk"],
      },
      {
        day: 4,
        title: "Hammam Ritual & Mint Tea Farewell",
        summary:
          "Slow morning orange-blossom breakfast in the riad courtyard and last artisan finds before RAK.",
        neighborhoods: ["Mouassine", "Sidi Ghanem"],
        activitySuffixes: [],
      },
    ],
    sources: [
      {
        title: "Visit Morocco — Marrakesh",
        url: "https://www.visitmorocco.com/en/travel/marrakesh",
      },
      {
        title: "Marrakesh — Wikivoyage",
        url: "https://en.wikivoyage.org/wiki/Marrakesh",
      },
    ],
  },
  {
    slug: "split-hvar",
    city: "Split & Hvar",
    country: "Croatia",
    iata: "SPU",
    region: "europe",
    tagline: "Roman limestone palaces, Adriatic coves & lavender island nights",
    vibeTags: ["Island Hopping", "Adriatic Sun", "Sunset Terraces"],
    styles: ["beach-sun", "nature-hiking", "relaxed-pace", "nightlife"],
    climate: "warm",
    pace: "relaxed",
    stayName: "Maslina Bay Coastal Retreat",
    stayType: "resort-villa",
    stayNeighborhood: "Bačvice / Hvar Old Town",
    stayHighlights: [
      "Pine-shaded terraces above turquoise coves",
      "Easy catamaran access between Split & Hvar",
      "Adriatic stone spa & seaside lounge",
    ],
    baseNightlyEur: 195,
    sameRegionFlight: {
      airline: "Croatia Airlines / Lufthansa",
      stops: 0,
      durationText: "1h 25m",
      eurPerPerson: 215,
    },
    honestTradeOff:
      "Fast catamarans between Split and Hvar sell out on sunny weekends — reserving crossings a day ahead avoids ferry-queue delays.",
    contrastNote:
      "Sun-soaked Dalmatian bays, pine-scented swim coves, and barefoot island time",
    activities: [
      {
        idSuffix: "pakleni-boat",
        title: "Pakleni Islands Wooden Boat & Hidden Cove Swim",
        day: 2,
        timeOfDay: "Morning",
        durationText: "5h 30m",
        description:
          "Anchor in crystal bays around Sveti Klement and Palmižana with snorkeling gear and shaded pine lunches.",
        eurPerPerson: 78,
      },
      {
        idSuffix: "diocletian-marjan",
        title: "Diocletian's Palace Vaults & Marjan Sunset Walk",
        day: 1,
        timeOfDay: "Afternoon",
        durationText: "2h 30m",
        description:
          "Trace 1,700-year-old Roman stonework inside Split's living old town before climbing pine-covered Marjan Hill.",
        eurPerPerson: 32,
      },
      {
        idSuffix: "hvar-olive-wine",
        title: "Hvar Lavender Fields & Dalmatian Wine Cellar Tasting",
        day: 3,
        timeOfDay: "Evening",
        durationText: "3h",
        description:
          "Taste Plavac Mali reds and cold-pressed olive oils in stone villages above the Adriatic.",
        eurPerPerson: 64,
      },
    ],
    dayPlans: [
      {
        day: 1,
        title: "Split Stone Alleys & Riva Dusk",
        summary:
          "Land at SPU, wander Diocletian's living labyrinth, and watch sunset from Marjan Hill above the harbour.",
        neighborhoods: ["Diocletian's Palace", "Varoš"],
        activitySuffixes: ["diocletian-marjan"],
      },
      {
        day: 2,
        title: "Hvar Catamaran & Pakleni Coves",
        summary:
          "Morning fast boat to Hvar Island followed by a lazy afternoon drifting between turquoise Pakleni bays.",
        neighborhoods: ["Hvar Old Town", "Pakleni Islands"],
        activitySuffixes: ["pakleni-boat"],
      },
      {
        day: 3,
        title: "Fortica Views & Inland Vineyards",
        summary:
          "Climb Fortica Fortress before noon, swim in Pokonji Dol, and end with Plavac Mali tastings and seaside cocktails.",
        neighborhoods: ["Stari Grad", "Hvar Harbor"],
        activitySuffixes: ["hvar-olive-wine"],
      },
      {
        day: 4,
        title: "Morning Swim & Split Return",
        summary:
          "Coffee by the Hvar Riva, quick morning dip, and return catamaran back toward Split Airport.",
        neighborhoods: ["Bačvice", "Riva"],
        activitySuffixes: [],
      },
    ],
    sources: [
      {
        title: "Visit Split Official Portal",
        url: "https://visitsplit.com/en/1/welcome-to-split",
      },
      {
        title: "Croatia National Tourist Board — Dalmatia",
        url: "https://croatia.hr/en-gb/destinations/dalmatia-split",
      },
    ],
  },
  {
    slug: "seoul",
    city: "Seoul",
    country: "South Korea",
    iata: "ICN",
    region: "asia",
    tagline: "Hanok rooftops, Seongsu design cafés & neon late-night markets",
    vibeTags: ["Design Cafés", "Night Markets", "Street Culture"],
    styles: ["city-culture", "food-coffee", "nightlife", "art-design"],
    climate: "cool",
    pace: "active",
    stayName: "RYSE, Autograph Collection",
    stayType: "design-hotel",
    stayNeighborhood: "Hongdae / Yeonnam-dong",
    stayHighlights: [
      "Creative hub with vinyl bars & gallery lobby",
      "Direct AREX airport rail link from ICN",
      "Steps from Yeonnam-dong indie cafés",
    ],
    baseNightlyEur: 185,
    sameRegionFlight: {
      airline: "Korean Air / Asiana",
      stops: 0,
      durationText: "2h 25m",
      eurPerPerson: 295,
    },
    honestTradeOff:
      "Long-haul flights from Europe squeeze short stays, and subways stop around midnight — basing near Hongdae's AREX line saves hours in transit.",
    contrastNote:
      "High-energy street markets, architectural coffee roasters, and late-night vinyl bars",
    activities: [
      {
        idSuffix: "gwangjang-euljiro",
        title: "Gwangjang Market & Euljiro Pojangmacha Night Walk",
        day: 1,
        timeOfDay: "Evening",
        durationText: "3h",
        description:
          "Feast on bindaetteok mung-bean pancakes and spicy tteokbokki before discovering Euljiro's hidden rooftop bars.",
        eurPerPerson: 65,
      },
      {
        idSuffix: "bukchon-palace",
        title: "Gyeongbokgung Palace & Bukchon Hanok Architecture Stroll",
        day: 2,
        timeOfDay: "Morning",
        durationText: "3h",
        description:
          "Explore Joseon-era courtyards backed by Bugaksan peaks and artisan tea houses in Samcheong-dong.",
        eurPerPerson: 42,
      },
      {
        idSuffix: "seongsu-design",
        title: "Seongsu-dong Roasteries & Indie Design Studio Crawl",
        day: 3,
        timeOfDay: "Afternoon",
        durationText: "3h",
        description:
          "Tour converted shoe factories housing Seoul's sharpest perfumers, galleries, and architectural cafés.",
        eurPerPerson: 48,
      },
    ],
    dayPlans: [
      {
        day: 1,
        title: "Hongdae Touchdown & Euljiro Nights",
        summary:
          "AREX train straight into Hongdae, afternoon walk through Yeonnam parklands, and evening market bites in Euljiro.",
        neighborhoods: ["Hongdae", "Euljiro"],
        activitySuffixes: ["gwangjang-euljiro"],
      },
      {
        day: 2,
        title: "Palaces, Hanok Lanes & Cheonggyecheon",
        summary:
          "Morning stroll through Gyeongbokgung and Bukchon tiled roofs, finishing with modern art in Ikseon-dong.",
        neighborhoods: ["Bukchon", "Ikseon-dong"],
        activitySuffixes: ["bukchon-palace"],
      },
      {
        day: 3,
        title: "Seongsu Studios & Hannam-dong",
        summary:
          "Spend the afternoon in creative Seongsu warehouses before dinner and vinyl listening bars in Hannam.",
        neighborhoods: ["Seongsu-dong", "Hannam-dong"],
        activitySuffixes: ["seongsu-design"],
      },
      {
        day: 4,
        title: "Mangwon Market & Airport Rail",
        summary:
          "Pick up Korean roasted seaweed and bakery pastries in Mangwon before catching AREX back to ICN.",
        neighborhoods: ["Mangwon", "Yeonnam-dong"],
        activitySuffixes: [],
      },
    ],
    sources: [
      {
        title: "Visit Seoul Net Official Guide",
        url: "https://english.visitseoul.net/",
      },
      {
        title: "Seoul — Wikivoyage",
        url: "https://en.wikivoyage.org/wiki/Seoul",
      },
    ],
  },
  {
    slug: "bologna",
    city: "Bologna",
    country: "Italy",
    iata: "BLQ",
    region: "europe",
    tagline: "Terracotta porticoes, handmade tortellini & aperitivo lanes",
    vibeTags: ["Culinary Capital", "Covered Porticoes", "No Mass Crowds"],
    styles: ["food-coffee", "city-culture", "hidden-gems", "relaxed-pace"],
    climate: "mild",
    pace: "relaxed",
    stayName: "Santo Stefano Portico Loft",
    stayType: "airbnb-apartment",
    stayNeighborhood: "Santo Stefano / Quadrilatero",
    stayHighlights: [
      "Exposed timber beams overlooking quiet cobbled square",
      "Steps from historic pasta workshops & wine bars",
      "Full kitchen for fresh market hauls",
    ],
    baseNightlyEur: 145,
    sameRegionFlight: {
      airline: "Air Dolomiti / Lufthansa",
      stops: 0,
      durationText: "1h 15m",
      eurPerPerson: 175,
    },
    honestTradeOff:
      "Bologna rewards unhurried lunches and portico wandering rather than headline monuments — lean into markets and a quick rail hop to Modena.",
    contrastNote:
      "Warm Emilia-Romagna hospitality and Europe's richest pasta tradition without Florence-level crowds",
    activities: [
      {
        idSuffix: "sfoglina-pasta",
        title: "Handmade Tortellini & Tagliatelle Workshop with a Sfoglina",
        day: 2,
        timeOfDay: "Morning",
        durationText: "3h",
        description:
          "Roll paper-thin pasta sheets with a brass mattarello pin and dine on your creations with Pignoletto wine.",
        eurPerPerson: 68,
      },
      {
        idSuffix: "quadrilatero-aperitivo",
        title: "Quadrilatero Market & Historic Osteria Aperitivo Walk",
        day: 1,
        timeOfDay: "Evening",
        durationText: "2h 30m",
        description:
          "Graze on aged Parmigiano, mortadella, and Lambrusco inside centuries-old university taverns.",
        eurPerPerson: 52,
      },
      {
        idSuffix: "modena-balsamic",
        title: "Modena Rail Hop: Traditional Balsamic Acetaia Tasting",
        day: 3,
        timeOfDay: "Afternoon",
        durationText: "3h 30m",
        description:
          "Ride the 25-minute regional train to taste 25-year barrel-aged Aceto Balsamico Tradizionale.",
        eurPerPerson: 58,
      },
    ],
    dayPlans: [
      {
        day: 1,
        title: "Piazza Maggiore & Quadrilatero Dusk",
        summary:
          "Drop bags in Santo Stefano, climb Torre Prendiparte or stroll the Archiginnasio, and ease into evening aperitivo.",
        neighborhoods: ["Santo Stefano", "Quadrilatero"],
        activitySuffixes: ["quadrilatero-aperitivo"],
      },
      {
        day: 2,
        title: "Pasta Craft & San Luca Portico Walk",
        summary:
          "Morning tortellini class followed by a gentle uphill walk beneath the 666 arches leading to San Luca.",
        neighborhoods: ["Centro Storico", "Saragozza"],
        activitySuffixes: ["sfoglina-pasta"],
      },
      {
        day: 3,
        title: "Modena Balsamic & Mercato delle Erbe",
        summary:
          "Quick train out to Modena's wood-barrel attics, returning for relaxed dinner at Mercato delle Erbe.",
        neighborhoods: ["Modena", "Via Ugo Bassi"],
        activitySuffixes: ["modena-balsamic"],
      },
      {
        day: 4,
        title: "Giardini Margherita & Espresso",
        summary:
          "Morning cappuccino under the porticoes and market cheese shopping before the 15-minute hop to BLQ.",
        neighborhoods: ["Santo Stefano", "Giardini Margherita"],
        activitySuffixes: [],
      },
    ],
    sources: [
      {
        title: "Bologna Welcome Official Guide",
        url: "https://www.bolognawelcome.com/en",
      },
      {
        title: "Bologna — Wikivoyage",
        url: "https://en.wikivoyage.org/wiki/Bologna",
      },
    ],
  },
  {
    slug: "reykjavik",
    city: "Reykjavik",
    country: "Iceland",
    iata: "KEF",
    region: "europe",
    tagline: "Geothermal lagoons, black basalt coasts & crisp northern light",
    vibeTags: ["Geothermal Pools", "Volcanic Nature", "Nordic Calm"],
    styles: ["nature-hiking", "hidden-gems", "art-design"],
    climate: "cool",
    pace: "active",
    stayName: "Sand Hotel by Keahotels",
    stayType: "design-hotel",
    stayNeighborhood: "Miðborg (101 Reykjavik / Laugavegur)",
    stayHighlights: [
      "Connected to historic Sandholt Bakery downstairs",
      "Nordic basalt & warm wool design rooms",
      "Walkable to Hallgrímskirkja & Harpa Concert Hall",
    ],
    baseNightlyEur: 220,
    sameRegionFlight: {
      airline: "Icelandair",
      stops: 0,
      durationText: "3h 45m",
      eurPerPerson: 310,
    },
    honestTradeOff:
      "Fast-changing Atlantic weather makes waterproof layers essential year-round, and sit-down restaurant dining carries steep island pricing.",
    contrastNote:
      "Raw volcanic landscapes and steaming oceanfront lagoons far removed from city bustle",
    activities: [
      {
        idSuffix: "golden-circle",
        title: "Golden Circle Craters, Geysir & Gullfoss Small-Group Tour",
        day: 2,
        timeOfDay: "Morning",
        durationText: "7h 30m",
        description:
          "Stand between tectonic plates at Þingvellir, watch Strokkur erupt, and feel Gullfoss mist.",
        eurPerPerson: 86,
      },
      {
        idSuffix: "sky-lagoon",
        title: "Sky Lagoon Oceanfront 7-Step Geothermal Ritual",
        day: 1,
        timeOfDay: "Evening",
        durationText: "2h 30m",
        description:
          "Soak in cliffside infinity geothermal waters overlooking the North Atlantic with turf-house sauna.",
        eurPerPerson: 92,
      },
      {
        idSuffix: "south-coast",
        title: "South Coast Black Sand Reynisfjara & Skógafoss Hike",
        day: 3,
        timeOfDay: "Morning",
        durationText: "9h",
        description:
          "Walk behind Seljalandsfoss waterfall and trace hexagonal basalt columns on the Atlantic shore.",
        eurPerPerson: 98,
      },
    ],
    dayPlans: [
      {
        day: 1,
        title: "Harpa Waterfront & Geothermal Soak",
        summary:
          "Take Flybus from KEF, warm up with cinnamon buns at Brauð & Co, and unwind at Sky Lagoon overlooking the ocean.",
        neighborhoods: ["Miðborg", "Kársnes"],
        activitySuffixes: ["sky-lagoon"],
      },
      {
        day: 2,
        title: "Tectonic Rifts & Golden Circle",
        summary:
          "Full loop across Þingvellir National Park, geothermal hot springs, and thundering Gullfoss canyon.",
        neighborhoods: ["Þingvellir", "Haukadalur"],
        activitySuffixes: ["golden-circle"],
      },
      {
        day: 3,
        title: "Waterfalls & Reynisfjara Basalt Coast",
        summary:
          "Head south past Eyjafjallajökull to thunderous cascades and jet-black volcanic beaches.",
        neighborhoods: ["Skógar", "Vík"],
        activitySuffixes: ["south-coast"],
      },
      {
        day: 4,
        title: "Old Harbour Coffee & Departure",
        summary:
          "Stroll Grandi Harbour studios and Reykjavik Roasters before heading out to Keflavík.",
        neighborhoods: ["Grandi", "101 Reykjavik"],
        activitySuffixes: [],
      },
    ],
    sources: [
      {
        title: "Visit Reykjavik Official Portal",
        url: "https://visitreykjavik.is/",
      },
      {
        title: "Visit Iceland — South & Capital",
        url: "https://www.visiticeland.com/",
      },
    ],
  },
  {
    slug: "oaxaca",
    city: "Oaxaca",
    country: "Mexico",
    iata: "OAX",
    region: "latin-america",
    tagline: "Seven-mole kitchens, Zapotec ruins & agave-lined valleys",
    vibeTags: ["Mole & Mezcal", "Textile Craft", "Courtyard Hues"],
    styles: ["food-coffee", "city-culture", "art-design", "hidden-gems"],
    climate: "warm",
    pace: "balanced",
    stayName: "Quinta Real Oaxaca",
    stayType: "resort-villa",
    stayNeighborhood: "Centro / Jalatlaco Edge",
    stayHighlights: [
      "Restored 16th-century convent with lush stone courtyards",
      "Poolside gardens shaded by jacaranda trees",
      "5-minute walk to Santo Domingo & Jalatlaco murals",
    ],
    baseNightlyEur: 175,
    sameRegionFlight: {
      airline: "Aeromexico / Viva",
      stops: 1,
      durationText: "4h 15m",
      eurPerPerson: 270,
    },
    honestTradeOff:
      "Reaching Oaxaca requires a connection via Mexico City (MEX), and its 1,550m valley altitude benefits from taking your first evening gently.",
    contrastNote:
      "Rich indigenous Zapotec craft, vibrant markets, and smokey agave valleys",
    activities: [
      {
        idSuffix: "mole-class",
        title: "Mercado 20 de Noviembre & Seven-Mole Cooking Class",
        day: 2,
        timeOfDay: "Morning",
        durationText: "4h 30m",
        description:
          "Source toasted chiles, heirloom corn, and cacao in the market before stone-grinding traditional mole negro.",
        eurPerPerson: 72,
      },
      {
        idSuffix: "monte-alban",
        title: "Monte Albán Sunrise Ruins & Teotitlán Textile Weavers",
        day: 3,
        timeOfDay: "Morning",
        durationText: "5h",
        description:
          "Walk hilltop Zapotec plazas at dawn, then visit cochineal-dyed wool weavers in Teotitlán del Valle.",
        eurPerPerson: 64,
      },
      {
        idSuffix: "mezcal-palenque",
        title: "Santiago Matatlán Artisanal Mezcal Palenque Tasting",
        day: 1,
        timeOfDay: "Afternoon",
        durationText: "4h",
        description:
          "Meet small-batch mezcaleros roasting wild agave in earthen pit ovens across the Tlacolula valley.",
        eurPerPerson: 58,
      },
    ],
    dayPlans: [
      {
        day: 1,
        title: "Jalatlaco Cafés & Valley Mezcal",
        summary:
          "Settle into your convent courtyard, wander cobbled Barrio de Jalatlaco, and sample small-batch valley agave.",
        neighborhoods: ["Jalatlaco", "Centro"],
        activitySuffixes: ["mezcal-palenque"],
      },
      {
        day: 2,
        title: "Market Flavors & Santo Domingo Dusk",
        summary:
          "Morning market-to-kitchen mole workshop followed by golden hour along Macedonio Alcalá's stone promenade.",
        neighborhoods: ["Centro", "Xochimilco"],
        activitySuffixes: ["mole-class"],
      },
      {
        day: 3,
        title: "Monte Albán & Zapotec Looms",
        summary:
          "Early climb up Monte Albán before crowds arrive, then natural dye workshops in the foothills.",
        neighborhoods: ["Monte Albán", "Teotitlán del Valle"],
        activitySuffixes: ["monte-alban"],
      },
      {
        day: 4,
        title: "Ethnobotanical Garden & Chocolate",
        summary:
          "Morning tour of cacti at Santo Domingo's garden and stone-ground hot chocolate on Mina Street before OAX.",
        neighborhoods: ["Centro", "Reforma"],
        activitySuffixes: [],
      },
    ],
    sources: [
      {
        title: "Visit Mexico — Oaxaca",
        url: "https://www.visitmexico.com/en/oaxaca",
      },
      {
        title: "Oaxaca — Wikivoyage",
        url: "https://en.wikivoyage.org/wiki/Oaxaca",
      },
    ],
  },
];

function computeNights(
  startDate: string,
  endDate: string,
  durationDays: number
): number {
  const startMs = Date.parse(`${startDate}T00:00:00Z`);
  const endMs = Date.parse(`${endDate}T00:00:00Z`);
  if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs) {
    const diff = Math.round((endMs - startMs) / 86_400_000);
    return Math.min(30, Math.max(1, diff));
  }
  return Math.min(30, Math.max(1, durationDays - 1));
}

function estimateFlightLogistics(
  originIata: string,
  originRegion: ConcreteRegion,
  template: OfflineTemplate
): {
  airline: string;
  stops: number;
  durationText: string;
  routeSummary: string;
  eurPerPerson: number;
} {
  let preset: RegionalFlightPreset;

  if (originRegion === template.region) {
    preset = template.sameRegionFlight;
  } else if (
    (originRegion === "europe" && template.region === "asia") ||
    (originRegion === "asia" && template.region === "europe")
  ) {
    preset =
      template.iata === "KIX"
        ? {
            airline: "Lufthansa / ANA",
            stops: 1,
            durationText: "12h 50m",
            eurPerPerson: 760,
          }
        : {
            airline: "Korean Air / Lufthansa",
            stops: 0,
            durationText: "11h 15m",
            eurPerPerson: 720,
          };
  } else if (originRegion === "europe" && template.region === "middle-east-africa") {
    preset = {
      airline: "Royal Air Maroc / Transavia",
      stops: 0,
      durationText: "3h 55m",
      eurPerPerson: 245,
    };
  } else if (originRegion === "europe" && template.region === "latin-america") {
    preset = {
      airline: "KLM / Aeromexico",
      stops: 1,
      durationText: "14h 20m",
      eurPerPerson: 790,
    };
  } else if (originRegion === "north-america" && template.region === "europe") {
    preset = {
      airline: "Delta / Lufthansa",
      stops: template.iata === "EAS" || template.iata === "LJU" ? 1 : 0,
      durationText: template.iata === "KEF" ? "5h 50m" : "8h 10m",
      eurPerPerson: 560,
    };
  } else if (originRegion === "north-america" && template.region === "latin-america") {
    preset = {
      airline: "Aeromexico / United",
      stops: 1,
      durationText: "6h 15m",
      eurPerPerson: 390,
    };
  } else if (originRegion === "north-america" && template.region === "asia") {
    preset = {
      airline: "ANA / Korean Air",
      stops: 0,
      durationText: "13h 40m",
      eurPerPerson: 840,
    };
  } else if (originRegion === "oceania") {
    preset =
      template.region === "asia"
        ? {
            airline: "Qantas / ANA",
            stops: 0,
            durationText: "9h 45m",
            eurPerPerson: 640,
          }
        : {
            airline: "Singapore Airlines / Emirates",
            stops: 1,
            durationText: "21h 30m",
            eurPerPerson: 1080,
          };
  } else {
    preset = {
      airline: "Star Alliance / SkyTeam",
      stops: 1,
      durationText: "11h 45m",
      eurPerPerson: 690,
    };
  }

  return {
    ...preset,
    routeSummary: `${originIata} → ${template.iata} (${preset.airline})`,
  };
}

function isDestinationExcluded(
  template: OfflineTemplate,
  excludeDestinations: string[]
): boolean {
  const cityLower = template.city.toLowerCase();
  const iataLower = template.iata.toLowerCase();
  const fullLabelLower = `${cityLower} (${iataLower})`;

  return excludeDestinations.some((raw) => {
    const norm = raw.trim().toLowerCase();
    if (!norm) return false;
    if (norm === iataLower || norm === cityLower || norm === fullLabelLower) {
      return true;
    }
    return norm.includes(`(${iataLower})`) || norm.startsWith(`${cityLower},`);
  });
}

function computeTierFactor(
  brief: TripBrief,
  tasteProfile?: LearnedTasteProfile
): number {
  const eurRate = CURRENCY_RATES_FROM_EUR[brief.currency] ?? 1;
  const budgetInEur = brief.totalBudget / eurRate;
  const perPersonPerDayEur =
    budgetInEur / Math.max(1, brief.travelers) / Math.max(2, brief.flexibleDays);

  let factor = 1;
  if (perPersonPerDayEur >= 320) {
    factor = 1.14;
  } else if (perPersonPerDayEur <= 160) {
    factor = 0.86;
  }

  const priceDislikes = tasteProfile?.dislikeReasonCounts["too-pricey"] ?? 0;
  if (priceDislikes > 0) {
    factor *= Math.max(0.84, 1 - priceDislikes * 0.04);
  }

  return factor;
}

interface CandidateAssessment {
  template: OfflineTemplate;
  flightLogistics: ReturnType<typeof estimateFlightLogistics>;
  flightTotal: number;
  nightlyRate: number;
  nights: number;
  stayTotal: number;
  activitiesTotal: number;
  estimatedTotal: number;
  score: number;
}

function assessTemplate(
  template: OfflineTemplate,
  req: GenerateItinerariesRequest,
  originRegion: ConcreteRegion,
  nights: number,
  durationDays: number
): CandidateAssessment {
  const { brief, tasteProfile } = req;
  const rate = CURRENCY_RATES_FROM_EUR[brief.currency] ?? 1;
  const tierFactor = computeTierFactor(brief, tasteProfile);
  const flightLogistics = estimateFlightLogistics(
    brief.originIata,
    originRegion,
    template
  );

  const flightTotal = Math.max(
    50,
    Math.round(flightLogistics.eurPerPerson * brief.travelers * rate)
  );
  const rooms = Math.max(1, Math.ceil(brief.travelers / 2));
  const nightlyRate = Math.max(
    45,
    Math.round(template.baseNightlyEur * rooms * tierFactor * rate)
  );
  const stayTotal = nightlyRate * nights;

  const activitiesTotal = brief.includeActivities
    ? template.activities.reduce(
        (sum, act) =>
          sum + Math.max(10, Math.round(act.eurPerPerson * brief.travelers * rate)),
        0
      )
    : 0;

  const estimatedTotal = flightTotal + stayTotal + activitiesTotal;

  // Compute deterministic S1 + S2 relevance score
  let score = 0;

  // S1: Explicit region preference
  if (brief.preferredRegion !== "anywhere") {
    score += template.region === brief.preferredRegion ? 30 : -12;
  }

  // S1: Explicit travel styles
  for (const style of brief.travelStyles) {
    if (template.styles.includes(style)) {
      score += 9;
    }
  }

  // S1: Budget alignment
  const budgetRatio = estimatedTotal / Math.max(1, brief.totalBudget);
  if (budgetRatio <= 1.0) {
    score += budgetRatio >= 0.65 ? 8 : 6;
  } else if (budgetRatio <= 1.15) {
    score -= 2;
  } else {
    score -= 10;
  }

  // S1/S2: Distance & price sensitivity from dislike counts
  const tooFarCount = tasteProfile?.dislikeReasonCounts["too-far"] ?? 0;
  if (tooFarCount > 0 && originRegion !== template.region) {
    score -= 5 * Math.min(3, tooFarCount);
  }

  const tooPriceyCount = tasteProfile?.dislikeReasonCounts["too-pricey"] ?? 0;
  if (tooPriceyCount > 0 && budgetRatio > 0.9) {
    score -= (budgetRatio - 0.85) * 12 * Math.min(3, tooPriceyCount);
  }

  // S2: Learned taste affinities
  if (tasteProfile) {
    for (const style of template.styles) {
      score += (tasteProfile.styleScores[style] ?? 0) * 2.4;
    }
    score += (tasteProfile.climateScores[template.climate] ?? 0) * 2.0;
    score += (tasteProfile.paceScores[template.pace] ?? 0) * 1.8;
    score += (tasteProfile.accommodationScores[template.stayType] ?? 0) * 2.0;
  }

  // Short-trip feasibility nudge: very long-haul flights on 2-3 day trips score slightly lower
  if (durationDays <= 3 && flightLogistics.stops > 0 && originRegion !== template.region) {
    score -= 6;
  }

  return {
    template,
    flightLogistics,
    flightTotal,
    nightlyRate,
    nights,
    stayTotal,
    activitiesTotal,
    estimatedTotal,
    score,
  };
}

function lowercaseFirst(text: string): string {
  if (!text) return text;
  return text.charAt(0).toLowerCase() + text.slice(1);
}

function selectWildcardCandidate(
  remaining: CandidateAssessment[],
  primary: CandidateAssessment[],
  brief: TripBrief,
  tasteProfile?: LearnedTasteProfile
): { candidate: CandidateAssessment; wildcardReason: string } | null {
  if (remaining.length === 0) return null;

  const primaryClimates = new Set(primary.map((p) => p.template.climate));
  const primaryPaces = new Set(primary.map((p) => p.template.pace));
  const primaryRegions = new Set(primary.map((p) => p.template.region));
  const primaryStyles = new Set(primary.flatMap((p) => p.template.styles));

  let dominantLearnedStyle: TravelStyle | null = null;
  if (tasteProfile) {
    const sorted = (Object.entries(tasteProfile.styleScores) as Array<[TravelStyle, number]>)
      .filter(([, val]) => val > 0)
      .sort(([, a], [, b]) => b - a);
    if (sorted.length > 0) {
      dominantLearnedStyle = sorted[0][0];
    }
  }

  const rankedWildcards = remaining
    .map((candidate) => {
      let contrastScore = 0;
      if (!primaryClimates.has(candidate.template.climate)) contrastScore += 8;
      if (!primaryPaces.has(candidate.template.pace)) contrastScore += 6;
      if (
        brief.preferredRegion === "anywhere" &&
        !primaryRegions.has(candidate.template.region)
      ) {
        contrastScore += 5;
      }
      const novelStyles = candidate.template.styles.filter(
        (s) => !primaryStyles.has(s)
      ).length;
      contrastScore += novelStyles * 4;
      if (candidate.estimatedTotal <= brief.totalBudget * 1.15) {
        contrastScore += 6;
      }
      return { candidate, contrastScore };
    })
    .sort((a, b) => b.contrastScore - a.contrastScore);

  const chosen = rankedWildcards[0].candidate;
  const referenceStyle =
    dominantLearnedStyle ?? brief.travelStyles[0] ?? primary[0]?.template.styles[0];
  const referenceLabel = referenceStyle
    ? TRAVEL_STYLE_LABELS[referenceStyle].toLowerCase()
    : "urban";

  const wildcardReason = `Fresh contrast to your ${referenceLabel} picks — ${lowercaseFirst(chosen.template.contrastNote)}.`;

  return { candidate: chosen, wildcardReason };
}

function buildWhyThisFits(
  assessment: CandidateAssessment,
  brief: TripBrief,
  durationDays: number,
  isWildcard: boolean,
  tasteProfile?: LearnedTasteProfile
): string {
  const { template, estimatedTotal } = assessment;
  const matchedBriefStyles = brief.travelStyles
    .filter((s) => template.styles.includes(s))
    .map((s) => TRAVEL_STYLE_LABELS[s]);

  let topLearnedPhrase = "";
  if (tasteProfile && tasteProfile.totalSwipes >= 2) {
    const learnedClimate = tasteProfile.climateScores[template.climate] ?? 0;
    const learnedStay = tasteProfile.accommodationScores[template.stayType] ?? 0;
    const learnedPace = tasteProfile.paceScores[template.pace] ?? 0;

    if (learnedClimate > 0) {
      topLearnedPhrase = `Matches your affinity for ${CLIMATE_LABELS[template.climate].toLowerCase()} weather`;
    } else if (learnedStay > 0) {
      topLearnedPhrase = `Tailored to your preference for ${ACCOMMODATION_LABELS[template.stayType].toLowerCase()} stays`;
    } else if (learnedPace > 0) {
      topLearnedPhrase = `Fits your ${PACE_LABELS[template.pace].toLowerCase()} travel rhythm`;
    }
  }

  const budgetDiff = brief.totalBudget - estimatedTotal;
  const budgetSummary =
    budgetDiff >= 0
      ? `staying ${formatMoney(budgetDiff, brief.currency)} under your ${formatMoney(brief.totalBudget, brief.currency)} ceiling`
      : `sitting ${formatMoney(Math.abs(budgetDiff), brief.currency)} above target due to ${
          assessment.flightTotal > brief.totalBudget * 0.45
            ? "long-haul flights"
            : "peak stay rates"
        }`;

  if (isWildcard) {
    return `Wildcard pick from ${brief.originCity} (${brief.originIata}) for ${durationDays} days: ${lowercaseFirst(template.contrastNote)}, ${budgetSummary}.`;
  }

  if (matchedBriefStyles.length > 0 && topLearnedPhrase) {
    return `${topLearnedPhrase} and aligns with your ${matchedBriefStyles.join(" & ")} brief from ${brief.originCity}, ${budgetSummary}.`;
  }

  if (matchedBriefStyles.length > 0) {
    return `Built around your ${matchedBriefStyles.join(" & ")} brief for ${durationDays} days from ${brief.originCity} (${brief.originIata}), ${budgetSummary}.`;
  }

  if (topLearnedPhrase) {
    return `${topLearnedPhrase} across ${durationDays} days from ${brief.originCity}, ${budgetSummary}.`;
  }

  return `Well-balanced ${durationDays}-day escape from ${brief.originCity} (${brief.originIata}) pairing ${template.stayNeighborhood} character, ${budgetSummary}.`;
}

function buildDayByDay(
  template: OfflineTemplate,
  durationDays: number,
  includedActivityIds: Set<string>,
  cardPrefix: string
): DayPlan[] {
  const days: DayPlan[] = [];
  for (let d = 1; d <= durationDays; d++) {
    const basePlan = template.dayPlans[d - 1];
    if (basePlan) {
      const activityIds = basePlan.activitySuffixes
        .map((suffix) => `${cardPrefix}-${suffix}`)
        .filter((id) => includedActivityIds.has(id));
      days.push({
        day: d,
        title: basePlan.title,
        summary: basePlan.summary,
        neighborhoods: basePlan.neighborhoods,
        activityIds,
      });
    } else {
      const fallbackNeighborhood =
        template.dayPlans[(d - 1) % template.dayPlans.length]?.neighborhoods ??
        [template.stayNeighborhood];
      days.push({
        day: d,
        title: `Slow ${template.city} Exploration — Day ${d}`,
        summary: `Flexible extra day to linger around ${fallbackNeighborhood[0]}, revisit favorite cafés, or take an unhurried regional excursion.`,
        neighborhoods: fallbackNeighborhood,
        activityIds: [],
      });
    }
  }
  return days;
}

/**
 * Generates a realistic, personalized offline batch of curated itineraries
 * scaled to the user's TripBrief, LearnedTasteProfile, exclusions, and
 * verified partner booking deep links.
 */
export function generateOfflineBatch(
  req: GenerateItinerariesRequest,
  customNotice?: string
): GenerateItinerariesResponse {
  const { brief, tasteProfile, excludeDestinations = [], count = 4, batchIndex = 0 } = req;
  const { startDate, endDate, durationDays } = resolveTripDates(brief);
  const nights = computeNights(startDate, endDate, durationDays);
  const rate = CURRENCY_RATES_FROM_EUR[brief.currency] ?? 1;
  const nowIso = new Date().toISOString();

  const originAirport = AIRPORTS.find(
    (airport) => airport.iata.toUpperCase() === brief.originIata.toUpperCase()
  );
  const originRegion: ConcreteRegion = originAirport?.region ?? "europe";
  const originIataUpper = brief.originIata.toUpperCase();

  const availableTemplates = OFFLINE_TEMPLATES.filter(
    (template) =>
      template.iata.toUpperCase() !== originIataUpper &&
      !isDestinationExcluded(template, excludeDestinations)
  );

  if (availableTemplates.length === 0) {
    return {
      itineraries: [],
      providerUsed: "demo",
      groundingMode: "offline-demo",
      generatedAt: nowIso,
      notice:
        customNotice ??
        "You've explored all 12 curated offline itineraries. Reset your taste profile or adjust filters to revisit destinations.",
    };
  }

  const assessed = availableTemplates
    .map((template) =>
      assessTemplate(template, req, originRegion, nights, durationDays)
    )
    .sort((a, b) => {
      if (Math.abs(b.score - a.score) > 0.01) {
        return b.score - a.score;
      }
      // Deterministic rotation tie-breaker across batchIndex
      const aHash = (a.template.slug.charCodeAt(0) + batchIndex) % 13;
      const bHash = (b.template.slug.charCodeAt(0) + batchIndex) % 13;
      return bHash - aHash;
    });

  const targetCount = Math.min(Math.max(1, count), assessed.length);
  const primaryCount = targetCount >= 2 ? targetCount - 1 : targetCount;
  const primarySelections = assessed.slice(0, primaryCount);
  const remainingPool = assessed.slice(primaryCount);

  const wildcardSelection =
    targetCount >= 2
      ? selectWildcardCandidate(
          remainingPool,
          primarySelections,
          brief,
          tasteProfile
        )
      : null;

  const combined: Array<{
    assessment: CandidateAssessment;
    isWildcard: boolean;
    wildcardReason?: string;
  }> = primarySelections.map((assessment) => ({
    assessment,
    isWildcard: false,
  }));

  if (wildcardSelection) {
    const insertIndex = Math.min(2, combined.length);
    combined.splice(insertIndex, 0, {
      assessment: wildcardSelection.candidate,
      isWildcard: true,
      wildcardReason: wildcardSelection.wildcardReason,
    });
  }

  const itineraries: ItineraryCard[] = combined.map(
    ({ assessment, isWildcard, wildcardReason }) => {
      const { template, flightLogistics, flightTotal, nightlyRate, stayTotal, estimatedTotal } =
        assessment;
      const cardId = `offline-${template.slug}-${originIataUpper.toLowerCase()}-${startDate}-b${batchIndex}`;
      const heroVisual = resolveDestinationHeroImage(
        template.city,
        template.country,
        template.iata,
        template.region
      );

      const activities: ActivityItem[] = brief.includeActivities
        ? template.activities.map((act) => ({
            id: `${cardId}-${act.idSuffix}`,
            title: act.title,
            day: Math.min(act.day, durationDays),
            timeOfDay: act.timeOfDay,
            durationText: act.durationText,
            description: act.description,
            price: {
              amount: Math.max(
                10,
                Math.round(act.eurPerPerson * brief.travelers * rate)
              ),
              currency: brief.currency,
              isEstimate: true,
              sourceLabel: "GetYourGuide & Viator typical rate",
              checkedAt: nowIso,
            },
            bookingLinks: [
              {
                provider: "GetYourGuide",
                label: "Check availability",
                url: `https://www.getyourguide.com/s/?q=${encodeURIComponent(
                  `${template.city} ${act.title}`
                )}`,
                kind: "partner-search",
              },
            ],
          }))
        : [];

      const includedActivityIds = new Set(activities.map((a) => a.id));
      const dayByDay = buildDayByDay(
        template,
        durationDays,
        includedActivityIds,
        cardId
      );

      const baseCard: ItineraryCard = {
        id: cardId,
        destinationCity: template.city,
        destinationCountry: template.country,
        destinationIata: template.iata,
        region: template.region,
        tagline: template.tagline,
        durationDays,
        travelers: brief.travelers,
        resolvedStartDate: startDate,
        resolvedEndDate: endDate,
        currency: brief.currency,
        estimatedTotal,
        budgetDelta: Math.round(brief.totalBudget - estimatedTotal),
        vibeTags: template.vibeTags,
        styles: template.styles,
        climate: template.climate,
        pace: template.pace,
        honestTradeOff: template.honestTradeOff,
        whyThisFits: buildWhyThisFits(
          assessment,
          brief,
          durationDays,
          isWildcard,
          tasteProfile
        ),
        isWildcard,
        ...(isWildcard && wildcardReason ? { wildcardReason } : {}),
        heroImageUrl: heroVisual.url,
        heroImageFallbackUrl: heroVisual.fallbackUrl,
        heroImageAlt: `${template.city}, ${template.country} skyline and neighborhood view`,
        heroAccentColor: heroVisual.accentColor,
        flight: {
          airline: flightLogistics.airline,
          routeSummary: flightLogistics.routeSummary,
          stops: flightLogistics.stops,
          durationText: flightLogistics.durationText,
          originIata: originIataUpper,
          destinationIata: template.iata,
          departureDate: startDate,
          returnDate: endDate,
          price: {
            amount: flightTotal,
            currency: brief.currency,
            isEstimate: true,
            sourceLabel: "Google Flights & Skyscanner typical range",
            checkedAt: nowIso,
          },
          bookingLinks: [
            {
              provider: "Google Flights",
              label: "Search flights",
              url: `https://www.google.com/travel/flights?q=${encodeURIComponent(
                `Flights to ${template.iata} from ${originIataUpper}`
              )}`,
              kind: "partner-search",
            },
          ],
        },
        stay: {
          name: template.stayName,
          type: template.stayType,
          neighborhood: template.stayNeighborhood,
          nights,
          nightlyRate,
          checkIn: startDate,
          checkOut: endDate,
          highlights: template.stayHighlights,
          price: {
            amount: stayTotal,
            currency: brief.currency,
            isEstimate: true,
            sourceLabel: "Booking.com & Airbnb curated estimate",
            checkedAt: nowIso,
          },
          bookingLinks: [
            {
              provider: "Booking.com",
              label: "Check stay rates",
              url: `https://www.booking.com/searchresults.html?ss=${encodeURIComponent(
                `${template.stayName} ${template.city}`
              )}`,
              kind: "partner-search",
            },
          ],
        },
        activities,
        dayByDay,
        sources: template.sources,
        checkedAt: nowIso,
        providerUsed: "demo",
        groundingMode: "offline-demo",
      };

      return attachVerifiedBookingLinks(baseCard, brief);
    }
  );

  return {
    itineraries,
    providerUsed: "demo",
    groundingMode: "offline-demo",
    generatedAt: nowIso,
    notice:
      customNotice ??
      "Showing curated offline itineraries with live partner booking links.",
  };
}
