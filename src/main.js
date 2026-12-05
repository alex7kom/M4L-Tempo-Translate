// const console = require("console");

outlets = 4;

const divisionValuesEntries = [
  ["1/512", (x) => x / 512],
  ["1/256", (x) => x / 256],
  ["1/128", (x) => x / 128],
  ["1/64", (x) => x / 64],
  ["1/32", (x) => x / 32],
  ["1/16", (x) => x / 16],
  ["1/8", (x) => x / 8],
  ["1/4", (x) => x / 4],
  ["1/2", (x) => x / 2],
  ["1", (x) => x],
  ["2", (x) => x * 2],
  ["4", (x) => x * 4],
  ["8", (x) => x * 8],
  ["16", (x) => x * 16],
];

const divisionValues = new Map(divisionValuesEntries);
const divisionValuesList = divisionValuesEntries.map((x) => x[0]);

const TEMPO_MODES = {
  Sync: 0,
  Manual: 1,
};

const UNITS = {
  ms: 0,
  Hz: 1,
};

const NOTE_MODS = {
  Normal: 0,
  Dotted: 1,
};

const GENERAL_STATES = {
  On: 1,
  Off: 0,
};

let currentProjectTempo; // 120;
let currentDivisionFunction; // divisionValues.get("1/4");
let selectedManualTempo; // 120;
let selectedTempoMode; // TEMPO_MODES.Sync;
let selectedUnit; // UNITS.ms;
let selectedNoteMod; // NOTE_MODS.Normal;
let isTriplet; // GENERAL_STATES.Off;
let normalizeFunction;

function setParamPath(...params) {
  const paramPath = params.join(" ");

  outlet(1, 0);
  outlet(2, "Map");
  normalizeFunction = null;

  try {
    const param = new LiveAPI(paramPath);

    const name = param.get("name");
    const min = param.get("min")[0];
    const max = param.get("max")[0];

    const testValue = (max - min) / 2;
    param.set("value", testValue);

    if (param.get("value")[0] == param.get("display_value")[0]) {
      normalizeFunction = (x) => x;
    } else {
      const table = createValueTable(param, min, max);
      normalizeFunction = fitCurveAndInverse(table).inverse;
    }

    outlet(1, param.id);
    outlet(2, name);
    outlet(3, 1);

    calculate();
  } catch (e) {
    // console.log(e);
    outlet(3, 0);
  }
}

function setTempo(tempo) {
  currentProjectTempo = tempo;

  calculate();
}

function setManualTempo(tempo) {
  selectedManualTempo = tempo;

  calculate();
}

function setTempoMode(tempoMode) {
  selectedTempoMode = tempoMode;

  calculate();
}

function setNoteMod(noteMod) {
  selectedNoteMod = noteMod;

  calculate();
}

function setTriplet(state) {
  isTriplet = state;

  calculate();
}

function setUnit(unit) {
  selectedUnit = unit;

  calculate();
}

function setDivision(division) {
  const divisionName = divisionValuesList[division];
  currentDivisionFunction = divisionValues.get(divisionName);

  calculate();
}

function calculate() {
  // console.log("config:", {
  //   currentProjectTempo,
  //   currentDivisionFunction,
  //   selectedManualTempo,
  //   selectedTempoMode,
  //   selectedUnit,
  //   selectedNoteMod,
  //   isTriplet,
  //   normalizeFunction,
  // });

  const tempo =
    selectedTempoMode === TEMPO_MODES.Sync
      ? currentProjectTempo
      : selectedManualTempo;

  const msPerBar = 60000 / (tempo / 4);

  if (!currentDivisionFunction) return;

  let result = currentDivisionFunction(msPerBar);

  if (isTriplet === GENERAL_STATES.On) {
    result = (result * 2) / 3;
  }

  if (selectedNoteMod === NOTE_MODS.Dotted) {
    result = result * 1.5;
  }

  if (selectedUnit === UNITS.Hz) {
    result = 1000 / result;
  }

  // console.log(`result: ${result}`);

  if (!normalizeFunction) return;

  result = normalizeFunction(result);
  // console.log(`normalized result: ${result}`);

  outlet(0, result);
}

function round(num) {
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

function createValueTable(param, min, max) {
  const table = [];
  const samples = 3;

  for (let i = 1; i <= samples; i++) {
    const x = round(i * (max / samples));

    param.set("value", x);

    const y = round(param.get("display_value")[0]);

    table.push({ x, y });
  }

  return table;
}

/**
 * Fits Exponential (y = a * b^x) and Power (y = a * x^p) curves,
 * refines them against actual y-values, picks the best fit,
 * and returns both forward(x) and inverse(y) functions.
 */
function fitCurveAndInverse(points) {
  // 1. Helper: Linear least squares for [u, v] pairs
  function linearRegression(pairs) {
    const n = pairs.length;
    if (n < 2) return null;
    let sumX = 0,
      sumY = 0,
      sumXY = 0,
      sumXX = 0;
    for (const [x, y] of pairs) {
      sumX += x;
      sumY += y;
      sumXY += x * y;
      sumXX += x * x;
    }
    const denom = n * sumXX - sumX * sumX;
    if (Math.abs(denom) < 1e-12) return null;
    const slope = (n * sumXY - sumX * sumY) / denom;
    const intercept = (sumY - slope * sumX) / n;
    return { slope, intercept };
  }

  // 2. Helper: Calculate Root Mean Square Error (RMSE)
  function calcRMSE(fn) {
    let sumSq = 0;
    for (const { x, y } of points) {
      const err = fn(x) - y;
      sumSq += err * err;
    }
    return Math.sqrt(sumSq / points.length);
  }

  // 3. Helper: Refine 2 parameters [p1, p2] via pattern search to minimize actual y error
  function refineParams(initial, evalFn, stepScales) {
    let best = [...initial];
    let bestErr = calcRMSE((x) => evalFn(x, best[0], best[1]));
    let steps = [...stepScales];

    for (let iter = 0; iter < 200; iter++) {
      let improved = false;
      for (let i = 0; i < 2; i++) {
        for (const dir of [-1, 1]) {
          const candidate = [...best];
          candidate[i] += dir * steps[i];
          const err = calcRMSE((x) => evalFn(x, candidate[0], candidate[1]));
          if (Number.isFinite(err) && err < bestErr) {
            best = candidate;
            bestErr = err;
            improved = true;
          }
        }
      }
      if (!improved) {
        steps = steps.map((s) => s * 0.5);
        if (Math.max(...steps) < 1e-12) break;
      }
    }
    return { params: best, rmse: bestErr };
  }

  const candidates = [];

  // --- MODEL A: Exponential (y = a * b^x) ---
  // Requires y > 0
  const expPairs = points
    .filter((p) => p.y > 0)
    .map((p) => [p.x, Math.log(p.y)]);

  const expLin = linearRegression(expPairs);
  if (expLin && expPairs.length >= 3) {
    const a0 = Math.exp(expLin.intercept);
    const b0 = Math.exp(expLin.slope);
    const {
      params: [a, b],
      rmse,
    } = refineParams(
      [a0, b0],
      (x, aVal, bVal) => (bVal > 0 ? aVal * Math.pow(bVal, x) : NaN),
      [Math.abs(a0) * 0.1 || 0.01, Math.abs(b0) * 0.1 || 1],
    );

    candidates.push({
      type: "exponential",
      equation: `y = ${a.toPrecision(6)} * ${b.toPrecision(6)}^x`,
      params: { a, b },
      rmse,
      forward: (x) => a * Math.pow(b, x),
      // y = a * b^x  =>  x = ln(y / a) / ln(b)
      inverse: (y) => {
        if (y <= 0 || a <= 0 || b <= 0 || b === 1) return NaN;
        return Math.log(y / a) / Math.log(b);
      },
    });
  }

  // --- MODEL B: Power (y = a * x^p) ---
  // Requires x > 0 and y > 0 for log-fit; handles (0, 0) naturally when p > 0
  const hasInvalidZero = points.some((p) => p.x === 0 && Math.abs(p.y) > 1e-6);
  const powPairs = points
    .filter((p) => p.x > 0 && p.y > 0)
    .map((p) => [Math.log(p.x), Math.log(p.y)]);

  const powLin = linearRegression(powPairs);
  if (powLin && powPairs.length >= 3 && !hasInvalidZero) {
    const a0 = Math.exp(powLin.intercept);
    const p0 = powLin.slope;
    const {
      params: [a, p],
      rmse,
    } = refineParams(
      [a0, p0],
      (x, aVal, pVal) => (x === 0 && pVal > 0 ? 0 : aVal * Math.pow(x, pVal)),
      [Math.abs(a0) * 0.1 || 0.001, Math.abs(p0) * 0.1 || 0.1],
    );

    candidates.push({
      type: "power",
      equation: `y = ${a.toPrecision(6)} * x^${p.toPrecision(6)}`,
      params: { a, p },
      rmse,
      forward: (x) => (x === 0 && p > 0 ? 0 : a * Math.pow(x, p)),
      // y = a * x^p  =>  x = (y / a)^(1 / p)
      inverse: (y) => {
        if (y === 0 && p > 0) return 0;
        if (y < 0 || a <= 0 || p === 0) return NaN;
        return Math.pow(y / a, 1 / p);
      },
    });
  }

  // Sort by lowest RMSE (best fit)
  candidates.sort((a, b) => a.rmse - b.rmse);
  return candidates[0] || null;
}
