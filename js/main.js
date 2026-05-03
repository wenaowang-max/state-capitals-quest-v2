/**
 * main.js - Game orchestrator for State Capitals Quest v2.
 *
 * Manages the full game flow: mode picker -> avatar picker -> play screen ->
 * quiz loop -> level 2 stub. Coordinates WalkEngine, Renderer, quiz logic,
 * and save/restore.
 *
 * No external dependencies. ES module syntax. No em-dashes.
 */

import { WalkEngine } from './walk-engine.js';
import { generateQuestion, checkAnswer } from './quiz.js';
import { Renderer } from './render.js';
import { readSave, writeSave, clearSave } from './save.js';

// ---------------------------------------------------------------------------
// Module-scope game state (single-page app)
// ---------------------------------------------------------------------------

let renderer = null;
let engine = null;
let dataset = null;
let currentMode = null;        // 'us' | 'world'
let currentCharacter = null;   // 'boy' | 'girl' | 'dog' | 'robot'
let currentDifficulty = 'easy';
let currentQuestion = null;    // generated question for the active node

// ---------------------------------------------------------------------------
// Screen management
// ---------------------------------------------------------------------------

const SCREENS = ['mode-picker', 'avatar-picker', 'play-surface', 'level2-stub'];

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
      // Persist. Current question keeps its format; next quiz picks up the new difficulty.
      const save = readSave() || {};
      save.difficulty = currentDifficulty;
      writeSave(save);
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
      writeSave({ mode: currentMode, character: currentCharacter, difficulty: currentDifficulty });
      await startGame(null);
    });
  });
}

// ---------------------------------------------------------------------------
// Level 2 stub
// ---------------------------------------------------------------------------

function setupLevel2Stub() {
  document.getElementById('play-again-btn').addEventListener('click', () => {
    clearSave();
    location.reload();
  });
  document.getElementById('switch-mode-btn').addEventListener('click', () => {
    clearSave();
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
  // Renderer will move it into its character layer.
  const characterImg = document.createElementNS('http://www.w3.org/2000/svg', 'image');
  characterImg.setAttribute('class', 'character');
  characterImg.setAttribute('width', '32');
  characterImg.setAttribute('height', '32');
  svgEl.appendChild(characterImg);

  // Instantiate engine + optional restore.
  engine = new WalkEngine(dataset);
  if (
    restoreSave &&
    restoreSave.currentNode &&
    Array.isArray(restoreSave.completedNodes) &&
    restoreSave.completedNodes.length > 0
  ) {
    try {
      engine.loadFromSave({
        mode: restoreSave.mode,
        currentNode: restoreSave.currentNode,
        completedNodes: restoreSave.completedNodes,
        starsEarned: restoreSave.starsEarned || [],
      });
    } catch (err) {
      console.warn('main.js: loadFromSave failed, starting fresh.', err);
    }
  }

  // Instantiate renderer.
  renderer = new Renderer({
    svgElement: svgEl,
    characterImg,
    dataset,
    walkEngine: engine,
  });

  renderer.setCharacterAvatar(currentCharacter);
  renderer.paintNodeStates();

  // World mode: zoom in to starting country.
  if (currentMode === 'world') {
    await renderer.zoomToCountry(engine.getCurrentNode());
  }

  updateDifficultyButtonStates();

  presentQuiz();
}

// ---------------------------------------------------------------------------
// Quiz: generation, rendering, answer handling
// ---------------------------------------------------------------------------

function presentQuiz() {
  const currentNodeId = engine.getCurrentNode();
  const nodeData = engine.getNodeData(currentNodeId);
  if (!nodeData) {
    console.warn('main.js: no node data for', currentNodeId);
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
    // Small delay so the panel is visible before focus.
    setTimeout(() => input.focus(), 50);
  }

  document.getElementById('quiz-panel').classList.add('active');
}

async function handleAnswer(answer, sourceEl) {
  const correct = checkAnswer(answer, currentQuestion.correctAnswer, currentDifficulty);

  if (!correct) {
    // Wrong: shake the element and show feedback. Stay on same question.
    sourceEl.classList.add('shake');
    document.getElementById('quiz-feedback').textContent = 'Try again!';
    setTimeout(() => sourceEl.classList.remove('shake'), 500);
    return;
  }

  // Correct: hide panel and proceed.
  document.getElementById('quiz-panel').classList.remove('active');

  // Remove highlight if medium mode.
  if (currentQuestion.type === 'shape-mc') {
    renderer.unhighlightNode(currentQuestion.shapeNodeId);
  }

  const prevId = engine.getCurrentNode();
  const result = engine.completeCurrentNode();

  // Persist save state.
  persistSave();

  // (a) Region/continent banner if changed.
  if (result.regionChanged && result.newRegion) {
    await renderer.showBanner(`You've reached ${result.newRegion}!`);
  }

  // (b) Animate character to next node.
  if (result.nextNode) {
    if (result.isPlaneHop) {
      await renderer.flyCharacterTo(prevId, result.nextNode);
    } else {
      await renderer.walkCharacterTo(prevId, result.nextNode);
    }
  }

  // (c) Update dot colors.
  renderer.paintNodeStates();

  // (d) World mode zoom transition.
  if (currentMode === 'world' && result.nextNode) {
    const prevCountry = dataset.nodes[prevId];
    const nextCountry = dataset.nodes[result.nextNode];
    // Only zoom if we're actually moving to a different country group.
    // In world mode each node is its own country, so always zoom.
    if (prevCountry && nextCountry) {
      await renderer.zoomOutToGlobe();
      await renderer.zoomToCountry(result.nextNode);
    }
  }

  // (e) Star celebration.
  if (result.starEarned) {
    let countryName;
    if (result.starEarned === 'USA') {
      countryName = 'the United States';
    } else {
      const node = dataset.nodes[result.starEarned];
      countryName = node ? node.name : result.starEarned;
    }
    await renderer.showStarEarned(countryName);
  }

  // (f) All done: level 2 stub.
  if (result.allDone) {
    showLevel2Stub();
    return;
  }

  // (g) Next quiz.
  presentQuiz();
}

// ---------------------------------------------------------------------------
// Save persistence
// ---------------------------------------------------------------------------

function persistSave() {
  const engineSave = engine.toSaveObj();
  writeSave({
    mode: currentMode,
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
  setupAvatarPicker();
  setupDifficultyBar();
  setupLevel2Stub();

  const save = readSave();
  if (save && save.mode && save.character) {
    // Resume from existing save.
    currentMode = save.mode;
    currentCharacter = save.character;
    currentDifficulty = save.difficulty || 'easy';
    await startGame(save);
  } else {
    showScreen('mode-picker');
  }
}

init();
