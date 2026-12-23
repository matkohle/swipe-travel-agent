import {
  attachVerifiedBookingLinks,
  buildActivityBookingLinks,
  buildFlightBookingLinks,
  resolveTripDates,
} from "@/lib/booking/links";
import { regionOfAirport, type ConcreteRegion } from "@/lib/constants/airports";
import { resolveDestinationHeroImage } from "@/lib/constants/images";
import { estimateActivity } from "@/lib/pricing/activity";
import {
  describeBudgetGap,
  fitsBudget,
  getTripCost,
  type TripCost,
} from "@/lib/pricing/budget";
import {
  estimateFlight,
  estimateFlightTimeText,
  routeDistanceKm,
} from "@/lib/pricing/flight";
import { buildComfortStays, defaultStay } from "@/lib/pricing/stay";
import {
  CLIMATE_LABELS,
  CURRENCY_RATES_FROM_EUR,
  PACE_LABELS,
  REGION_LABELS,
  TRAVEL_STYLE_LABELS,
  formatMoney,
  type AccommodationType,
  type ActivityItem,
  type Climate,
  type DayPlan,
  type FlightSummary,
  type GenerateItinerariesRequest,
  type GenerateItinerariesResponse,
  type ItineraryCard,
  type LearnedTasteProfile,
  type Pace,
  type StaySummary,
  type TravelStyle,
  type TripBrief,
} from "@/types/travel";

interface TemplateActivity {
  idSuffix: string;
  title: string;
  day: number;
  timeOfDay: "Morning" | "Afternoon" | "Evening";
  durationText: string;
  description: string;
  /** Our own idea of a typical price, not a quoted one. */
  eurPerPerson: number;
}

interface TemplateDay {
  day: number;
  title: string;
  summary: string;
  neighborhoods: string[];
  activitySuffixes: string[];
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
  stayType: AccommodationType;
  stayNeighborhood: string;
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
    stayType: "boutique-hotel",
    stayNeighborhood: "Bairro Alto / Príncipe Real",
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
        eurPerPerson: 44,
      },
      {
        idSuffix: "coffee-nata",
        title: "Chiado Specialty Coffee & Pastel de Nata Walk",
        day: 1,
        timeOfDay: "Afternoon",
        durationText: "3h",
        description:
          "Taste warm custard tarts straight from century-old ovens alongside third-wave roasters in Chiado.",
        eurPerPerson: 38,
      },
      {
        idSuffix: "tagus-sail",
        title: "Golden-Hour Tagus River Sail from Belém",
        day: 3,
        timeOfDay: "Evening",
        durationText: "2h",
        description:
          "Glide past the 25 de Abril Bridge and Praça do Comércio at sunset with local Vinho Verde.",
        eurPerPerson: 42,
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
      { title: "Visit Lisboa Official Guide", url: "https://www.visitlisboa.com/en" },
      { title: "Lisbon Travel Guide — Wikivoyage", url: "https://en.wikivoyage.org/wiki/Lisbon" },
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
    stayType: "airbnb-apartment",
    stayNeighborhood: "Cedofeita / Miguel Bombarda",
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
        eurPerPerson: 32,
      },
      {
        idSuffix: "douro-valley",
        title: "Douro Valley Scenic Train & Quinta Vineyard Lunch",
        day: 2,
        timeOfDay: "Morning",
        durationText: "7h",
        description:
          "Ride the riverside Linha do Douro into Pinhão for terraced vineyard tastings and a slow river cruise.",
        eurPerPerson: 78,
      },
      {
        idSuffix: "tiles-walk",
        title: "Miguel Bombarda Galleries & Azulejo Churches Walk",
        day: 3,
        timeOfDay: "Morning",
        durationText: "2h 30m",
        description:
          "Explore São Bento station, Carmo Church, and independent ceramic studios across Cedofeita.",
        eurPerPerson: 28,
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
      { title: "Visit Porto Official Tourism", url: "https://visitporto.travel/en-GB" },
      { title: "Porto — Wikivoyage", url: "https://en.wikivoyage.org/wiki/Porto" },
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
    stayType: "airbnb-apartment",
    stayNeighborhood: "Santo Stefano / Quadrilatero",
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
        eurPerPerson: 62,
      },
      {
        idSuffix: "quadrilatero-aperitivo",
        title: "Quadrilatero Market & Historic Osteria Aperitivo Walk",
        day: 1,
        timeOfDay: "Evening",
        durationText: "2h 30m",
        description:
          "Graze on aged Parmigiano, mortadella, and Lambrusco inside centuries-old university taverns.",
        eurPerPerson: 46,
      },
      {
        idSuffix: "modena-balsamic",
        title: "Modena Rail Hop: Traditional Balsamic Acetaia Tasting",
        day: 3,
        timeOfDay: "Afternoon",
        durationText: "3h 30m",
        description:
          "Ride the 25-minute regional train to taste 25-year barrel-aged Aceto Balsamico Tradizionale.",
        eurPerPerson: 48,
      },
    ],
    dayPlans: [
      {
        day: 1,
        title: "Piazza Maggiore & Quadrilatero Dusk",
        summary:
          "Drop bags in Santo Stefano, stroll the Archiginnasio courtyard, and ease into evening aperitivo.",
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
      { title: "Bologna Welcome Official Guide", url: "https://www.bolognawelcome.com/en" },
      { title: "Bologna — Wikivoyage", url: "https://en.wikivoyage.org/wiki/Bologna" },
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
    stayType: "boutique-hotel",
    stayNeighborhood: "Ljubljana Old Town / Ljubljanica River",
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
        eurPerPerson: 52,
      },
      {
        idSuffix: "ljubljana-wine",
        title: "Ljubljana Riverside Natural Wine & Culinary Walk",
        day: 1,
        timeOfDay: "Evening",
        durationText: "2h 45m",
        description:
          "Sample Vipava Valley orange wines and hearty Carniolan dishes with a local sommelier.",
        eurPerPerson: 54,
      },
      {
        idSuffix: "bohinj-ebike",
        title: "Lake Bohinj & Savica Valley Guided E-Bike Loop",
        day: 3,
        timeOfDay: "Afternoon",
        durationText: "4h",
        description:
          "Cycle past alpine pastures and wooden hayracks inside Triglav National Park.",
        eurPerPerson: 58,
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
      { title: "Visit Ljubljana Official Site", url: "https://www.visitljubljana.com/en/visitors/" },
      { title: "I Feel Slovenia — Lake Bled & Bohinj", url: "https://www.slovenia.info/en" },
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
    stayType: "resort-villa",
    stayNeighborhood: "Bačvice / Hvar Old Town",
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
        eurPerPerson: 66,
      },
      {
        idSuffix: "diocletian-marjan",
        title: "Diocletian's Palace Vaults & Marjan Sunset Walk",
        day: 1,
        timeOfDay: "Afternoon",
        durationText: "2h 30m",
        description:
          "Trace 1,700-year-old Roman stonework inside Split's living old town before climbing pine-covered Marjan Hill.",
        eurPerPerson: 28,
      },
      {
        idSuffix: "hvar-olive-wine",
        title: "Hvar Lavender Fields & Dalmatian Wine Cellar Tasting",
        day: 3,
        timeOfDay: "Evening",
        durationText: "3h",
        description:
          "Taste Plavac Mali reds and cold-pressed olive oils in stone villages above the Adriatic.",
        eurPerPerson: 52,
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
      { title: "Visit Split Official Portal", url: "https://visitsplit.com/en/1/welcome-to-split" },
      { title: "Croatia National Tourist Board — Dalmatia", url: "https://croatia.hr/en-gb/destinations/dalmatia-split" },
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
    stayType: "design-hotel",
    stayNeighborhood: "Indre By / Nyhavn Corner",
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
        eurPerPerson: 34,
      },
      {
        idSuffix: "bakery-bike",
        title: "Christianshavn & Refshaleøen Bakery Bike Tour",
        day: 2,
        timeOfDay: "Morning",
        durationText: "3h",
        description:
          "Pedal across harbour bridges tasting laminated cardamom knots and sourdough rye.",
        eurPerPerson: 52,
      },
      {
        idSuffix: "louisiana-art",
        title: "Louisiana Museum of Modern Art Coastal Rail Excursion",
        day: 3,
        timeOfDay: "Afternoon",
        durationText: "4h",
        description:
          "Short Øresund train north to Denmark's celebrated seaside sculpture park and modern galleries.",
        eurPerPerson: 38,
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
      { title: "VisitCopenhagen Official Guide", url: "https://www.visitcopenhagen.com/" },
      { title: "Copenhagen — Wikivoyage", url: "https://en.wikivoyage.org/wiki/Copenhagen" },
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
    stayType: "boutique-hotel",
    stayNeighborhood: "Centro / La Concha Promenade",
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
        eurPerPerson: 64,
      },
      {
        idSuffix: "zurriola-surf",
        title: "Small-Group Surf Lesson at Zurriola Beach",
        day: 2,
        timeOfDay: "Morning",
        durationText: "2h",
        description:
          "Beginner-friendly Atlantic surf session with wetsuit and board in vibrant Gros.",
        eurPerPerson: 42,
      },
      {
        idSuffix: "txakoli-cider",
        title: "Astigarraga Cider House & Txakoli Vineyard Visit",
        day: 3,
        timeOfDay: "Afternoon",
        durationText: "3h 30m",
        description:
          "Tour rolling Basque hillsides for crisp coastal white wine and traditional cider poured from the kupela.",
        eurPerPerson: 56,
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
      { title: "San Sebastián Turismo", url: "https://www.sansebastianturismoa.eus/en/" },
      { title: "San Sebastián — Wikivoyage", url: "https://en.wikivoyage.org/wiki/San_Sebasti%C3%A1n" },
    ],
  },
  {
    slug: "krakow",
    city: "Kraków",
    country: "Poland",
    iata: "KRK",
    region: "europe",
    tagline: "Gothic market squares, Kazimierz cafés & candlelit jazz cellars",
    vibeTags: ["Historic Squares", "Indie Bookshops", "High Value"],
    styles: ["city-culture", "food-coffee", "hidden-gems", "nightlife"],
    climate: "cool",
    pace: "balanced",
    stayType: "design-hotel",
    stayNeighborhood: "Kazimierz / Old Town Edge",
    honestTradeOff:
      "Winters and shoulder evenings turn crisp quickly — pack a warm outer layer for late courtyard walks in Kazimierz.",
    contrastNote:
      "Rich medieval architecture and creative Kazimierz cafés at one of Europe's best budget ratios",
    activities: [
      {
        idSuffix: "kazimierz-food",
        title: "Kazimierz Street Bites, Pierogi & Craft Beer Walk",
        day: 1,
        timeOfDay: "Evening",
        durationText: "3h",
        description:
          "Sample handmade pierogi, zapiekanki on Plac Nowy, and small-batch Polish craft brews with a local food writer.",
        eurPerPerson: 42,
      },
      {
        idSuffix: "wieliczka-salt",
        title: "Wieliczka Salt Mine Underground Chapels Tour",
        day: 2,
        timeOfDay: "Morning",
        durationText: "4h",
        description:
          "Descend into centuries-old subterranean chambers and salt-carved cathedrals just outside Kraków.",
        eurPerPerson: 48,
      },
      {
        idSuffix: "wawel-vistula",
        title: "Wawel Hill Courtyards & Vistula Sunset Cruise",
        day: 3,
        timeOfDay: "Afternoon",
        durationText: "2h 30m",
        description:
          "Explore Renaissance royal arcades before drifting along the Vistula past Wawel Castle.",
        eurPerPerson: 34,
      },
    ],
    dayPlans: [
      {
        day: 1,
        title: "Rynek Główny & Kazimierz Evenings",
        summary:
          "Check into Kazimierz, stroll Europe's largest medieval square, and tuck into pierogi and basement jazz bars.",
        neighborhoods: ["Stare Miasto", "Kazimierz"],
        activitySuffixes: ["kazimierz-food"],
      },
      {
        day: 2,
        title: "Wieliczka Salt Chambers & Podgórze",
        summary:
          "Morning excursion to Wieliczka followed by coffee roasters and ceramic boutiques across the footbridge in Podgórze.",
        neighborhoods: ["Wieliczka", "Podgórze"],
        activitySuffixes: ["wieliczka-salt"],
      },
      {
        day: 3,
        title: "Wawel Castle & Vistula Boulevards",
        summary:
          "Morning on Wawel Hill, lazy afternoon river cruise, and evening cocktails in converted tramway halls.",
        neighborhoods: ["Wawel", "Stradom"],
        activitySuffixes: ["wawel-vistula"],
      },
      {
        day: 4,
        title: "Planty Park & Milk Bar Breakfast",
        summary:
          "Walk the green belt ringing Old Town and grab fresh obwarzanek bagels before heading to KRK.",
        neighborhoods: ["Planty", "Kleparz"],
        activitySuffixes: [],
      },
    ],
    sources: [
      { title: "Visit Kraków Official Portal", url: "https://visitkrakow.com/" },
      { title: "Kraków — Wikivoyage", url: "https://en.wikivoyage.org/wiki/Krak%C3%B3w" },
    ],
  },
  {
    slug: "valencia",
    city: "Valencia",
    country: "Spain",
    iata: "VLC",
    region: "europe",
    tagline: "Turia sunken gardens, wood-fired paella & golden Malvarrosa sand",
    vibeTags: ["Beach & City", "Turia Bike Park", "Real Paella"],
    styles: ["beach-sun", "food-coffee", "relaxed-pace", "art-design"],
    climate: "warm",
    pace: "relaxed",
    stayType: "boutique-hotel",
    stayNeighborhood: "El Carmen / Ruzafa",
    honestTradeOff:
      "Authentic Valencian paella is cooked to order for lunch only — skip touristy evening paella boards near the main squares.",
    contrastNote:
      "Sunny Mediterranean beaches linked by a 9km car-free river park at gentler prices than Barcelona",
    activities: [
      {
        idSuffix: "albufera-paella",
        title: "Albufera Lagoon Boat Ride & Wood-Fired Paella Lunch",
        day: 2,
        timeOfDay: "Afternoon",
        durationText: "4h 30m",
        description:
          "Cruise the rice-paddy lagoons south of Valencia and learn traditional orange-wood paella cooking.",
        eurPerPerson: 62,
      },
      {
        idSuffix: "turia-arts-bike",
        title: "Turia Gardens & City of Arts Architecture Bike Tour",
        day: 1,
        timeOfDay: "Morning",
        durationText: "3h",
        description:
          "Cycle down the lush sunken riverbed from El Carmen past Calatrava's futuristic pools to the sea.",
        eurPerPerson: 34,
      },
      {
        idSuffix: "mercado-tapas",
        title: "Mercado Central & Ruzafa Vermouth Tasting",
        day: 3,
        timeOfDay: "Evening",
        durationText: "2h 30m",
        description:
          "Pair fresh Valencian citrus, Jamón Ibérico, and esgarraet across bustling Ruzafa bars.",
        eurPerPerson: 46,
      },
    ],
    dayPlans: [
      {
        day: 1,
        title: "Turia Park Bike & Old Town Plazas",
        summary:
          "Pedal the palm-lined former riverbed to the Mediterranean coast and unwind in El Carmen plazas.",
        neighborhoods: ["El Carmen", "Turia Gardens"],
        activitySuffixes: ["turia-arts-bike"],
      },
      {
        day: 2,
        title: "Malvarrosa Morning & Albufera Rice Fields",
        summary:
          "Morning swim on Malvarrosa Beach followed by lagoon boats and wood-fired paella at sunset.",
        neighborhoods: ["Malvarrosa", "El Palmar"],
        activitySuffixes: ["albufera-paella"],
      },
      {
        day: 3,
        title: "Mercado Central & Ruzafa Design Lanes",
        summary:
          "Browse Art Nouveau market stalls, sip cold horchata, and hop Ruzafa tapas terraces.",
        neighborhoods: ["Ciutat Vella", "Ruzafa"],
        activitySuffixes: ["mercado-tapas"],
      },
      {
        day: 4,
        title: "Silk Exchange & Farewell Horchata",
        summary:
          "Visit UNESCO-listed La Lonja de la Seda before the 20-minute metro out to VLC.",
        neighborhoods: ["El Mercat", "Colón"],
        activitySuffixes: [],
      },
    ],
    sources: [
      { title: "Visit Valencia Official Guide", url: "https://www.visitvalencia.com/en" },
      { title: "Valencia — Wikivoyage", url: "https://en.wikivoyage.org/wiki/Valencia" },
    ],
  },
  {
    slug: "prague",
    city: "Prague",
    country: "Czechia",
    iata: "PRG",
    region: "europe",
    tagline: "Spire-filled river bends, Vinohrady cafés & timeless bookshops",
    vibeTags: ["Vltava Views", "Specialty Roasters", "Storybook Lanes"],
    styles: ["city-culture", "food-coffee", "art-design", "hidden-gems"],
    climate: "cool",
    pace: "balanced",
    stayType: "design-hotel",
    stayNeighborhood: "Nové Město / Vinohrady Border",
    honestTradeOff:
      "Charles Bridge and Old Town Square pack tight from mid-morning — timing castle walks at dawn or crossing to Letná Park restores calm.",
    contrastNote:
      "Grand Baroque skylines paired with vibrant independent cafés in Vinohrady and Karlín",
    activities: [
      {
        idSuffix: "vinohrady-coffee",
        title: "Karlín & Vinohrady Third-Wave Coffee & Bistro Crawl",
        day: 1,
        timeOfDay: "Afternoon",
        durationText: "3h",
        description:
          "Skip the tourist traps and taste Czech craft roasters, koláče pastries, and natural Moravian wines.",
        eurPerPerson: 44,
      },
      {
        idSuffix: "hradčany-dawn",
        title: "Prague Castle Gardens & Malá Strana Backstreets Walk",
        day: 2,
        timeOfDay: "Morning",
        durationText: "3h",
        description:
          "Wind up quiet cobblestone stairs to Strahov Monastery library and panoramic castle terraces.",
        eurPerPerson: 36,
      },
      {
        idSuffix: "vltava-jazz",
        title: "Vltava River Evening Sail & Live Jazz Cellar",
        day: 3,
        timeOfDay: "Evening",
        durationText: "2h 30m",
        description:
          "Admire lit river bridges from the water before an intimate acoustic jazz set in Staré Město.",
        eurPerPerson: 45,
      },
    ],
    dayPlans: [
      {
        day: 1,
        title: "Vinohrady Cafés & Letná Sunset",
        summary:
          "Drop bags in Nové Město, explore Vinohrady espresso bars, and catch panoramic bridge views from Letná Park.",
        neighborhoods: ["Vinohrady", "Letná"],
        activitySuffixes: ["vinohrady-coffee"],
      },
      {
        day: 2,
        title: "Hradčany Terraces & Malá Strana",
        summary:
          "Cross Charles Bridge early toward Prague Castle and descend through quiet Wallenstein Garden lanes.",
        neighborhoods: ["Hradčany", "Malá Strana"],
        activitySuffixes: ["hradčany-dawn"],
      },
      {
        day: 3,
        title: "DOX Contemporary Art & Jazz Night",
        summary:
          "Morning tram to Holešovice galleries and design shops, ending with Vltava lights and cellar jazz.",
        neighborhoods: ["Holešovice", "Staré Město"],
        activitySuffixes: ["vltava-jazz"],
      },
      {
        day: 4,
        title: "Naplavka Farmers Market & Departure",
        summary:
          "Riverside coffee and fresh baked goods along Rašínovo nábřeží before heading to PRG.",
        neighborhoods: ["Nové Město", "Náplavka"],
        activitySuffixes: [],
      },
    ],
    sources: [
      { title: "Prague City Tourism Official Guide", url: "https://prague.eu/en/" },
      { title: "Prague — Wikivoyage", url: "https://en.wikivoyage.org/wiki/Prague" },
    ],
  },
  {
    slug: "vienna",
    city: "Vienna",
    country: "Austria",
    iata: "VIE",
    region: "europe",
    tagline: "Secessionist galleries, marble coffeehouses & hillside heurigen",
    vibeTags: ["Museum Quarter", "Heuriger Wine", "Café Culture"],
    styles: ["art-design", "city-culture", "food-coffee", "relaxed-pace"],
    climate: "mild",
    pace: "relaxed",
    stayType: "boutique-hotel",
    stayNeighborhood: "Mariahilf / Neubau",
    honestTradeOff:
      "Many major palaces and museums close around 18:00 — shift evening energy toward Grinzing wine taverns and Neubau bistros.",
    contrastNote:
      "Effortless transit, imperial art collections, and unhurried café mornings",
    activities: [
      {
        idSuffix: "belvedere-klimt",
        title: "Belvedere Palace & Secession Art Nouveau Tour",
        day: 2,
        timeOfDay: "Morning",
        durationText: "2h 30m",
        description:
          "See Klimt and Schiele masterpieces inside Upper Belvedere alongside Otto Wagner architectural gems.",
        eurPerPerson: 42,
      },
      {
        idSuffix: "naschmarkt-coffee",
        title: "Naschmarkt & Historic Coffeehouse Tasting Walk",
        day: 1,
        timeOfDay: "Afternoon",
        durationText: "3h",
        description:
          "Compare classic Melange and Sachertorte traditions with Vienna's newer Neubau specialty roasters.",
        eurPerPerson: 46,
      },
      {
        idSuffix: "grinzing-heuriger",
        title: "Kahlenberg Vineyard Walk & Heuriger Wine Dinner",
        day: 3,
        timeOfDay: "Evening",
        durationText: "3h 30m",
        description:
          "Take the streetcar into Vienna's hillside vineyards for Grüner Veltliner flights overlooking the Danube.",
        eurPerPerson: 58,
      },
    ],
    dayPlans: [
      {
        day: 1,
        title: "Neubau Boutiques & Naschmarkt",
        summary:
          "Check in near MuseumsQuartier, browse Spittelberg design lanes, and graze through Naschmarkt stalls.",
        neighborhoods: ["Neubau", "Mariahilf"],
        activitySuffixes: ["naschmarkt-coffee"],
      },
      {
        day: 2,
        title: "Belvedere Gardens & Kunsthistorisches",
        summary:
          "Morning masterpieces at Upper Belvedere followed by sunset drinks in the MuseumsQuartier courtyards.",
        neighborhoods: ["Landstraße", "Innere Stadt"],
        activitySuffixes: ["belvedere-klimt"],
      },
      {
        day: 3,
        title: "Prater Woods & Grinzing Vineyards",
        summary:
          "Morning cycle along the Prater chestnut avenues and golden-hour wine tasting in the Vienna Woods.",
        neighborhoods: ["Leopoldstadt", "Grinzing"],
        activitySuffixes: ["grinzing-heuriger"],
      },
      {
        day: 4,
        title: "Café Hawelka & City Airport Train",
        summary:
          "Slow melange over morning papers before boarding the 16-minute CAT train to VIE.",
        neighborhoods: ["Innere Stadt", "Wien Mitte"],
        activitySuffixes: [],
      },
    ],
    sources: [
      { title: "Vienna Tourist Board Official Guide", url: "https://www.wien.info/en" },
      { title: "Vienna — Wikivoyage", url: "https://en.wikivoyage.org/wiki/Vienna" },
    ],
  },
  {
    slug: "athens",
    city: "Athens",
    country: "Greece",
    iata: "ATH",
    region: "europe",
    tagline: "Marble hills at twilight, Koukaki bistros & Saronic cove ferries",
    vibeTags: ["Acropolis Dusk", "Meze Tavernas", "Island Day Hop"],
    styles: ["city-culture", "food-coffee", "beach-sun", "nightlife"],
    climate: "warm",
    pace: "balanced",
    stayType: "design-hotel",
    stayNeighborhood: "Psyrri / Koukaki",
    honestTradeOff:
      "Midday summer heat radiates off limestone hills — schedule Acropolis walks for opening hour or golden dusk and linger over shaded lunches.",
    contrastNote:
      "Ancient marble vistas paired with vibrant street-art neighborhoods and nearby island swims",
    activities: [
      {
        idSuffix: "acropolis-dawn",
        title: "Early-Access Acropolis & Plaka Backstreets Walk",
        day: 2,
        timeOfDay: "Morning",
        durationText: "3h",
        description:
          "Enter the Parthenon hill ahead of cruise crowds before wandering whitewashed Anafiotika lanes.",
        eurPerPerson: 48,
      },
      {
        idSuffix: "psyrri-meze",
        title: "Central Market & Koukaki Evening Meze Tasting",
        day: 1,
        timeOfDay: "Evening",
        durationText: "3h",
        description:
          "Taste aged Greek cheeses, oregano olives, souvlaki, and natural Assyrtiko wines across local haunts.",
        eurPerPerson: 52,
      },
      {
        idSuffix: "aegina-hydra",
        title: "Saronic Bay Swim & Riviera Sunset Catamaran",
        day: 3,
        timeOfDay: "Afternoon",
        durationText: "4h 30m",
        description:
          "Sail out from Alimos Marina along the Athens Riviera for turquoise cove swims and sunset views.",
        eurPerPerson: 72,
      },
    ],
    dayPlans: [
      {
        day: 1,
        title: "Psyrri Courtyards & Rooftop Acropolis Dusk",
        summary:
          "Ride the metro into Monastiraki, settle into Psyrri, and kick off with evening meze and tsipouro.",
        neighborhoods: ["Psyrri", "Monastiraki"],
        activitySuffixes: ["psyrri-meze"],
      },
      {
        day: 2,
        title: "Parthenon Morning & Exarchia Bookshops",
        summary:
          "Beat the sun on the Acropolis, lunch in leafy Koukaki, and catch sunset from Filopappou Hill.",
        neighborhoods: ["Acropolis", "Koukaki", "Anafiotika"],
        activitySuffixes: ["acropolis-dawn"],
      },
      {
        day: 3,
        title: "Athens Riviera Coast & Pangrati Wine Bars",
        summary:
          "Afternoon swim along the Saronic Gulf followed by late-night cocktails in Pangrati.",
        neighborhoods: ["Alimos", "Pangrati"],
        activitySuffixes: ["aegina-hydra"],
      },
      {
        day: 4,
        title: "Freddo Espresso & National Gardens",
        summary:
          "Slow shaded coffee in Kolonaki before catching the express train out to ATH.",
        neighborhoods: ["Kolonaki", "Syntagma"],
        activitySuffixes: [],
      },
    ],
    sources: [
      { title: "This is Athens Official Guide", url: "https://www.thisisathens.org/" },
      { title: "Athens — Wikivoyage", url: "https://en.wikivoyage.org/wiki/Athens" },
    ],
  },
  {
    slug: "nice",
    city: "Nice",
    country: "France",
    iata: "NCE",
    region: "europe",
    tagline: "Turquoise Mediterranean bays, pastel old town & perched hilltop villages",
    vibeTags: ["Riviera Coast", "Market Socca", "Village Hops"],
    styles: ["beach-sun", "food-coffee", "relaxed-pace", "art-design"],
    climate: "warm",
    pace: "relaxed",
    stayType: "boutique-hotel",
    stayNeighborhood: "Fleurs / Promenade Corner",
    honestTradeOff:
      "Nice's shoreline consists of smooth white pebbles rather than soft sand — bring water shoes or hop 12 minutes by train to sandy Villefranche-sur-Mer.",
    contrastNote:
      "Effortless Côte d'Azur sea air, Matisse light, and coastal rail villages without St-Tropez markups",
    activities: [
      {
        idSuffix: "vieux-nice-food",
        title: "Cours Saleya Flower Market & Socca Tasting Walk",
        day: 1,
        timeOfDay: "Afternoon",
        durationText: "2h 45m",
        description:
          "Taste crispy chickpea socca, pissaladière, and Provençal rosé through Vieux Nice's ochre alleys.",
        eurPerPerson: 48,
      },
      {
        idSuffix: "eze-villefranche",
        title: "Cap-Ferrat Coastal Path & Perched Èze Village",
        day: 2,
        timeOfDay: "Morning",
        durationText: "4h 30m",
        description:
          "Walk cliffside Mediterranean paths overlooking yachts before climbing botanical cactus gardens in Èze.",
        eurPerPerson: 52,
      },
      {
        idSuffix: "chagall-matisse",
        title: "Cimiez Olive Groves & Matisse / Chagall Museum Pass",
        day: 3,
        timeOfDay: "Afternoon",
        durationText: "2h 30m",
        description:
          "Take the hillside bus to sunlit olive gardens housing Riviera masterworks.",
        eurPerPerson: 34,
      },
    ],
    dayPlans: [
      {
        day: 1,
        title: "Promenade des Anglais & Vieux Nice",
        summary:
          "Quick airport tram to town, afternoon market grazing in Vieux Nice, and sunset above Castle Hill.",
        neighborhoods: ["Vieux Nice", "Promenade"],
        activitySuffixes: ["vieux-nice-food"],
      },
      {
        day: 2,
        title: "Saint-Jean-Cap-Ferrat & Èze Cliffs",
        summary:
          "Morning coastal hike from Villefranche cove around Cap-Ferrat and afternoon views from Èze.",
        neighborhoods: ["Villefranche-sur-Mer", "Èze"],
        activitySuffixes: ["eze-villefranche"],
      },
      {
        day: 3,
        title: "Cimiez Art Hills & Port Lympia",
        summary:
          "Quiet museum morning amid olive trees followed by aperitif along Port Lympia's antique quarter.",
        neighborhoods: ["Cimiez", "Port Lympia"],
        activitySuffixes: ["chagall-matisse"],
      },
      {
        day: 4,
        title: "Morning Swim & Croissants",
        summary:
          "Early plunge in the Baie des Anges and patisserie stop before the 15-minute tram to NCE.",
        neighborhoods: ["Les Fleurs", "Carré d'Or"],
        activitySuffixes: [],
      },
    ],
    sources: [
      { title: "Explore Nice Côte d'Azur", url: "https://www.explorenicecotedazur.com/en/" },
      { title: "Nice — Wikivoyage", url: "https://en.wikivoyage.org/wiki/Nice" },
    ],
  },
  {
    slug: "barcelona",
    city: "Barcelona",
    country: "Spain",
    iata: "BCN",
    region: "europe",
    tagline: "Modernist facades, vermouth bars & sunset Barceloneta boardwalks",
    vibeTags: ["Gaudí & Design", "Vermouth Hours", "City + Sea"],
    styles: ["art-design", "city-culture", "food-coffee", "nightlife"],
    climate: "warm",
    pace: "active",
    stayType: "design-hotel",
    stayNeighborhood: "Eixample / Tetuán",
    honestTradeOff:
      "Headline sights like Sagrada Família sell out days ahead — pre-booking morning slots keeps afternoons free for Gràcia squares and beach walks.",
    contrastNote:
      "High-energy Mediterranean design culture, sunlit architecture, and late-evening tapas streets",
    activities: [
      {
        idSuffix: "sagrada-morning",
        title: "Sagrada Família Guided Morning Entry & Eixample Walk",
        day: 2,
        timeOfDay: "Morning",
        durationText: "2h 30m",
        description:
          "Step inside Gaudí's stained-glass basilica when morning sun floods the nave columns.",
        eurPerPerson: 52,
      },
      {
        idSuffix: "born-tapas",
        title: "El Born & Sant Antoni Vermouth & Tapas Crawl",
        day: 1,
        timeOfDay: "Evening",
        durationText: "3h",
        description:
          "Sip barrel-aged Catalan vermouth with bomba croquettes and fresh seafood across neighborhood bodegas.",
        eurPerPerson: 58,
      },
      {
        idSuffix: "montjuic-cable",
        title: "Montjuïc Fundació Joan Miró & Coastal Sunset",
        day: 3,
        timeOfDay: "Afternoon",
        durationText: "3h",
        description:
          "Explore Miró's sunlit hilltop foundation and botanical terraces overlooking the harbour.",
        eurPerPerson: 38,
      },
    ],
    dayPlans: [
      {
        day: 1,
        title: "Eixample Coffee & El Born Bodegas",
        summary:
          "Check into Casa Bonay, stroll Passeig de Gràcia modernist facades, and dive into El Born's vermouth hour.",
        neighborhoods: ["Eixample", "El Born"],
        activitySuffixes: ["born-tapas"],
      },
      {
        day: 2,
        title: "Gaudí Light & Gràcia Plazas",
        summary:
          "Morning light inside Sagrada Família followed by shaded terrace lunches in bohemian Vila de Gràcia.",
        neighborhoods: ["Sagrada Família", "Gràcia"],
        activitySuffixes: ["sagrada-morning"],
      },
      {
        day: 3,
        title: "Montjuïc Art & Barceloneta Dusk",
        summary:
          "Afternoon galleries on Montjuïc Hill before cycling down to Barceloneta for sunset sea breeze.",
        neighborhoods: ["Montjuïc", "Barceloneta"],
        activitySuffixes: ["montjuic-cable"],
      },
      {
        day: 4,
        title: "Sant Antoni Market & Departure",
        summary:
          "Morning espresso and patisserie pastries at Sant Antoni before catching the Aerobus to BCN.",
        neighborhoods: ["Sant Antoni", "Poble Sec"],
        activitySuffixes: [],
      },
    ],
    sources: [
      { title: "Barcelona Turisme Official Guide", url: "https://www.barcelonaturisme.com/wv3/en/" },
      { title: "Barcelona — Wikivoyage", url: "https://en.wikivoyage.org/wiki/Barcelona" },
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
    stayType: "design-hotel",
    stayNeighborhood: "Miðborg (101 Reykjavik / Laugavegur)",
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
        eurPerPerson: 78,
      },
      {
        idSuffix: "sky-lagoon",
        title: "Sky Lagoon Oceanfront 7-Step Geothermal Ritual",
        day: 1,
        timeOfDay: "Evening",
        durationText: "2h 30m",
        description:
          "Soak in cliffside infinity geothermal waters overlooking the North Atlantic with turf-house sauna.",
        eurPerPerson: 82,
      },
      {
        idSuffix: "south-coast",
        title: "South Coast Black Sand Reynisfjara & Skógafoss Hike",
        day: 3,
        timeOfDay: "Morning",
        durationText: "9h",
        description:
          "Walk behind Seljalandsfoss waterfall and trace hexagonal basalt columns on the Atlantic shore.",
        eurPerPerson: 88,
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
      { title: "Visit Reykjavik Official Portal", url: "https://visitreykjavik.is/" },
      { title: "Visit Iceland — South & Capital", url: "https://www.visiticeland.com/" },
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
    stayType: "boutique-hotel",
    stayNeighborhood: "Medina (Mouassine)",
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
        eurPerPerson: 46,
      },
      {
        idSuffix: "majorelle-ysl",
        title: "Jardin Majorelle & Yves Saint Laurent Museum Entry",
        day: 1,
        timeOfDay: "Afternoon",
        durationText: "2h 30m",
        description:
          "Step out of the Medina bustle into cobalt-blue botanical gardens and Berber heritage exhibits.",
        eurPerPerson: 32,
      },
      {
        idSuffix: "agafay-dusk",
        title: "Agafay Stone Desert Sunset & Lantern Dinner",
        day: 3,
        timeOfDay: "Evening",
        durationText: "4h 30m",
        description:
          "Head 45 minutes south toward the High Atlas foothills for mint tea and dinner under desert skies.",
        eurPerPerson: 66,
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
      { title: "Visit Morocco — Marrakesh", url: "https://www.visitmorocco.com/en/travel/marrakesh" },
      { title: "Marrakesh — Wikivoyage", url: "https://en.wikivoyage.org/wiki/Marrakesh" },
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
    stayType: "design-hotel",
    stayNeighborhood: "Nakagyo / Karasuma Oike",
    honestTradeOff:
      "Long-haul flights from Europe or North America absorb a large share of shorter-trip budgets — stretching to 6+ nights dramatically improves value per day.",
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
        eurPerPerson: 48,
      },
      {
        idSuffix: "nishiki-pontocho",
        title: "Nishiki Market & Pontocho Alley Tasting Tour",
        day: 1,
        timeOfDay: "Evening",
        durationText: "3h",
        description:
          "Sample yuba, grilled skewers, and small-batch Kyoto sake across lantern-lit alleyways.",
        eurPerPerson: 68,
      },
      {
        idSuffix: "uji-matcha",
        title: "Private Machiya Matcha Whisking & Wagashi Session",
        day: 3,
        timeOfDay: "Afternoon",
        durationText: "1h 45m",
        description:
          "Learn ceremonial tea preparation with stone-milled Uji matcha in a restored wooden townhouse.",
        eurPerPerson: 52,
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
      { title: "Kyoto Official Travel Guide", url: "https://kyoto.travel/en/" },
      { title: "Japan National Tourism Organization — Kyoto", url: "https://www.japan.travel/en/destinations/kansai/kyoto/" },
    ],
  },
  {
    slug: "tokyo",
    city: "Tokyo",
    country: "Japan",
    iata: "HND",
    region: "asia",
    tagline: "Nakameguro listening bars, Yanaka alleyways & precision izakayas",
    vibeTags: ["Vinyl & Kissaten", "Design Districts", "Street Izakayas"],
    styles: ["city-culture", "food-coffee", "art-design", "nightlife"],
    climate: "mild",
    pace: "active",
    stayType: "design-hotel",
    stayNeighborhood: "Tomigaya / Yoyogi Park",
    honestTradeOff:
      "Intercontinental flights to Tokyo eat quickly into short-trip budgets, and sprawling wards mean picking two adjacent neighborhoods per day beats crisscrossing town.",
    contrastNote:
      "Hyper-detailed craft cafés, electric street life, and tranquil parkside neighborhoods",
    activities: [
      {
        idSuffix: "tsukiji-yanaka",
        title: "Tsukiji Outer Market & Yanaka Old-Town Tasting Walk",
        day: 1,
        timeOfDay: "Morning",
        durationText: "3h",
        description:
          "Sample tamagoyaki, grilled scallops, and hand-drip coffee through Tokyo's preserved Shitamachi lanes.",
        eurPerPerson: 62,
      },
      {
        idSuffix: "yokocho-izakaya",
        title: "Omoide Yokocho & Shimokitazawa Izakaya Night Crawl",
        day: 2,
        timeOfDay: "Evening",
        durationText: "3h",
        description:
          "Pair charcoal yakitori and yuzu highballs across Tokyo's tiny wooden counter alleys.",
        eurPerPerson: 68,
      },
      {
        idSuffix: "nezu-aoyama",
        title: "Nezu Museum Garden & Kiyosumi Roastery Architecture Walk",
        day: 3,
        timeOfDay: "Afternoon",
        durationText: "2h 45m",
        description:
          "Trace Kengo Kuma timber galleries and minimalist third-wave roasters east of the Sumida River.",
        eurPerPerson: 44,
      },
    ],
    dayPlans: [
      {
        day: 1,
        title: "Tomigaya Roasters & Yanaka Stroll",
        summary:
          "Arrive at HND, wander Shibuya's quiet Tomigaya lanes, and taste classic street staples in Yanaka.",
        neighborhoods: ["Tomigaya", "Yanaka"],
        activitySuffixes: ["tsukiji-yanaka"],
      },
      {
        day: 2,
        title: "Meiji Shrine & Shimokitazawa Nights",
        summary:
          "Morning forest walk in Yoyogi, afternoon vintage browsing in Shimokitazawa, and smoky yakitori alleys.",
        neighborhoods: ["Harajuku", "Shimokitazawa"],
        activitySuffixes: ["yokocho-izakaya"],
      },
      {
        day: 3,
        title: "Aoyama Design & Kiyosumi Coffee",
        summary:
          "Spend the afternoon amidst architectural museums in Minami-Aoyama and riverside roasters in Kiyosumi.",
        neighborhoods: ["Aoyama", "Kiyosumi-Shirakawa"],
        activitySuffixes: ["nezu-aoyama"],
      },
      {
        day: 4,
        title: "Nakameguro Canal & Haneda Hop",
        summary:
          "Pick up stationery and matcha sweets along the Meguro River before the fast rail to HND.",
        neighborhoods: ["Nakameguro", "Daikanyama"],
        activitySuffixes: [],
      },
    ],
    sources: [
      { title: "GO TOKYO Official Travel Guide", url: "https://www.gotokyo.org/en/" },
      { title: "Tokyo — Wikivoyage", url: "https://en.wikivoyage.org/wiki/Tokyo" },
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
    stayType: "design-hotel",
    stayNeighborhood: "Hongdae / Yeonnam-dong",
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
        eurPerPerson: 58,
      },
      {
        idSuffix: "bukchon-palace",
        title: "Gyeongbokgung Palace & Bukchon Hanok Architecture Stroll",
        day: 2,
        timeOfDay: "Morning",
        durationText: "3h",
        description:
          "Explore Joseon-era courtyards backed by Bugaksan peaks and artisan tea houses in Samcheong-dong.",
        eurPerPerson: 38,
      },
      {
        idSuffix: "seongsu-design",
        title: "Seongsu-dong Roasteries & Indie Design Studio Crawl",
        day: 3,
        timeOfDay: "Afternoon",
        durationText: "3h",
        description:
          "Tour converted shoe factories housing Seoul's sharpest perfumers, galleries, and architectural cafés.",
        eurPerPerson: 44,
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
      { title: "Visit Seoul Net Official Guide", url: "https://english.visitseoul.net/" },
      { title: "Seoul — Wikivoyage", url: "https://en.wikivoyage.org/wiki/Seoul" },
    ],
  },
  {
    slug: "taipei",
    city: "Taipei",
    country: "Taiwan",
    iata: "TPE",
    region: "asia",
    tagline: "Mountain tea houses, lively night markets & cypress hot springs",
    vibeTags: ["Night Markets", "Oolong Tea", "Hot Springs"],
    styles: ["food-coffee", "nature-hiking", "hidden-gems", "city-culture"],
    climate: "warm",
    pace: "balanced",
    stayType: "boutique-hotel",
    stayNeighborhood: "Da'an / Zhongxiao",
    honestTradeOff:
      "Humidity and sudden subtropical showers pop up year-round — pack a compact umbrella and lean into covered night markets and Maokong tea pavilions.",
    contrastNote:
      "Vibrant Taiwanese street kitchens balanced with misty mountain tea trails minutes from downtown",
    activities: [
      {
        idSuffix: "raohe-market",
        title: "Dadaocheng Historic Lanes & Raohe Night Market Feast",
        day: 1,
        timeOfDay: "Evening",
        durationText: "3h",
        description:
          "Graze pepper buns, sesame mochi, and oolong milk tea amid glowing market lanterns.",
        eurPerPerson: 42,
      },
      {
        idSuffix: "maokong-tea",
        title: "Maokong Gondola & High-Mountain Oolong Tasting",
        day: 2,
        timeOfDay: "Afternoon",
        durationText: "4h",
        description:
          "Glide above lush bamboo peaks for gongfu-style Muzha Tieguanyin tea ceremonies.",
        eurPerPerson: 46,
      },
      {
        idSuffix: "beitou-yangmingshan",
        title: "Beitou Thermal Valley & Yangmingshan Volcanic Trail",
        day: 3,
        timeOfDay: "Morning",
        durationText: "4h 30m",
        description:
          "Hike steaming sulfur vents in Yangmingshan National Park before soaking in Beitou cedar springs.",
        eurPerPerson: 52,
      },
    ],
    dayPlans: [
      {
        day: 1,
        title: "Dihua Street & Raohe Market Dusk",
        summary:
          "Express MRT from TPE into Da'an, browse Dihua apothecaries, and dine across Raohe stalls.",
        neighborhoods: ["Dadaocheng", "Songshan"],
        activitySuffixes: ["raohe-market"],
      },
      {
        day: 2,
        title: "Yongkang Noodles & Maokong Tea Hills",
        summary:
          "Morning coffee in Fujin Street's leafy alleys followed by misty gondola tea tastings above Taipei.",
        neighborhoods: ["Da'an", "Maokong"],
        activitySuffixes: ["maokong-tea"],
      },
      {
        day: 3,
        title: "Yangmingshan Peaks & Beitou Springs",
        summary:
          "Volcanic mountain hike and mineral spring soak before evening cocktails in Xinyi.",
        neighborhoods: ["Yangmingshan", "Beitou"],
        activitySuffixes: ["beitou-yangmingshan"],
      },
      {
        day: 4,
        title: "Huashan Creative Park & Departure",
        summary:
          "Browse Taiwanese stationery and pineapple cakes at Huashan 1914 before Airport MRT back to TPE.",
        neighborhoods: ["Zhongzheng", "Da'an"],
        activitySuffixes: [],
      },
    ],
    sources: [
      { title: "Travel Taipei Official Guide", url: "https://www.travel.taipei/en" },
      { title: "Taipei — Wikivoyage", url: "https://en.wikivoyage.org/wiki/Taipei" },
    ],
  },
  {
    slug: "bangkok",
    city: "Bangkok",
    country: "Thailand",
    iata: "BKK",
    region: "asia",
    tagline: "Chao Phraya ferries, Charoenkrung galleries & spice-forward markets",
    vibeTags: ["Canal Boats", "Street Kitchens", "Creative Warehouses"],
    styles: ["food-coffee", "city-culture", "nightlife", "hidden-gems"],
    climate: "warm",
    pace: "active",
    stayType: "design-hotel",
    stayNeighborhood: "Charoenkrung / Silom",
    honestTradeOff:
      "Bangkok street traffic crawls at rush hour — stick to river express ferries and elevated BTS Skytrain lines for effortless movement.",
    contrastNote:
      "Electric tropical night markets, river shrines, and booming contemporary coffee culture",
    activities: [
      {
        idSuffix: "talat-noi-food",
        title: "Talat Noi & Chinatown Midnight Tuk-Tuk Food Tour",
        day: 1,
        timeOfDay: "Evening",
        durationText: "3h 30m",
        description:
          "Zip past neon Yaowarat woks for Michelin-Bib crab omelettes, boat noodles, and mango sticky rice.",
        eurPerPerson: 52,
      },
      {
        idSuffix: "thonburi-klongs",
        title: "Thonburi Longtail Canal Boat & Wat Arun Dawn Visit",
        day: 2,
        timeOfDay: "Morning",
        durationText: "3h",
        description:
          "Glide along shaded stilted wooden canals past orchid gardens and porcelain temple spires.",
        eurPerPerson: 44,
      },
      {
        idSuffix: "thai-market-cook",
        title: "Klong Toei Market & Heritage Curry Paste Class",
        day: 3,
        timeOfDay: "Afternoon",
        durationText: "3h 30m",
        description:
          "Source fresh galangal, kaffir lime, and holy basil before pounding green curry paste in a teak house.",
        eurPerPerson: 48,
      },
    ],
    dayPlans: [
      {
        day: 1,
        title: "Charoenkrung Galleries & Yaowarat Dusk",
        summary:
          "Settle near the river, browse Warehouse 30 art spaces, and dive into Chinatown's sizzling woks.",
        neighborhoods: ["Charoenkrung", "Yaowarat"],
        activitySuffixes: ["talat-noi-food"],
      },
      {
        day: 2,
        title: "Thonburi Klongs & Old Town Roasters",
        summary:
          "Morning canal longtail ride and afternoon specialty iced coffee overlooking Wat Pho.",
        neighborhoods: ["Thonburi", "Tha Tien"],
        activitySuffixes: ["thonburi-klongs"],
      },
      {
        day: 3,
        title: "Ari Cafés & Rooftop Sundowners",
        summary:
          "Thai cooking workshop followed by leafy Ari coffee bars and skyline twilight views.",
        neighborhoods: ["Ari", "Silom"],
        activitySuffixes: ["thai-market-cook"],
      },
      {
        day: 4,
        title: "Lumpini Morning & Airport Rail",
        summary:
          "Early stroll beneath Lumpini banyan trees and last mango smoothies before catching the link to BKK.",
        neighborhoods: ["Lumpini", "Phaya Thai"],
        activitySuffixes: [],
      },
    ],
    sources: [
      { title: "Tourism Authority of Thailand — Bangkok", url: "https://www.tourismthailand.org/Destinations/Provinces/Bangkok/219" },
      { title: "Bangkok — Wikivoyage", url: "https://en.wikivoyage.org/wiki/Bangkok" },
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
    stayType: "resort-villa",
    stayNeighborhood: "Centro / Jalatlaco Edge",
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
        eurPerPerson: 64,
      },
      {
        idSuffix: "monte-alban",
        title: "Monte Albán Sunrise Ruins & Teotitlán Textile Weavers",
        day: 3,
        timeOfDay: "Morning",
        durationText: "5h",
        description:
          "Walk hilltop Zapotec plazas at dawn, then visit cochineal-dyed wool weavers in Teotitlán del Valle.",
        eurPerPerson: 58,
      },
      {
        idSuffix: "mezcal-palenque",
        title: "Santiago Matatlán Artisanal Mezcal Palenque Tasting",
        day: 1,
        timeOfDay: "Afternoon",
        durationText: "4h",
        description:
          "Meet small-batch mezcaleros roasting wild agave in earthen pit ovens across the Tlacolula valley.",
        eurPerPerson: 52,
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
      { title: "Visit Mexico — Oaxaca", url: "https://www.visitmexico.com/en/oaxaca" },
      { title: "Oaxaca — Wikivoyage", url: "https://en.wikivoyage.org/wiki/Oaxaca" },
    ],
  },
  {
    slug: "new-york",
    city: "New York",
    country: "United States",
    iata: "JFK",
    region: "north-america",
    tagline: "Brooklyn brownstone cafés, Chelsea galleries & skyline twilight walks",
    vibeTags: ["Art Galleries", "Bagels & Coffee", "Neighborhood Loops"],
    styles: ["city-culture", "art-design", "food-coffee", "nightlife"],
    climate: "cool",
    pace: "active",
    stayType: "design-hotel",
    stayNeighborhood: "Williamsburg, Brooklyn",
    honestTradeOff:
      "Midtown & Manhattan hotel rates climb steeply — basing across the river in Williamsburg or Cobble Hill gives far better neighborhood texture.",
    contrastNote:
      "Endless cultural energy, late-night jazz clubs, and world-leading contemporary museums",
    activities: [
      {
        idSuffix: "chelsea-highline",
        title: "Chelsea Contemporary Galleries & High Line Dusk Walk",
        day: 1,
        timeOfDay: "Afternoon",
        durationText: "2h 30m",
        description:
          "Explore blue-chip gallery spaces in West Chelsea before walking the elevated park above the Hudson.",
        eurPerPerson: 42,
      },
      {
        idSuffix: "les-dumplings",
        title: "Lower East Side & Chinatown Bakery & Dumpling Crawl",
        day: 2,
        timeOfDay: "Morning",
        durationText: "3h",
        description:
          "Taste hand-pulled noodles, sesame bagels, and independent delis across NYC's historic immigrant blocks.",
        eurPerPerson: 58,
      },
      {
        idSuffix: "village-jazz",
        title: "West Village Brownstones & Underground Jazz Set",
        day: 3,
        timeOfDay: "Evening",
        durationText: "2h 30m",
        description:
          "Wind through tree-lined Bleecker side streets before an intimate late set in Greenwich Village.",
        eurPerPerson: 54,
      },
    ],
    dayPlans: [
      {
        day: 1,
        title: "Williamsburg Touchdown & Hudson Sunset",
        summary:
          "Settle into Brooklyn, take the East River ferry, and stroll Chelsea galleries along the High Line.",
        neighborhoods: ["Williamsburg", "Chelsea"],
        activitySuffixes: ["chelsea-highline"],
      },
      {
        day: 2,
        title: "Lower East Side Bites & SoHo Design",
        summary:
          "Morning Chinatown tasting loop followed by cast-iron architecture and independent bookshops in Nolita.",
        neighborhoods: ["Chinatown", "SoHo", "Nolita"],
        activitySuffixes: ["les-dumplings"],
      },
      {
        day: 3,
        title: "Central Park Loop & Village Jazz",
        summary:
          "Morning espresso in the Upper West Side, Guggenheim ramp walk, and evening jazz in the Village.",
        neighborhoods: ["Upper East Side", "West Village"],
        activitySuffixes: ["village-jazz"],
      },
      {
        day: 4,
        title: "Brooklyn Bridge & Bagel Farewell",
        summary:
          "Early walk across Brooklyn Bridge into DUMBO before catching the AirTrain back to JFK.",
        neighborhoods: ["DUMBO", "Brooklyn Heights"],
        activitySuffixes: [],
      },
    ],
    sources: [
      { title: "NYC Tourism Official Guide", url: "https://www.nyctourism.com/" },
      { title: "New York City — Wikivoyage", url: "https://en.wikivoyage.org/wiki/New_York_City" },
    ],
  },
  {
    slug: "san-francisco",
    city: "San Francisco",
    country: "United States",
    iata: "SFO",
    region: "north-america",
    tagline: "Coastal fog trails, Mission tartines & Golden Gate headlands",
    vibeTags: ["Sourdough & Coffee", "Headland Hikes", "Bay Views"],
    styles: ["food-coffee", "nature-hiking", "art-design", "city-culture"],
    climate: "cool",
    pace: "balanced",
    stayType: "boutique-hotel",
    stayNeighborhood: "Nob Hill Edge / Chinatown Gate",
    honestTradeOff:
      "Microclimates swing 10°C between sunlit Mission Dolores and windy Golden Gate cliffs — always carry a light packable windbreaker.",
    contrastNote:
      "Oceanic cliffs, redwoods across the bridge, and artisan bakeries",
    activities: [
      {
        idSuffix: "lands-end-bridge",
        title: "Lands End Cliff Trail & Golden Gate Overlook Hike",
        day: 2,
        timeOfDay: "Morning",
        durationText: "3h 30m",
        description:
          "Trace cypress-lined coastal bluffs from Sutro Baths toward Crissy Field and the Golden Gate.",
        eurPerPerson: 44,
      },
      {
        idSuffix: "mission-ferry",
        title: "Mission Murals, Tartine & Ferry Building Tasting",
        day: 1,
        timeOfDay: "Afternoon",
        durationText: "3h",
        description:
          "Pair warm country loaves, Valencia Street taquerias, and Bayfront farmstead cheeses.",
        eurPerPerson: 56,
      },
      {
        idSuffix: "sausalito-ferry",
        title: "Marin Headlands & Sausalito Bay Ferry Crossing",
        day: 3,
        timeOfDay: "Afternoon",
        durationText: "3h",
        description:
          "Ride past Alcatraz across the bay to Sausalito houseboats and waterfront seafood counters.",
        eurPerPerson: 42,
      },
    ],
    dayPlans: [
      {
        day: 1,
        title: "Ferry Building & Mission Sun",
        summary:
          "BART from SFO into town, graze the Ferry Plaza market, and spend late afternoon in sunny Mission Dolores.",
        neighborhoods: ["Embarcadero", "Mission District"],
        activitySuffixes: ["mission-ferry"],
      },
      {
        day: 2,
        title: "Lands End Cliffs & Presidio",
        summary:
          "Morning coastal trail hike from Ocean Beach to Crissy Field followed by wood-fired pizza in North Beach.",
        neighborhoods: ["Lands End", "Presidio", "North Beach"],
        activitySuffixes: ["lands-end-bridge"],
      },
      {
        day: 3,
        title: "SFMOMA & Sausalito Ferry",
        summary:
          "Explore modern photography at SFMOMA before catching the afternoon ferry across the Golden Gate bay.",
        neighborhoods: ["SoMa", "Sausalito"],
        activitySuffixes: ["sausalito-ferry"],
      },
      {
        day: 4,
        title: "Hayes Valley Coffee & Departure",
        summary:
          "Morning pour-over in Hayes Valley's pedestrian pocket park before BART back to SFO.",
        neighborhoods: ["Hayes Valley", "Alamo Square"],
        activitySuffixes: [],
      },
    ],
    sources: [
      { title: "San Francisco Travel Official Guide", url: "https://www.sftravel.com/" },
      { title: "San Francisco — Wikivoyage", url: "https://en.wikivoyage.org/wiki/San_Francisco" },
    ],
  },
  {
    slug: "sydney",
    city: "Sydney",
    country: "Australia",
    iata: "SYD",
    region: "oceania",
    tagline: "Harbour ferries, sandstone Bondi walks & Surry Hills roasters",
    vibeTags: ["Harbour Ferries", "Coastal Walks", "Flat Whites"],
    styles: ["beach-sun", "nature-hiking", "food-coffee", "relaxed-pace"],
    climate: "warm",
    pace: "balanced",
    stayType: "design-hotel",
    stayNeighborhood: "Surry Hills",
    honestTradeOff:
      "Long-haul flights into Australia require significant travel time and airfare — best matched with generous multi-day budgets.",
    contrastNote:
      "Golden Pacific beaches linked directly to cosmopolitan harbour ferries",
    activities: [
      {
        idSuffix: "bondi-coogee",
        title: "Bondi to Coogee Sandstone Cliff Walk & Ocean Pool Swim",
        day: 2,
        timeOfDay: "Morning",
        durationText: "3h 30m",
        description:
          "Follow dramatic sandstone headlands past Bronte and Tamarama ocean rock pools.",
        eurPerPerson: 38,
      },
      {
        idSuffix: "manly-ferry",
        title: "Circular Quay to Manly Harbour Ferry & Shelly Beach",
        day: 1,
        timeOfDay: "Afternoon",
        durationText: "3h 30m",
        description:
          "Cross Sydney Harbour past the Opera House and Heads to snorkel calm marine reserves at Shelly Beach.",
        eurPerPerson: 42,
      },
      {
        idSuffix: "surry-hills-food",
        title: "Surry Hills & Marrickville Roasters & Natural Wine Walk",
        day: 3,
        timeOfDay: "Evening",
        durationText: "3h",
        description:
          "Sample modern Australian plates, native bush ingredients, and Hunter Valley wines.",
        eurPerPerson: 66,
      },
    ],
    dayPlans: [
      {
        day: 1,
        title: "Circular Quay & Manly Harbour Breeze",
        summary:
          "Settle into Surry Hills, stroll the Royal Botanic Garden, and ride the iconic Manly ferry at golden hour.",
        neighborhoods: ["Circular Quay", "Manly"],
        activitySuffixes: ["manly-ferry"],
      },
      {
        day: 2,
        title: "Bondi Icebergs & Coogee Cliffs",
        summary:
          "Morning coastal cliff walk and ocean swim followed by relaxed afternoon seafood in Paddington.",
        neighborhoods: ["Bondi", "Bronte", "Paddington"],
        activitySuffixes: ["bondi-coogee"],
      },
      {
        day: 3,
        title: "Barangaroo & Surry Hills Dining",
        summary:
          "Explore harbor sandstone reserves at Barangaroo before an evening progressive dinner in Surry Hills.",
        neighborhoods: ["Barangaroo", "Surry Hills"],
        activitySuffixes: ["surry-hills-food"],
      },
      {
        day: 4,
        title: "Flat White & Airport Link",
        summary:
          "Early courtyard flat white and flaky croissant in Surry Hills before the 15-minute train to SYD.",
        neighborhoods: ["Surry Hills", "Redfern"],
        activitySuffixes: [],
      },
    ],
    sources: [
      { title: "Sydney Official Tourism", url: "https://www.sydney.com/" },
      { title: "Sydney — Wikivoyage", url: "https://en.wikivoyage.org/wiki/Sydney" },
    ],
  },
];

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

/** Beyond this distance a trip of three days or less is not worth the journey. */
const LONG_HAUL_KM = 5000;

interface TripDates {
  startDate: string;
  endDate: string;
  durationDays: number;
}

/** A template with its prices, which are the same for every budget. */
interface PricedTrip {
  template: OfflineTemplate;
  flight: FlightSummary;
  stay: StaySummary;
  stayOptions: StaySummary[];
  activities: ActivityItem[];
  cost: TripCost;
  isLongHaul: boolean;
}

interface RankedTrip extends PricedTrip {
  score: number;
}

/** What a trip depends on. The budget is left out so it cannot influence a price. */
type PricingBrief = Pick<
  TripBrief,
  "originIata" | "travelers" | "currency" | "includeActivities"
>;

function priceTemplate(
  template: OfflineTemplate,
  brief: PricingBrief,
  { startDate, endDate, durationDays }: TripDates
): PricedTrip {
  const { travelers, currency } = brief;
  const originIata = brief.originIata.toUpperCase();
  const place = { city: template.city, country: template.country };
  const route = {
    originIata,
    destinationIata: template.iata,
    destinationRegion: template.region,
  };

  const flight: FlightSummary = {
    airline: "Airline open",
    routeSummary: `${originIata} → ${template.iata}`,
    durationText: estimateFlightTimeText(route),
    originIata,
    destinationIata: template.iata,
    departureDate: startDate,
    returnDate: endDate,
    isLivePrice: false,
    price: estimateFlight({
      ...route,
      departureDate: startDate,
      travelers,
      currency,
    }),
    bookingLinks: buildFlightBookingLinks({
      originIata,
      destinationIata: template.iata,
      startDate,
      endDate,
      travelers,
      currency,
    }),
  };
  const stayOptions = buildComfortStays({
    ...place,
    neighborhood: template.stayNeighborhood,
    type: template.stayType,
    checkIn: startDate,
    checkOut: endDate,
    nights: durationDays,
    travelers,
    currency,
  });
  const stay = defaultStay(stayOptions);
  const activities: ActivityItem[] = brief.includeActivities
    ? template.activities.map((activity) => ({
        id: activity.idSuffix,
        title: activity.title,
        day: Math.min(activity.day, durationDays),
        timeOfDay: activity.timeOfDay,
        durationText: activity.durationText,
        description: activity.description,
        price: estimateActivity({
          ...place,
          travelers,
          currency,
          typicalEur: activity.eurPerPerson,
        }),
        bookingLinks: buildActivityBookingLinks({
          city: template.city,
          activityTitle: activity.title,
        }),
      }))
    : [];

  return {
    template,
    flight,
    stay,
    stayOptions,
    activities,
    cost: getTripCost({ flight, stay, stayOptions, activities }),
    isLongHaul: routeDistanceKm(route) > LONG_HAUL_KM,
  };
}

/** How well a priced trip suits the brief and the learned taste. */
function scoreTrip(
  { template, cost, isLongHaul }: PricedTrip,
  brief: TripBrief,
  durationDays: number,
  tasteProfile?: LearnedTasteProfile
): number {
  const budget = brief.totalBudget;
  const originRegion = regionOfAirport(brief.originIata) ?? "europe";
  let score = 0;

  // S1: Explicit region preference
  if (brief.preferredRegion !== "anywhere") {
    score += template.region === brief.preferredRegion ? 40 : -20;
  } else if (originRegion === template.region) {
    // Gentle preference for natural regional proximity on tight budgets
    score += budget / CURRENCY_RATES_FROM_EUR[brief.currency] < 1400 ? 6 : 2;
  }

  // S1: Explicit travel styles
  for (const style of brief.travelStyles) {
    if (template.styles.includes(style)) {
      score += 9;
    }
  }

  // S1: Fits as shown, or only with the simplest stay
  if (cost.total <= budget) {
    score += 8;
  } else if (fitsBudget(cost, budget)) {
    score += 4;
  }

  // S1/S2: Distance & price sensitivity from dislike counts
  const tooFarCount = tasteProfile?.dislikeReasonCounts["too-far"] ?? 0;
  if (tooFarCount > 0 && originRegion !== template.region) {
    score -= 6 * Math.min(3, tooFarCount);
  }
  const tooPriceyCount = tasteProfile?.dislikeReasonCounts["too-pricey"] ?? 0;
  if (tooPriceyCount > 0 && cost.total > budget * 0.88) {
    score -= 3 * Math.min(3, tooPriceyCount);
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

  // Short-trip feasibility bonus/nudge
  if (durationDays <= 4 && !isLongHaul) {
    score += 4;
  } else if (durationDays <= 3 && isLongHaul) {
    score -= 10;
  }

  return score;
}

function lowercaseFirst(text: string): string {
  if (!text) return text;
  return text.charAt(0).toLowerCase() + text.slice(1);
}

function selectWildcardCandidate(
  remaining: PricedTrip[],
  primary: PricedTrip[],
  brief: TripBrief,
  tasteProfile?: LearnedTasteProfile
): { candidate: PricedTrip; wildcardReason: string } | null {
  if (remaining.length === 0) return null;

  // Respect explicit region choice if viable alternatives exist in that region
  const regionFiltered =
    brief.preferredRegion !== "anywhere"
      ? remaining.filter((item) => item.template.region === brief.preferredRegion)
      : remaining;
  const candidatePool = regionFiltered.length > 0 ? regionFiltered : remaining;

  const primaryClimates = new Set(primary.map((p) => p.template.climate));
  const primaryPaces = new Set(primary.map((p) => p.template.pace));
  const primaryRegions = new Set(primary.map((p) => p.template.region));
  const primaryStyles = new Set(primary.flatMap((p) => p.template.styles));

  let dominantLearnedStyle: TravelStyle | null = null;
  if (tasteProfile) {
    const sorted = (
      Object.entries(tasteProfile.styleScores) as Array<[TravelStyle, number]>
    )
      .filter(([, val]) => val > 0)
      .sort(([, a], [, b]) => b - a);
    if (sorted.length > 0) {
      dominantLearnedStyle = sorted[0][0];
    }
  }

  const rankedWildcards = candidatePool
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
      if (candidate.cost.total <= brief.totalBudget * 0.92) {
        contrastScore += 4;
      }
      return { candidate, contrastScore };
    })
    .sort((a, b) => b.contrastScore - a.contrastScore);

  const chosen = rankedWildcards[0].candidate;
  const referenceStyle =
    dominantLearnedStyle ??
    brief.travelStyles[0] ??
    primary[0]?.template.styles[0];
  const referenceLabel = referenceStyle
    ? TRAVEL_STYLE_LABELS[referenceStyle].toLowerCase()
    : "urban";

  const wildcardReason = `Fresh contrast to your ${referenceLabel} picks — ${lowercaseFirst(chosen.template.contrastNote)}.`;

  return { candidate: chosen, wildcardReason };
}

function describeBudgetFit(cost: TripCost, brief: TripBrief): string {
  const budget = formatMoney(brief.totalBudget, brief.currency);
  const gapTo = (total: number) =>
    formatMoney(Math.abs(brief.totalBudget - total), brief.currency);
  if (cost.total <= brief.totalBudget) {
    return `about ${gapTo(cost.total)} under your ${budget} budget by our estimate`;
  }
  if (fitsBudget(cost, brief.totalBudget)) {
    return `within your ${budget} budget with a simple stay, about ${gapTo(cost.total)} over with a comfortable one`;
  }
  return `about ${gapTo(cost.cheapestTotal)} over your ${budget} budget even with a simple stay`;
}

function buildWhyThisFits(
  trip: PricedTrip,
  brief: TripBrief,
  durationDays: number,
  isWildcard: boolean,
  tasteProfile?: LearnedTasteProfile
): string {
  const { template, cost } = trip;
  const matchedBriefStyles = brief.travelStyles
    .filter((s) => template.styles.includes(s))
    .map((s) => TRAVEL_STYLE_LABELS[s]);

  let topLearnedPhrase = "";
  if (tasteProfile && tasteProfile.totalSwipes >= 2) {
    const learnedClimate = tasteProfile.climateScores[template.climate] ?? 0;
    const learnedPace = tasteProfile.paceScores[template.pace] ?? 0;

    if (learnedClimate > 0) {
      topLearnedPhrase = `Matches your affinity for ${CLIMATE_LABELS[template.climate].toLowerCase()} weather`;
    } else if (learnedPace > 0) {
      topLearnedPhrase = `Fits your ${PACE_LABELS[template.pace].toLowerCase()} travel rhythm`;
    }
  }

  const budgetSummary = describeBudgetFit(cost, brief);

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

interface BuildOfflineCardParams {
  trip: PricedTrip;
  brief: TripBrief;
  tasteProfile?: LearnedTasteProfile;
  dates: TripDates;
  batchIndex: number;
  isWildcard: boolean;
  wildcardReason?: string;
  idPrefix: "offline" | "discover";
}

function addDaysToIso(isoDate: string, daysToAdd: number): string {
  const base = new Date(`${isoDate}T12:00:00Z`);
  if (Number.isNaN(base.getTime())) return isoDate;
  base.setUTCDate(base.getUTCDate() + Math.max(1, daysToAdd));
  return base.toISOString().slice(0, 10);
}

function buildOfflineCard({
  trip,
  brief,
  tasteProfile,
  dates,
  batchIndex,
  isWildcard,
  wildcardReason,
  idPrefix,
}: BuildOfflineCardParams): ItineraryCard {
  const { template, flight, stay, stayOptions, cost } = trip;
  const { startDate, endDate, durationDays } = dates;
  const cardId = `${idPrefix}-${template.slug}-${flight.originIata.toLowerCase()}-${startDate}-b${batchIndex}`;
  const heroVisual = resolveDestinationHeroImage(
    template.city,
    template.country,
    template.iata,
    template.region
  );
  const activities = trip.activities.map((activity) => ({
    ...activity,
    id: `${cardId}-${activity.id}`,
  }));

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
    estimatedTotal: cost.total,
    budgetDelta: Math.round(brief.totalBudget - cost.total),
    vibeTags: template.vibeTags,
    styles: template.styles,
    climate: template.climate,
    pace: template.pace,
    honestTradeOff: template.honestTradeOff,
    whyThisFits: buildWhyThisFits(
      trip,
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
    flight,
    stay,
    stayOptions,
    activities,
    dayByDay: buildDayByDay(
      template,
      durationDays,
      new Set(activities.map((activity) => activity.id)),
      cardId
    ),
    sources: template.sources,
    providerUsed: "demo",
    groundingMode: "offline-demo",
  };

  return attachVerifiedBookingLinks(baseCard, brief);
}

function findTemplates(
  originIata: string,
  excludeDestinations: string[]
): OfflineTemplate[] {
  return OFFLINE_TEMPLATES.filter(
    (template) =>
      template.iata !== originIata.toUpperCase() &&
      !isDestinationExcluded(template, excludeDestinations)
  );
}

/** Says what the nearest miss is when nothing in the wished-for region fits. */
function describeRegionGap(
  trips: PricedTrip[],
  brief: TripBrief
): string | undefined {
  if (brief.preferredRegion === "anywhere") return undefined;
  const [cheapest] = trips
    .filter((trip) => trip.template.region === brief.preferredRegion)
    .sort((a, b) => a.cost.cheapestTotal - b.cost.cheapestTotal);
  if (!cheapest || fitsBudget(cheapest.cost, brief.totalBudget)) {
    return undefined;
  }
  const gap = cheapest.cost.cheapestTotal - brief.totalBudget;
  return `Nothing in ${REGION_LABELS[brief.preferredRegion]} fits ${formatMoney(brief.totalBudget, brief.currency)}: the cheapest there is ${cheapest.template.city}, about ${formatMoney(gap, brief.currency)} over budget.`;
}

/**
 * Curated trips with estimated prices, without network, key or AI. The budget
 * only decides which trips come first: those that fit, then the cheapest others.
 */
export function generateOfflineBatch(
  req: GenerateItinerariesRequest,
  customNotice?: string
): GenerateItinerariesResponse {
  const {
    brief,
    tasteProfile,
    excludeDestinations = [],
    count = 4,
    batchIndex = 0,
  } = req;
  const resolved = resolveTripDates(brief);
  const dates: TripDates = {
    ...resolved,
    durationDays: Math.min(30, resolved.durationDays),
  };

  const respond = (
    itineraries: ItineraryCard[],
    notice: string
  ): GenerateItinerariesResponse => ({
    itineraries,
    providerUsed: "demo",
    groundingMode: "offline-demo",
    generatedAt: new Date().toISOString(),
    notice,
    diagnostics: {
      aiProvider: "Offline Curated",
      travelDataEngine: "Offline Demo",
      livePriceCount: 0,
      directListingCount: 0,
    },
  });

  const ranked: RankedTrip[] = findTemplates(
    brief.originIata,
    excludeDestinations
  )
    .map((template) => {
      const trip = priceTemplate(template, brief, dates);
      return {
        ...trip,
        score: scoreTrip(trip, brief, dates.durationDays, tasteProfile),
      };
    })
    .sort((a, b) => {
      if (Math.abs(b.score - a.score) > 0.01) {
        return b.score - a.score;
      }
      const aHash = (a.template.slug.charCodeAt(0) + batchIndex) % 13;
      const bHash = (b.template.slug.charCodeAt(0) + batchIndex) % 13;
      return bHash - aHash;
    });

  if (ranked.length === 0) {
    return respond(
      [],
      customNotice ??
        `You've explored all ${OFFLINE_TEMPLATES.length} curated offline itineraries. Reset your taste profile or adjust filters to revisit destinations.`
    );
  }

  const isWishedRegion = (trip: PricedTrip) =>
    Number(trip.template.region === brief.preferredRegion);
  const fitting = ranked.filter((t) => fitsBudget(t.cost, brief.totalBudget));
  const cheapestOver = ranked
    .filter((trip) => !fitsBudget(trip.cost, brief.totalBudget))
    .sort(
      (a, b) =>
        isWishedRegion(b) - isWishedRegion(a) ||
        a.cost.cheapestTotal - b.cost.cheapestTotal
    );

  const targetCount = Math.max(1, count);
  const hasRoomForWildcard = targetCount >= 2 && fitting.length >= targetCount;
  const primary = fitting.slice(0, targetCount - (hasRoomForWildcard ? 1 : 0));
  const wildcard = hasRoomForWildcard
    ? selectWildcardCandidate(
        fitting.slice(primary.length),
        primary,
        brief,
        tasteProfile
      )
    : null;

  const selected: Array<{ trip: PricedTrip; wildcardReason?: string }> =
    primary.map((trip) => ({ trip }));
  if (wildcard) {
    selected.splice(Math.min(2, selected.length), 0, {
      trip: wildcard.candidate,
      wildcardReason: wildcard.wildcardReason,
    });
  }
  for (const trip of cheapestOver.slice(0, targetCount - selected.length)) {
    selected.push({ trip });
  }

  const notice = [
    describeBudgetGap(
      selected.map(({ trip }) => trip.cost),
      brief.totalBudget,
      brief.currency
    ),
    describeRegionGap(ranked, brief),
    customNotice ??
      "Curated offline trips. Prices are rough estimates, not checked fares.",
  ]
    .filter(Boolean)
    .join(" ");

  return respond(
    selected.map(({ trip, wildcardReason }) =>
      buildOfflineCard({
        trip,
        brief,
        tasteProfile,
        dates,
        batchIndex,
        isWildcard: wildcardReason !== undefined,
        wildcardReason,
        idPrefix: "offline",
      })
    ),
    notice
  );
}

export type DiscoverFilter =
  | "for-you"
  | "weekend"
  | "under-budget"
  | "city-culture"
  | "food-coffee"
  | "beach-sun"
  | "nature-hiking"
  | "hidden-gems";

export interface GenerateDiscoverFeedParams {
  brief: TripBrief;
  tasteProfile?: LearnedTasteProfile;
  excludeDestinations?: string[];
  filter?: DiscoverFilter;
  seed?: number;
  count?: number;
}

function seededSlugJitter(slug: string, seed: number): number {
  let hash = 2166136261 ^ (seed * 16777619);
  for (let i = 0; i < slug.length; i++) {
    hash ^= slug.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const normalized = (hash >>> 0) / 0xffffffff;
  return (normalized - 0.5) * 14;
}

/**
 * Generates an instant, scrollable Discover feed tailored to the user's LearnedTasteProfile
 * and quick feed filter without blocking on LLM calls.
 */
export function generateDiscoverFeed({
  brief,
  tasteProfile,
  excludeDestinations = [],
  filter = "for-you",
  seed = 0,
  count = 8,
}: GenerateDiscoverFeedParams): ItineraryCard[] {
  const baseDates = resolveTripDates(brief);
  const startDate = baseDates.startDate;
  const endDate =
    filter === "weekend"
      ? addDaysToIso(startDate, 3)
      : baseDates.endDate;
  const durationDays =
    filter === "weekend" ? 3 : Math.min(30, baseDates.durationDays);
  const dates: TripDates = { startDate, endDate, durationDays };
  const feedBrief: TripBrief =
    filter === "weekend"
      ? {
          ...brief,
          timeframeMode: "exact",
          startDate,
          endDate,
          flexibleDays: 3,
        }
      : brief;

  const styleFilters = new Set<TravelStyle>([
    "city-culture",
    "food-coffee",
    "beach-sun",
    "nature-hiking",
    "hidden-gems",
  ]);

  let pool = findTemplates(feedBrief.originIata, excludeDestinations);

  if (styleFilters.has(filter as TravelStyle)) {
    const matched = pool.filter((template) =>
      template.styles.includes(filter as TravelStyle)
    );
    if (matched.length > 0) {
      pool = matched;
    }
  }

  const ranked: RankedTrip[] = pool
    .map((template) => {
      const trip = priceTemplate(template, feedBrief, dates);
      const score =
        scoreTrip(trip, feedBrief, durationDays, tasteProfile) +
        (fitsBudget(trip.cost, feedBrief.totalBudget) ? 6 : 0) +
        seededSlugJitter(template.slug, seed);
      return { ...trip, score };
    })
    .filter(
      (trip) =>
        filter !== "under-budget" || trip.cost.total <= feedBrief.totalBudget
    )
    .sort((a, b) => b.score - a.score);

  return ranked.slice(0, count).map((trip, idx) => {
    const isWildcard = filter === "for-you" && idx % 5 === 4;
    return buildOfflineCard({
      trip,
      brief: feedBrief,
      tasteProfile,
      dates,
      batchIndex: seed,
      isWildcard,
      ...(isWildcard
        ? {
            wildcardReason:
              "Fresh exploration pick tailored to broaden your Discover feed.",
          }
        : {}),
      idPrefix: "discover",
    });
  });
}
