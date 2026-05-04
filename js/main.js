/**
 * main.js - Game orchestrator for State Capitals Quest v2.
 *
 * Manages the full game flow:
 *   mode picker -> adventure picker -> avatar picker -> play screen -> quiz loop -> level 2 stub.
 *
 * Coordinates WalkEngine, Renderer, quiz logic, and save/restore.
 *
 * No external dependencies. ES module syntax. No em-dashes.
 */

// Global error handlers for visibility into silent failures.
window.addEventListener('error', (e) => {
  console.error('[uncaught]', e.message, e.error);
});
window.addEventListener('unhandledrejection', (e) => {
  console.error('[unhandled rejection]', e.reason);
});

import { WalkEngine }                     from './walk-engine.js';
import { generateQuestion, checkAnswer }  from './quiz.js';
import { Renderer }                       from './render.js';
import { readSave, writeSave, clearSave, readPrefs, writePrefs } from './save.js';

// ---------------------------------------------------------------------------
// Module-scope game state (single-page app)
// ---------------------------------------------------------------------------

let renderer      = null;
let engine        = null;
let dataset       = null;
let currentMode      = null;   // 'us' | 'world'
let currentAdventure = null;   // 'sequential' | 'free'
let currentCharacter = null;   // 'boy' | 'girl' | 'dog' | 'robot'
let currentDifficulty = 'easy';
let currentQuestion   = null;  // generated question for the active node

// Quiz target tracks which node the quiz is currently about.
// May differ from engine.getCurrentNode() during click-to-revisit.
let quizNodeId = null;

// ---------------------------------------------------------------------------
// Screen management
// ---------------------------------------------------------------------------

const SCREENS = ['mode-picker', 'adventure-picker', 'avatar-picker', 'play-surface', 'level2-stub'];

function showScreen(id) {
  for (const s of SCREENS) {
    const el = document.getElementById(s);
    if (el) el.classList.toggle('active', s === id);
  }
}

// ---------------------------------------------------------------------------
// Difficulty bar
// ---------------------------------------------------------------------------

function updateDifficultyButtonStates() {
  document.querySelectorAll('.difficulty-button').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.difficulty === currentDifficulty);
  });
}

function setupDifficultyBar() {
  document.querySelectorAll('.difficulty-button').forEach(btn => {
    btn.addEventListener('click', () => {
      currentDifficulty = btn.dataset.difficulty;
      updateDifficultyButtonStates();
      persistSave();
    });
  });
}

// ---------------------------------------------------------------------------
// Mode picker
// ---------------------------------------------------------------------------

function setupModePicker() {
  document.querySelectorAll('#mode-picker .mode-button').forEach(btn => {
    btn.addEventListener('click', () => {
      currentMode = btn.dataset.mode;
      writePrefs({ lastMode: currentMode });
      showScreen('adventure-picker');
    });
  });
}

// ---------------------------------------------------------------------------
// Adventure picker
// ---------------------------------------------------------------------------

function setupAdventurePicker() {
  document.querySelectorAll('#adventure-picker .adventure-button').forEach(btn => {
    btn.addEventListener('click', () => {
      currentAdventure = btn.dataset.adventure;
      writePrefs({ lastAdventure: currentAdventure });
      showScreen('avatar-picker');
    });
  });
}

// ---------------------------------------------------------------------------
// Avatar picker
// ---------------------------------------------------------------------------

function setupAvatarPicker() {
  document.querySelectorAll('#avatar-picker .avatar-card').forEach(btn => {
    btn.addEventListener('click', async () => {
      currentCharacter = btn.dataset.avatar;
      writePrefs({ lastCharacter: currentCharacter });
      // Check if there's an existing save for this mode to resume.
      const existing = readSave(currentMode);
      if (existing && existing.currentNode && (Array.isArray(existing.passedNodes) || Array.isArray(existing.completedNodes))) {
        await startGame(existing);
      } else {
        await startGame(null);
      }
    });
  });
}

// ---------------------------------------------------------------------------
// Switch Mode button on play screen
// ---------------------------------------------------------------------------

function setupSwitchModeButton() {
  const btn = document.getElementById('switch-mode-btn-play');
  if (!btn) return;
  btn.addEventListener('click', () => {
    // Save current state before leaving.
    persistSave();
    // Return to mode picker. Preserve both saves.
    renderer = null;
    engine = null;
    dataset = null;
    quizNodeId = null;
    showScreen('mode-picker');
  });
}

// ---------------------------------------------------------------------------
// Reset Progress button
// ---------------------------------------------------------------------------

function setupResetProgressButton() {
  const btn = document.getElementById('reset-progress-btn');
  if (!btn) return;
  btn.addEventListener('click', () => {
    const confirmed = window.confirm('Reset progress for this mode?');
    if (!confirmed) return;
    if (currentMode) clearSave(currentMode);
    location.reload();
  });
}

// ---------------------------------------------------------------------------
// Level 2 stub
// ---------------------------------------------------------------------------

function setupLevel2Stub() {
  document.getElementById('play-again-btn').addEventListener('click', () => {
    clearSave(currentMode);
    location.reload();
  });
  document.getElementById('switch-mode-btn').addEventListener('click', () => {
    // Don't clear saves; just reload to mode picker.
    location.reload();
  });
}

function showLevel2Stub() {
  const noun = currentMode === 'us' ? 'state capital' : 'country';
  document.getElementById('level2-mode-noun').textContent = noun;
  showScreen('level2-stub');
}

// ---------------------------------------------------------------------------
// Game startup: fetch data, mount SVG, create engine + renderer
// ---------------------------------------------------------------------------

async function startGame(restoreSave) {
  showScreen('play-surface');

  // Fetch dataset JSON.
  const dataResp = await fetch(`data/${currentMode}.json`);
  dataset = await dataResp.json();

  // Fetch and inline the SVG map.
  const svgResp = await fetch(`assets/maps/${currentMode}.svg`);
  const svgText = await svgResp.text();
  const mapContainer = document.getElementById('map-container');
  mapContainer.innerHTML = svgText;
  const svgEl = mapContainer.querySelector('svg');

  // Add a character <image> element directly inside the SVG.
  const characterImg = document.createElementNS('http://www.w3.org/2000/svg', 'image');
  characterImg.setAttribute('class', 'character');
  characterImg.setAttribute('width', '32');
  characterImg.setAttribute('height', '32');
  svgEl.appendChild(characterImg);

  // Determine adventure type: from restore save, else currentAdventure, else 'sequential'.
  const adventure = (restoreSave && restoreSave.adventure) || currentAdventure || 'sequential';
  currentAdventure = adventure;

  // Instantiate engine.
  engine = new WalkEngine(dataset, { adventure });

  if (restoreSave && restoreSave.currentNode) {
    try {
      engine.loadFromSave(restoreSave);
    } catch (err) {
      console.warn('main.js: loadFromSave failed, starting fresh.', err);
    }
  }

  // Set character from save if not yet chosen on this session.
  if (!currentCharacter && restoreSave && restoreSave.character) {
    currentCharacter = restoreSave.character;
  }
  if (!currentCharacter) currentCharacter = 'boy'; // fallback

  // Set difficulty from save or default.
  if (restoreSave && restoreSave.difficulty) {
    currentDifficulty = restoreSave.difficulty;
  }

  // Instantiate renderer, passing dot-click handler.
  renderer = new Renderer({
    svgElement: svgEl,
    characterImg,
    dataset,
    walkEngine: engine,
    onNodeClick: handleDotClick,
  });

  renderer.setCharacterAvatar(currentCharacter);
  renderer.paintNodeStates();

  // World mode: zoom in to starting country.
  if (currentMode === 'world') {
    await renderer.zoomToCountry(engine.getCurrentNode());
  }

  updateDifficultyButtonStates();

  // Present quiz for the current frontier node.
  presentQuiz(engine.getCurrentNode());
}

// ---------------------------------------------------------------------------
// Dot click handler (click-to-revisit or free-roam click)
// ---------------------------------------------------------------------------

/**
 * Called when a clickable dot is clicked.
 * In sequential mode: character navigates to the clicked node, then quiz opens.
 * In free mode: same behavior.
 * @param {string} nodeId
 */
async function handleDotClick(nodeId) {
  // Ignore clicks while quiz is open.
  if (document.getElementById('quiz-panel').classList.contains('active')) return;

  // Hide the free-mode hint as soon as the player picks a dot.
  if (renderer) renderer.hideHint();

  const fromNode = engine.getCurrentNode();
  if (nodeId === fromNode) {
    // Already there; just open the quiz.
    presentQuiz(nodeId);
    return;
  }

  // Detect plane hop for the direct click navigation.
  // Use dataset transitions if world mode; otherwise treat as walk (no engine hop logic needed).
  // We animate based on node positions.
  const state = engine.getNodeState(nodeId);
  if (state === 'locked') return; // should not happen (lock check in renderer)

  // Animate character to clicked node.
  // In Free + World mode: zoom out first so traversal is visible, then fly/walk, then zoom in.
  const shouldFly = _detectPlaneHopForNav(fromNode, nodeId);

  if (currentAdventure === 'free' && currentMode === 'world') {
    await renderer.zoomOutToGlobe();
    if (shouldFly) {
      await renderer.flyCharacterTo(fromNode, nodeId);
    } else {
      await renderer.walkCharacterTo(fromNode, nodeId);
    }
    if (engine.getNodeData(nodeId)) {
      await renderer.zoomToCountry(nodeId);
    }
  } else {
    if (shouldFly) {
      await renderer.flyCharacterTo(fromNode, nodeId);
    } else {
      await renderer.walkCharacterTo(fromNode, nodeId);
    }
  }

  presentQuiz(nodeId);
}

/**
 * Approximate plane-hop detection for navigation (dot clicks).
 * Mirrors WalkEngine._detectPlaneHop but accessible from main.js.
 */
function _detectPlaneHopForNav(fromId, toId) {
  if (!dataset) return false;
  const mode = dataset.mode === 'us' ? 'us' : 'world';

  if (mode === 'world' && dataset.transitions) {
    const key = `${fromId}->${toId}`;
    if (dataset.transitions[key] === 'fly') return true;
    // Also check reverse (for revisit hops).
    const revKey = `${toId}->${fromId}`;
    if (dataset.transitions[revKey] === 'fly') return true;
    // If neither recorded, check distance heuristic.
    return false;
  }

  // US mode: fly if either is an island and they aren't mutually adjacent.
  const fromNode = dataset.nodes[fromId];
  const toNode   = dataset.nodes[toId];
  if (!fromNode || !toNode) return false;
  if (!fromNode.isIsland && !toNode.isIsland) return false;

  const fromAdj = Array.isArray(fromNode.adjacent) ? fromNode.adjacent : [];
  const toAdj   = Array.isArray(toNode.adjacent)   ? toNode.adjacent   : [];
  return !(fromAdj.includes(toId) && toAdj.includes(fromId));
}

// ---------------------------------------------------------------------------
// Quiz: generation, rendering, answer handling
// ---------------------------------------------------------------------------

/**
 * Present a quiz for a specific node.
 * @param {string} nodeId
 */
function presentQuiz(nodeId) {
  quizNodeId = nodeId;
  const nodeData = engine.getNodeData(nodeId);
  if (!nodeData) {
    console.warn('main.js: no node data for', nodeId);
    return;
  }

  currentQuestion = generateQuestion(nodeData, currentDifficulty, dataset);

  // Medium difficulty: highlight the shape on the map.
  if (currentQuestion.type === 'shape-mc') {
    renderer.highlightNode(currentQuestion.shapeNodeId);
  }

  renderQuizPanel(currentQuestion);
}

function renderQuizPanel(q) {
  document.getElementById('quiz-feedback').textContent = '';
  document.getElementById('quiz-prompt').textContent = q.prompt;

  const opts = document.getElementById('quiz-options');
  opts.innerHTML = '';

  if (q.type === 'mc' || q.type === 'shape-mc') {
    for (const choice of q.choices) {
      const btn = document.createElement('button');
      btn.className = 'choice';
      btn.textContent = choice;
      btn.addEventListener('click', () => handleAnswer(choice, btn));
      opts.appendChild(btn);
    }
  } else {
    // Hard / type-in mode.
    const input = document.createElement('input');
    input.type = 'text';
    input.id = 'type-input';
    input.placeholder = 'Type the capital...';
    input.autocomplete = 'off';
    input.spellcheck = false;

    const submit = document.createElement('button');
    submit.textContent = 'Submit';
    submit.className = 'submit';

    submit.addEventListener('click', () => handleAnswer(input.value, submit));
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') handleAnswer(input.value, submit);
    });

    opts.appendChild(input);
    opts.appendChild(submit);
    setTimeout(() => input.focus(), 50);
  }

  document.getElementById('quiz-panel').classList.add('active');
}

/**
 * Flash a button with a CSS class, then remove it.
 * @param {Element} el
 * @param {string} cls - 'correct' or 'incorrect'
 * @param {number} ms - duration in ms
 * @returns {Promise<void>}
 */
function flashButton(el, cls, ms) {
  return new Promise(resolve => {
    el.classList.add(cls);
    setTimeout(() => {
      el.classList.remove(cls);
      resolve();
    }, ms);
  });
}

/**
 * Handle an answer submission.
 * Correct: flash green, close panel, toast, zoom-out, fly/walk, zoom-in, repaint, next quiz.
 * Wrong:   flash red, close panel, toast, walk/fly, repaint, next quiz.
 *
 * World mode reordering: zoom-out -> fly -> zoom-in so the plane is visible traversing the globe.
 * Per-country/state toast replaces the heavy star overlay for individual answers.
 * Big star overlay is reserved for US-complete and world continent-complete milestones.
 *
 * @param {string} answer - player's answer
 * @param {Element} sourceEl - button that was clicked
 */
async function handleAnswer(answer, sourceEl) {
  const correct = checkAnswer(answer, currentQuestion.correctAnswer, currentDifficulty);
  const targetNodeId = quizNodeId; // capture before any async ops
  console.log('[hA] start', { prevId: targetNodeId, currentMode, currentAdventure });

  if (correct) {
    // Flash green for ~300ms, then close.
    await flashButton(sourceEl, 'correct', 300);
    closeQuizPanel();

    // Remove highlight if medium mode.
    if (currentQuestion.type === 'shape-mc') {
      renderer.unhighlightNode(currentQuestion.shapeNodeId);
    }

    const prevId = targetNodeId;
    const result = engine.markRightAndAdvance(prevId);
    console.log('[hA] result:', result);

    if (!result) {
      console.warn('main.js handleAnswer: markRightAndAdvance returned null/undefined for', prevId);
      return;
    }

    persistSave();

    // Repaint dots (prevId turns green).
    renderer.paintNodeStates();

    // Lightweight per-answer toast (non-blocking).
    const prevNodeData = engine.getNodeData(prevId);
    if (prevNodeData) {
      const toastText = `✓ ${prevNodeData.capital} is the capital of ${prevNodeData.name}!`;
      // Fire the toast but do NOT await: let it run while the camera moves.
      renderer.showToast(toastText, 'right');
    } else {
      console.warn('main.js handleAnswer: no nodeData for', prevId);
    }

    // Region banner.
    if (result.regionChanged && result.newRegion) {
      await renderer.showBanner(`You've reached ${result.newRegion}!`);
    }

    // Determine where to animate character next.
    let animTo = null;
    if (currentAdventure === 'sequential') {
      // Sequential: go to next frontier node (or frontier after revisit).
      if (result.nextNode && result.nextNode !== prevId) {
        animTo = result.nextNode;
      } else if (result.nextNode === prevId) {
        // Revisit returned frontier = same spot, no animation needed.
        animTo = null;
      } else if (!result.allDone) {
        // nextNode might be null if we revisited a past node - go to actual frontier.
        animTo = engine.getFrontierNode();
      }
    }
    // Free mode: no auto-navigate; character stays where it is.

    if (animTo && animTo !== prevId) {
      if (currentMode === 'world' && currentAdventure === 'sequential') {
        // World mode: zoom-out first so the plane traversal is visible on the globe.
        console.log('[hA] zoomOut start');
        await renderer.zoomOutToGlobe();
        console.log('[hA] zoomOut done');

        const shouldFly = result.isPlaneHop || _detectPlaneHopForNav(prevId, animTo);
        console.log('[hA] fly start', { from: prevId, to: animTo, shouldFly });
        if (shouldFly) {
          await renderer.flyCharacterTo(prevId, animTo);
        } else {
          await renderer.walkCharacterTo(prevId, animTo);
        }
        console.log('[hA] fly done');

        // Verify animTo is valid before zooming in.
        if (!engine.getNodeData(animTo)) {
          console.warn('main.js handleAnswer: animTo node data missing for', animTo, '- skipping zoomToCountry');
        } else {
          console.log('[hA] zoomIn start to', animTo);
          await renderer.zoomToCountry(animTo);
          console.log('[hA] zoomIn done');
        }
      } else {
        // US mode: walk/fly, then repaint.
        const shouldFly = result.isPlaneHop || _detectPlaneHopForNav(prevId, animTo);
        if (shouldFly) {
          await renderer.flyCharacterTo(prevId, animTo);
        } else {
          await renderer.walkCharacterTo(prevId, animTo);
        }
      }
      renderer.paintNodeStates();
    } else if (currentMode === 'world' && currentAdventure === 'sequential' && !animTo && !result.allDone) {
      // Edge case: revisit in world mode with no movement needed; still reset zoom to current node.
      const frontier = engine.getFrontierNode();
      if (frontier && engine.getNodeData(frontier)) {
        await renderer.zoomOutToGlobe();
        await renderer.zoomToCountry(frontier);
      }
    } else if (currentAdventure === 'free' && currentMode === 'world' && !result.allDone) {
      // Free + World: auto-zoom out so the player can see all countries.
      await renderer.zoomOutToGlobe();
    }

    // Free Explorer: show hint so player knows to click another dot.
    if (currentAdventure === 'free' && !result.allDone) {
      const hintText = currentMode === 'us'
        ? 'Pick another state to play it!'
        : 'Pick another country to play it!';
      renderer.showHint(hintText);
    }

    // Big star celebration: only for major milestones.
    console.log('[hA] starEarned check', result.starEarned);
    if (currentMode === 'us' && result.allDone) {
      // US: all 52 states green.
      await renderer.showStarEarned('the United States');
    } else if (currentMode === 'world' && result.starEarned) {
      // World: check if a whole continent was just completed.
      const continentResult = engine.getContinentCompletionForCountry(prevId);
      if (continentResult && continentResult.isContinentComplete && continentResult.continent) {
        await renderer.showStarEarned(`all of ${continentResult.continent}`);
      }
      // (Per-country star: already handled by the lightweight toast above; no big overlay needed.)
    }

    // All done.
    if (result.allDone) {
      showLevel2Stub();
      return;
    }

    // Next quiz (only in sequential mode; free mode player clicks the next dot).
    if (currentAdventure === 'sequential') {
      const nextFrontier = engine.getFrontierNode();
      console.log('[hA] presenting next quiz for', nextFrontier);
      if (!nextFrontier) {
        console.warn('main.js handleAnswer: getFrontierNode returned null/undefined after advance');
      } else {
        presentQuiz(nextFrontier);
      }
    }

  } else {
    // Wrong answer.
    await flashButton(sourceEl, 'incorrect', 250);
    closeQuizPanel();

    // Remove highlight if medium mode.
    if (currentQuestion.type === 'shape-mc') {
      renderer.unhighlightNode(currentQuestion.shapeNodeId);
    }

    const prevId = targetNodeId;
    const result = engine.markWrongAndAdvance(prevId);

    if (!result) {
      console.warn('main.js handleAnswer: markWrongAndAdvance returned null/undefined for', prevId);
      return;
    }

    persistSave();

    // Repaint dots (prevId turns red).
    renderer.paintNodeStates();

    // Wrong-answer toast: teaches the correct answer briefly.
    const prevNodeData = engine.getNodeData(prevId);
    if (prevNodeData) {
      const toastText = `${prevNodeData.name}'s capital is ${prevNodeData.capital}. Try again later!`;
      // Fire the toast but do NOT await: let the next transition run concurrently.
      renderer.showToast(toastText, 'wrong');
    } else {
      console.warn('main.js handleAnswer: no nodeData for wrong answer node', prevId);
    }

    // Animate character to next node (sequential) or stay (free).
    if (currentAdventure === 'sequential' && result.nextNode && result.nextNode !== prevId) {
      if (currentMode === 'world') {
        // World mode: zoom-out, fly/walk, zoom-in.
        await renderer.zoomOutToGlobe();

        const shouldFly = result.isPlaneHop || _detectPlaneHopForNav(prevId, result.nextNode);
        if (shouldFly) {
          await renderer.flyCharacterTo(prevId, result.nextNode);
        } else {
          await renderer.walkCharacterTo(prevId, result.nextNode);
        }

        if (engine.getNodeData(result.nextNode)) {
          await renderer.zoomToCountry(result.nextNode);
        } else {
          console.warn('main.js handleAnswer (wrong): nextNode data missing for', result.nextNode);
        }
      } else {
        const shouldFly = result.isPlaneHop || _detectPlaneHopForNav(prevId, result.nextNode);
        if (shouldFly) {
          await renderer.flyCharacterTo(prevId, result.nextNode);
        } else {
          await renderer.walkCharacterTo(prevId, result.nextNode);
        }
      }
      renderer.paintNodeStates();
    }

    // Sequential: present the next quiz automatically.
    if (currentAdventure === 'sequential') {
      if (!result.nextNode) {
        console.warn('main.js handleAnswer (wrong): nextNode is null, cannot present next quiz');
      } else if (!result.allDone) {
        presentQuiz(result.nextNode);
      }
    }
    // Free mode: no auto-quiz; player clicks the next dot.

    // Free Explorer: zoom out (world) and show hint.
    if (currentAdventure === 'free' && !result.allDone) {
      if (currentMode === 'world') {
        await renderer.zoomOutToGlobe();
      }
      const hintText = currentMode === 'us'
        ? 'Pick another state to play it!'
        : 'Pick another country to play it!';
      renderer.showHint(hintText);
    }
  }
}

function closeQuizPanel() {
  document.getElementById('quiz-panel').classList.remove('active');
  document.getElementById('quiz-feedback').textContent = '';
}

// ---------------------------------------------------------------------------
// Save persistence
// ---------------------------------------------------------------------------

function persistSave() {
  if (!engine || !currentMode) return;
  const engineSave = engine.toSaveObj();
  writeSave(currentMode, {
    mode: currentMode,
    adventure: currentAdventure,
    character: currentCharacter,
    difficulty: currentDifficulty,
    ...engineSave,
  });
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

async function init() {
  setupModePicker();
  setupAdventurePicker();
  setupAvatarPicker();
  setupDifficultyBar();
  setupSwitchModeButton();
  setupResetProgressButton();
  setupLevel2Stub();

  // Check prefs to see if user had a previous session.
  const prefs = readPrefs();

  // Try to resume the last active mode (if any).
  if (prefs.lastMode) {
    const existingSave = readSave(prefs.lastMode);
    if (existingSave && existingSave.currentNode && existingSave.character) {
      // Resume directly.
      currentMode      = existingSave.mode      || prefs.lastMode;
      currentAdventure = existingSave.adventure  || prefs.lastAdventure || 'sequential';
      currentCharacter = existingSave.character;
      currentDifficulty = existingSave.difficulty || 'easy';
      await startGame(existingSave);
      return;
    }
  }

  showScreen('mode-picker');
}

init();
