/** Graphs to start from, for the home page. */
export const samples: { name: string; path: string }[] = [
  { name: "Four global temperature series, compared fairly", path: "gistemp,hadcrut5gl,rss,uah/from:1979/baseline:1981:2011/mean:12" },
  { name: "Temperature since 1850, with long and short trends", path: "hadcrut5gl/mean:12/plot/hadcrut5gl/trend/plot/hadcrut5gl/last:360/trend" },
  { name: "Land and sea", path: "crutem5gl,hadsst4gl/from:1950/mean:12" },
  { name: "CO₂ at Mauna Loa, with and without the seasons", path: "esrl-co2/plot/esrl-co2/mean:12" },
  { name: "How fast CO₂ is rising, year by year", path: "esrl-co2/compress:12/derivative" },
  { name: "Sunspots since 1749", path: "sidc-ssn/plot/sidc-ssn/mean:132" },
  { name: "Arctic sea ice", path: "nsidc-seaice-n/plot/nsidc-seaice-n/mean:12" },
];
