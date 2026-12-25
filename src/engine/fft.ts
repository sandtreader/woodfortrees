export interface Complex {
  re: Float64Array;
  im: Float64Array;
}

/** Discrete Fourier transform of any length, in O(N log N). Forward divides by N, so harmonic 0 is the mean. */
export function fourier(input: Complex, direction: "forward" | "inverse"): Complex {
  if (direction === "inverse") {
    // Swapping real and imaginary parts, before and after, reverses the direction.
    const swapped = transform({ re: input.im, im: input.re });
    return { re: swapped.im, im: swapped.re };
  }
  const { re, im } = transform(input);
  const n = re.length;
  return { re: re.map((v) => v / n), im: im.map((v) => v / n) };
}

/** Forward transform, without dividing by N. */
function transform(input: Complex): Complex {
  const n = input.re.length;
  if ((n & (n - 1)) !== 0) return bluestein(input);
  const out = { re: input.re.slice(), im: input.im.slice() };
  radix2(out);
  return out;
}

/** Forward transform in place, for a power of two. */
function radix2({ re, im }: Complex): void {
  const n = re.length;
  reverseBits(re);
  reverseBits(im);

  const cos = new Float64Array(n >> 1);
  const sin = new Float64Array(n >> 1);
  for (let i = 0; i < cos.length; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / n);
    sin[i] = -Math.sin((2 * Math.PI * i) / n);
  }

  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2;
    const stride = n / size;
    for (let start = 0; start < n; start += size) {
      for (let i = 0; i < half; i++) {
        const a = start + i;
        const b = a + half;
        const c = cos[i * stride]!;
        const s = sin[i * stride]!;
        const bRe = re[b]! * c - im[b]! * s;
        const bIm = re[b]! * s + im[b]! * c;
        re[b] = re[a]! - bRe;
        im[b] = im[a]! - bIm;
        re[a]! += bRe;
        im[a]! += bIm;
      }
    }
  }
}

/** Moves each value to the index with its bits in reverse, for a power of two. */
function reverseBits(values: Float64Array): void {
  const n = values.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [values[i], values[j]] = [values[j]!, values[i]!];
  }
}

/** Forward transform of any length, turned into a convolution (Bluestein's algorithm) so that radix2 can do it. */
function bluestein({ re, im }: Complex): Complex {
  const n = re.length;
  let size = 1;
  while (size < 2 * n - 1) size *= 2;

  const cos = new Float64Array(n);
  const sin = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    // The angle is pi i^2 / n. Taking whole turns off i^2 first keeps it accurate when i is large.
    const angle = (Math.PI * ((i * i) % (2 * n))) / n;
    cos[i] = Math.cos(angle);
    sin[i] = Math.sin(angle);
  }

  const a = { re: new Float64Array(size), im: new Float64Array(size) };
  const b = { re: new Float64Array(size), im: new Float64Array(size) };
  for (let i = 0; i < n; i++) {
    a.re[i] = re[i]! * cos[i]! + im[i]! * sin[i]!;
    a.im[i] = im[i]! * cos[i]! - re[i]! * sin[i]!;
    b.re[i] = b.re[(size - i) % size] = cos[i]!;
    b.im[i] = b.im[(size - i) % size] = sin[i]!;
  }

  const product = convolve(a, b);
  const out = { re: new Float64Array(n), im: new Float64Array(n) };
  for (let i = 0; i < n; i++) {
    out.re[i] = product.re[i]! * cos[i]! + product.im[i]! * sin[i]!;
    out.im[i] = product.im[i]! * cos[i]! - product.re[i]! * sin[i]!;
  }
  return out;
}

/** Circular convolution, for a power of two. Overwrites both. */
function convolve(a: Complex, b: Complex): Complex {
  radix2(a);
  radix2(b);
  const n = a.re.length;
  return fourier(
    {
      re: a.re.map((v, i) => (v * b.re[i]! - a.im[i]! * b.im[i]!) / n),
      im: a.re.map((v, i) => (v * b.im[i]! + a.im[i]! * b.re[i]!) / n),
    },
    "inverse",
  );
}
