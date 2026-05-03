import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeAnswer, levenshtein, checkAnswer, generateQuestion } from '../js/quiz.js';
import { readFileSync } from 'node:fs';

const us = JSON.parse(readFileSync(new URL('../data/us.json', import.meta.url)));
const world = JSON.parse(readFileSync(new URL('../data/world.json', import.meta.url)));

test('normalizeAnswer lowercases and strips punctuation', () => {
  assert.equal(normalizeAnswer(' Phoenix! '), 'phoenix');
  assert.equal(normalizeAnswer('St. Paul'), 'st paul');
});

test('normalizeAnswer preserves unicode letters', () => {
  assert.equal(normalizeAnswer('São Paulo'), 'são paulo');
});

test('levenshtein distance', () => {
  assert.equal(levenshtein('phoenix', 'phoenix'), 0);
  assert.equal(levenshtein('phoenix', 'phenix'), 1);
  assert.equal(levenshtein('phoenix', 'phaenex'), 2);
});

test('levenshtein handles empty strings', () => {
  assert.equal(levenshtein('', ''), 0);
  assert.equal(levenshtein('a', ''), 1);
  assert.equal(levenshtein('', 'a'), 1);
});

test('checkAnswer easy is exact match', () => {
  assert.equal(checkAnswer('Phoenix', 'Phoenix', 'easy'), true);
  assert.equal(checkAnswer('phoenix', 'Phoenix', 'easy'), true);
  assert.equal(checkAnswer('phenix', 'Phoenix', 'easy'), false);
});

test('checkAnswer medium is exact match', () => {
  assert.equal(checkAnswer('Phoenix', 'Phoenix', 'medium'), true);
  assert.equal(checkAnswer('phenix', 'Phoenix', 'medium'), false);
});

test('checkAnswer hard tolerates 1-char typo', () => {
  assert.equal(checkAnswer('phenix', 'Phoenix', 'hard'), true);
  assert.equal(checkAnswer('Phoenix', 'Phoenix', 'hard'), true);
  assert.equal(checkAnswer('PHOENIX', 'Phoenix', 'hard'), true);
  assert.equal(checkAnswer('phaenex', 'Phoenix', 'hard'), false);
});

test('generateQuestion easy returns mc with 4 unique choices including correct', () => {
  const q = generateQuestion(us.nodes.AZ, 'easy', us);
  assert.equal(q.type, 'mc');
  assert.equal(q.choices.length, 4);
  assert.ok(q.choices.includes('Phoenix'));
  assert.equal(new Set(q.choices).size, 4);
  assert.equal(q.correctAnswer, 'Phoenix');
});

test('generateQuestion easy has correct prompt', () => {
  const q = generateQuestion(us.nodes.AZ, 'easy', us);
  assert.equal(q.prompt, "What's the capital of Arizona?");
});

test('generateQuestion medium returns shape-mc with shapeNodeId', () => {
  const q = generateQuestion(us.nodes.AZ, 'medium', us);
  assert.equal(q.type, 'shape-mc');
  assert.equal(q.shapeNodeId, 'AZ');
  assert.equal(q.choices.length, 4);
});

test('generateQuestion medium has correct prompt', () => {
  const q = generateQuestion(us.nodes.AZ, 'medium', us);
  assert.equal(q.prompt, "What's the capital of the highlighted location?");
});

test('generateQuestion medium for world uses iso3', () => {
  const q = generateQuestion(world.nodes.FRA, 'medium', world);
  assert.equal(q.shapeNodeId, 'FRA');
});

test('generateQuestion hard returns type with no choices', () => {
  const q = generateQuestion(us.nodes.AZ, 'hard', us);
  assert.equal(q.type, 'type');
  assert.equal(q.choices, undefined);
});

test('generateQuestion hard has correct prompt', () => {
  const q = generateQuestion(us.nodes.AZ, 'hard', us);
  assert.equal(q.prompt, 'Type the capital of Arizona:');
});

test('generateQuestion hard has no shapeNodeId', () => {
  const q = generateQuestion(us.nodes.AZ, 'hard', us);
  assert.equal(q.shapeNodeId, undefined);
});

test('distractors prefer same region when available', () => {
  // Maine is in New England; expect distractors to lean New England
  let neCount = 0;
  for (let i = 0; i < 50; i++) {
    const q = generateQuestion(us.nodes.ME, 'easy', us);
    const distractors = q.choices.filter(c => c !== 'Augusta');
    for (const d of distractors) {
      const node = Object.values(us.nodes).find(n => n.capital === d);
      if (node?.region === 'New England') neCount++;
    }
  }
  // 50 trials * 3 distractors = 150 picks; with 5 NE peers, NE should dominate
  // Permissive bound: at least 60% of distractors should be NE (90 of 150)
  assert.ok(neCount >= 90, `expected >=90 New England distractors out of 150, got ${neCount}`);
});

test('all 50 US nodes can generate questions on all difficulties without crashing', () => {
  for (const code of Object.keys(us.nodes)) {
    for (const diff of ['easy', 'medium', 'hard']) {
      const q = generateQuestion(us.nodes[code], diff, us);
      assert.ok(q.correctAnswer === us.nodes[code].capital);
    }
  }
});

test('all world nodes can generate questions on all difficulties', () => {
  for (const iso of Object.keys(world.nodes)) {
    for (const diff of ['easy', 'medium', 'hard']) {
      const q = generateQuestion(world.nodes[iso], diff, world);
      assert.ok(q.correctAnswer === world.nodes[iso].capital);
    }
  }
});

test('choices always contain correctAnswer for easy and medium', () => {
  for (const code of ['CA', 'TX', 'NY', 'FL', 'DC']) {
    const node = us.nodes[code];
    for (const diff of ['easy', 'medium']) {
      const q = generateQuestion(node, diff, us);
      assert.ok(
        q.choices.includes(q.correctAnswer),
        `${code}/${diff}: choices missing correctAnswer`
      );
    }
  }
});

test('choices always have 4 unique entries for easy and medium', () => {
  for (const iso of ['FRA', 'DEU', 'JPN', 'BRA', 'AUS']) {
    const node = world.nodes[iso];
    for (const diff of ['easy', 'medium']) {
      const q = generateQuestion(node, diff, world);
      assert.equal(q.choices.length, 4, `${iso}/${diff}: expected 4 choices`);
      assert.equal(
        new Set(q.choices).size,
        4,
        `${iso}/${diff}: choices have duplicates`
      );
    }
  }
});

test('DC capstone node generates valid questions', () => {
  const dc = us.nodes.DC;
  for (const diff of ['easy', 'medium', 'hard']) {
    const q = generateQuestion(dc, diff, us);
    assert.equal(q.correctAnswer, 'Washington, D.C.');
  }
});
