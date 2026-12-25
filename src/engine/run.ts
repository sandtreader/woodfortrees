import type {
  Dataset, Issue, ModuleDefinition, ModuleOutput, NodeResult, ParamDefinition, Params, ParamValue, RunContext,
} from "./types";

/** Runs one module, and never throws. Fills in missing params from their defaults and checks them; keeps out datasets
 *  of the wrong domain; gives modules that aren't `complex` only the real part; adds to each output's history. */
export function runModule(
  definition: ModuleDefinition,
  inputs: Dataset[],
  params: Params,
  context: RunContext,
): NodeResult {
  const { params: checked, issues: badParams } = checkParams(definition, params);
  if (badParams.length) return { outputs: [], issues: badParams };

  const { usable, issues } = checkInputs(definition, inputs);
  try {
    const result = definition.run(usable, checked, context);
    const finished = finish(definition, checked, result);
    return { outputs: finished.outputs, issues: [...issues, ...result.issues, ...finished.issues] };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { outputs: [], issues: [...issues, { severity: "error", message: `Internal error: ${reason}` }] };
  }
}

function checkParams(definition: ModuleDefinition, given: Params): { params: Params; issues: Issue[] } {
  const params: Params = {};
  const issues: Issue[] = [];
  for (const param of definition.params) {
    const value = given[param.name] ?? param.default;
    const wanted = whatIsWanted(param, value);
    if (wanted) issues.push({ severity: "error", message: `${param.label} must be ${wanted}.` });
    params[param.name] = value;
  }
  return { params, issues };
}

/** What the value should have been, or undefined if it is fine. */
function whatIsWanted(param: ParamDefinition, value: ParamValue): string | undefined {
  switch (param.type) {
    case "number":
    case "integer": {
      const whole = param.type === "integer";
      const min = param.min ?? -Infinity;
      if (typeof value === "number" && Number.isFinite(value) && value >= min && (!whole || Number.isInteger(value))) return undefined;
      const kind = whole ? "a whole number" : "a number";
      return param.min === undefined ? kind : `${kind}, ${param.min} or more`;
    }
    case "enum": {
      const options = param.options ?? [];
      return options.includes(String(value)) ? undefined : `one of: ${options.join(", ")}`;
    }
    case "time":
    case "dataset":
      return typeof value === "string" ? undefined : "text";
  }
}

function checkInputs(definition: ModuleDefinition, inputs: Dataset[]): { usable: Dataset[]; issues: Issue[] } {
  const usable: Dataset[] = [];
  const issues: Issue[] = [];
  for (const input of inputs) {
    const domain = input.axis.kind === "frequency" ? "frequency" : "time";
    if (definition.domain && definition.domain !== domain) {
      const message = domain === "frequency"
        ? `${definition.name} needs data over time, not harmonics, so put an Inverse Fourier before it.`
        : `${definition.name} needs harmonics, so put a Fourier before it.`;
      issues.push({ severity: "error", message, dataset: input.name });
    } else if (input.imag && !definition.complex) {
      const { imag, ...real } = input;
      usable.push(real);
      const message = `${definition.name} uses only the real part of each harmonic, so put a Magnitude before it to use their full size.`;
      issues.push({ severity: "warning", message, dataset: input.name });
    } else {
      usable.push(input);
    }
  }
  return { usable, issues };
}

/** Drops empty outputs and adds this step to the history of the rest. */
function finish(definition: ModuleDefinition, params: Params, { outputs, info }: ModuleOutput): NodeResult {
  const has = (direction: "input" | "output") => definition.ports.some((port) => port.direction === direction);
  const isStep = has("input") && has("output");
  const kept: Dataset[] = [];
  const issues: Issue[] = [];
  outputs.forEach((output, i) => {
    if (!output.values.length) {
      const message = "No samples are left here, so check that the data is long enough and covers the period asked for.";
      issues.push({ severity: "warning", message, dataset: output.name });
    } else if (isStep) {
      const found = info?.[i];
      const step = { module: definition.type, params, ...(found && { info: found }) };
      kept.push({ ...output, history: [...output.history, step] });
    } else {
      kept.push(output);
    }
  });
  return { outputs: kept, issues };
}
