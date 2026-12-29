/** How each module works things out, for the References page, where it follows the module's own description. The code is in
 *  src/engine/modules/, so change both. */
export const methods: Record<string, string> = {
  dataset:
    "The values as published, with nothing done to them but a change of file format. Months with no value stay as gaps.",
  "test-signal":
    "The noise is random but always the same, from Park and Miller’s “minimal standard” generator, so that a graph of it looks the same to everyone.",
  from: "Keeps a sample if its period starts at or after Time. So from 1981 begins with January 1981. After a Fourier, Time is a harmonic.",
  to: "Keeps a sample if its period starts before Time. So to 2011 ends with December 2010. After a Fourier, Time is a harmonic.",
  last: "Counts back from the last sample, even if that has no value.",
  every: "With monthly data that starts in January, 12 keeps the Januaries.",
  scale: "The result is value × factor.",
  offset: "The result is value + amount.",
  baseline:
    "Takes the average of the samples from From up to To, and subtracts it from every sample. Each dataset has an average of its own. It is one average for all months, so if the seasons differ between two datasets they still will. One with no data in that period can’t be used.",
  normalise: "The result is (value − lowest) ÷ (highest − lowest) − 0.5. Each dataset is scaled by itself, so sizes can no longer be compared.",
  detrend:
    "Subtracts a straight line that is zero at the first sample and Amount at the last. You choose the amount; it isn’t worked out from the data.",
  derivative: "Each value minus the one before, so there is one sample fewer. It is a change per sample, not per year.",
  integral: "It passes over gaps, and leaves them as gaps.",
  log: "The result has no unit.",
  mean:
    "The plain average of so many samples in a row, placed at the middle one. With an even number there are two in the middle, and it goes at the later. Half a window is lost at each end.",
  isolate: "Each value minus the running mean at the same place, as worked out by Mean. Half a window is lost at each end.",
  compress:
    "Splits the data into groups of so many samples, counting from the first, and makes each group into one sample, its average, at the time that the group starts.",
  average:
    "The plain average of all the datasets that come in, with equal weights, sample by sample. It covers only the time that they all share, and has a gap wherever any of them does. They must be sampled at the same times.",
  trend:
    "It is the line with the least total of squared differences from the data, fitted against time. The slope is in the legend. No uncertainty is given: one month’s temperature is much like the last’s, so the usual formula for the error of a slope would make it look far more certain than it is.",
  fourier:
    "A discrete Fourier transform, divided by the number of samples, so that harmonic 0 is the mean. The second half mirrors the first. The length doesn’t have to be a power of two. Gaps are filled with straight lines first, with a warning.",
  "inverse-fourier":
    "The reverse of Fourier. It needs every harmonic, so remove waves with Low-pass or High-pass, which set them to zero, and not with From or To, which cut them out.",
  "low-pass": "Sets every harmonic above the one given to zero, and their mirror images.",
  "high-pass": "Sets every harmonic below the one given to zero, and their mirror images. From 1 upwards, that takes away the mean.",
  magnitude: "It is the square root of (real part² + imaginary part²). A wave that swings by 1 either side of the mean has a magnitude of 0.5, as the other half is in its mirror image.",
  window: "Multiplies the data by a Hann window, (1 − cos(2πi ÷ (n − 1))) ÷ 2, which is 0 at both ends and 1 in the middle.",
  graph: "Draws the first, lowest, highest and last sample in each column of pixels, which looks the same as drawing them all.",
};
