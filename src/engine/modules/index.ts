import type { ModuleDefinition } from "../types";
import { datasetModule } from "./dataset";
import { testSignalModule } from "./test-signal";
import { fromModule } from "./from";
import { toModule } from "./to";
import { lastModule } from "./last";
import { everyModule } from "./every";
import { scaleModule } from "./scale";
import { offsetModule } from "./offset";
import { baselineModule } from "./baseline";
import { normaliseModule } from "./normalise";
import { detrendModule } from "./detrend";
import { derivativeModule } from "./derivative";
import { integralModule } from "./integral";
import { logModule } from "./log";
import { meanModule } from "./mean";
import { isolateModule } from "./isolate";
import { compressModule } from "./compress";
import { averageModule } from "./average";
import { trendModule } from "./trend";
import { fourierModule } from "./fourier";
import { inverseFourierModule } from "./inverse-fourier";
import { lowPassModule } from "./low-pass";
import { highPassModule } from "./high-pass";
import { magnitudeModule } from "./magnitude";
import { windowModule } from "./window";
import { graphModule } from "./graph";

/** Every module, in the order the palette shows them. */
export const modules: ModuleDefinition[] = [
  datasetModule,
  testSignalModule,
  fromModule,
  toModule,
  lastModule,
  everyModule,
  scaleModule,
  offsetModule,
  baselineModule,
  normaliseModule,
  detrendModule,
  derivativeModule,
  integralModule,
  logModule,
  meanModule,
  isolateModule,
  compressModule,
  averageModule,
  trendModule,
  fourierModule,
  inverseFourierModule,
  lowPassModule,
  highPassModule,
  magnitudeModule,
  windowModule,
  graphModule,
];
