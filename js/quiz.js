/**
 * quiz.js - Pure quiz logic module for State Capitals Quest v2.
 * No DOM access. Exports functions consumed by UI layer.
 */

/**
 * Normalize an answer string: lowercase, trim, strip punctuation,
 * collapse whitespace. Preserves Unicode letters and numbers.
 * @param {string} s
 * @returns {string}
 */
export function normalizeAnswer(s) {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Compute Levenshtein distance between two strings.
 * Normalizes both inputs first.
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
export function levenshtein(a, b) {
  const s = normalizeAnswer(a);
  const t = normalizeAnswer(b);
  const m = s.length;
  const n = t.length;

  // Use two-row DP
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  let curr = new Array(n + 1);

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,       // deletion
        curr[j - 1] + 1,   // insertion
        prev[j - 1] + cost // substitution
      );
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

/**
 * Check whether a user's answer is correct for a given difficulty.
 * Easy/medium: exact match after normalization.
 * Hard: exact match OR Levenshtein distance <= 1.
 * @param {string} userAnswer
 * @param {string} correctAnswer
 * @param {'easy'|'medium'|'hard'} difficulty
 * @returns {boolean}
 */
export function checkAnswer(userAnswer, correctAnswer, difficulty) {
  const normUser = normalizeAnswer(userAnswer);
  const normCorrect = normalizeAnswer(correctAnswer);
  if (difficulty === 'hard') {
    return normUser === normCorrect || levenshtein(normUser, normCorrect) <= 1;
  }
  return normUser === normCorrect;
}

/**
 * Pick distractor capitals for a given node.
 * Prefers same-region (US) or same-continent (world) nodes.
 * Falls back to random nodes from the global pool if needed.
 * Never repeats the correct capital.
 * @param {object} node - the current node
 * @param {object} dataset - the full parsed JSON (has .nodes)
 * @param {number} count - number of distractors to return
 * @returns {string[]}
 */
function pickDistractors(node, dataset, count = 3) {
  const correct = node.capital;
  const groupKey = node.region !== undefined ? 'region' : 'continent';
  const groupValue = node[groupKey];

  const allNodes = Object.values(dataset.nodes);

  // Filter to valid distractor nodes (not the current node's capital)
  const isValidDistractor = (n) => n.capital !== correct && n.capital;

  let sameGroup = [];
  if (groupValue) {
    sameGroup = allNodes
      .filter(n => n[groupKey] === groupValue && isValidDistractor(n))
      .map(n => n.capital);
  }

  const otherGroup = allNodes
    .filter(n => (groupValue ? n[groupKey] !== groupValue : true) && isValidDistractor(n))
    .map(n => n.capital);

  // Shuffle helper
  const shuffle = (arr) =>
    arr.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(x => x[1]);

  const shuffledSame = shuffle(sameGroup);
  const shuffledOther = shuffle(otherGroup);

  const result = [];
  const seen = new Set();

  const addDistractor = (capital) => {
    if (result.length < count && !seen.has(capital)) {
      seen.add(capital);
      result.push(capital);
    }
  };

  // Fill from same-group first, then fall back to other
  for (const cap of shuffledSame) addDistractor(cap);
  for (const cap of shuffledOther) addDistractor(cap);

  return result;
}

/**
 * Generate a quiz question for a given node and difficulty.
 * @param {object} nodeData - a node from us.json or world.json (.name, .capital, optional .region/.continent)
 * @param {'easy'|'medium'|'hard'} difficulty
 * @param {object} dataset - full parsed JSON with .nodes object
 * @returns {{ type: string, prompt: string, correctAnswer: string, choices?: string[], shapeNodeId?: string }}
 */
export function generateQuestion(nodeData, difficulty, dataset) {
  const correctAnswer = nodeData.capital;

  if (difficulty === 'hard') {
    return {
      type: 'type',
      prompt: `Type the capital of ${nodeData.name}:`,
      correctAnswer,
    };
  }

  // Build 4 choices: correct + 3 distractors, shuffled
  const distractors = pickDistractors(nodeData, dataset, 3);
  const allChoices = [correctAnswer, ...distractors];
  const choices = allChoices
    .map(v => [Math.random(), v])
    .sort((a, b) => a[0] - b[0])
    .map(x => x[1]);

  if (difficulty === 'medium') {
    // Determine shapeNodeId: world nodes have iso3, US nodes use postal code key
    const shapeNodeId = nodeData.iso3 !== undefined
      ? nodeData.iso3
      : Object.keys(dataset.nodes).find(k => dataset.nodes[k] === nodeData);

    return {
      type: 'shape-mc',
      prompt: "What's the capital of the highlighted location?",
      correctAnswer,
      choices,
      shapeNodeId,
    };
  }

  // Easy
  return {
    type: 'mc',
    prompt: `What's the capital of ${nodeData.name}?`,
    correctAnswer,
    choices,
  };
}
