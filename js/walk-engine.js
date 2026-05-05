/**
 * walk-engine.js - Node-state machine for State Capitals Quest v2.
 *
 * Tracks player position along the quiz path, passed/failed nodes,
 * region transitions, plane hops, and star awards.
 *
 * Supports two adventure types:
 *   'sequential' - Linear walk, one node at a time. Nodes behind current
 *                  are locked until reached.
 *   'free'       - All nodes unlocked from the start. Player clicks any node.
 *
 * Works with both us.json (mode:'us') and world.json (mode:'world').
 * No DOM access. No external dependencies.
 */

export class WalkEngine {
  /**
   * @param {object} dataset - Parsed JSON from data/us.json or data/world.json.
   * @param {object} [options]
   * @param {'sequential'|'free'} [options.adventure='sequential'] - Adventure type.
   */
  constructor(dataset, options = {}) {
    if (!dataset || typeof dataset !== 'object') {
      throw new Error('WalkEngine: dataset must be an object.');
    }
    if (!Array.isArray(dataset.path) || dataset.path.length === 0) {
      throw new Error('WalkEngine: dataset.path must be a non-empty array.');
    }
    if (!dataset.nodes || typeof dataset.nodes !== 'object') {
      throw new Error('WalkEngine: dataset.nodes must be an object.');
    }
    if (!dataset.startNode || !dataset.nodes[dataset.startNode]) {
      throw new Error('WalkEngine: dataset.startNode is missing or not in nodes.');
    }
    if (dataset.path[0] !== dataset.startNode) {
      throw new Error('WalkEngine: dataset.path[0] must equal dataset.startNode.');
    }

    this._dataset = dataset;
    this._mode = dataset.mode === 'us' ? 'us' : 'world';
    this._path = dataset.path;
    this._nodes = dataset.nodes;
    this._transitions = dataset.transitions || null;
    this._adventure = options.adventure === 'free' ? 'free' : 'sequential';

    // Validate all path nodes exist in nodes map.
    for (const id of this._path) {
      if (!this._nodes[id]) {
        throw new Error(`WalkEngine: path node "${id}" not found in dataset.nodes.`);
      }
    }

    // Mutable state.
    this._currentIndex = 0; // index into _path (sequential frontier)
    this._displayedNode = this._path[0]; // where the character is visually (any mode)
    this._passedSet = new Set();   // nodes answered correctly
    this._failedSet = new Set();   // nodes answered incorrectly (at least once)
    this._starsEarned = [];
  }

  // ---------------------------------------------------------------------------
  // Adventure type
  // ---------------------------------------------------------------------------

  /** Returns 'sequential' or 'free'. */
  getAdventure() {
    return this._adventure;
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------

  /**
   * Returns where the character is currently displayed.
   * In sequential mode this is the visual character position (may differ from the
   * frontier if the player has not yet walked to the new frontier node).
   * In free mode this is the last node the player visited.
   * Renderer and main.js should use this for "where is the character" questions.
   */
  getCurrentNode() {
    return this._displayedNode;
  }

  /**
   * Sets the visually displayed node (call this after animating the character
   * to a new position so the engine stays in sync with the renderer).
   * @param {string} nodeId
   */
  setDisplayedNode(nodeId) {
    if (this._nodes[nodeId]) {
      this._displayedNode = nodeId;
    }
  }

  /**
   * Returns the displayed node (alias for getCurrentNode for clarity).
   * @returns {string}
   */
  getDisplayedNode() {
    return this._displayedNode;
  }

  /**
   * Returns the sequential frontier node (the current _currentIndex slot).
   * In free mode, returns _displayedNode (no frontier concept).
   * @returns {string}
   */
  _getSequentialFrontier() {
    return this._path[this._currentIndex];
  }

  /**
   * Returns the node state:
   *
   * Sequential mode:
   *   'locked'    - not yet reached (behind current index, not passed/failed)
   *   'available' - the current frontier node (not yet attempted)
   *   'passed'    - answered correctly
   *   'failed'    - answered incorrectly (can retry)
   *
   * Free mode:
   *   'available' - not yet attempted
   *   'passed'    - answered correctly
   *   'failed'    - answered incorrectly (can retry)
   *   (never 'locked')
   *
   * @param {string} nodeId
   * @returns {'locked'|'available'|'passed'|'failed'}
   */
  getNodeState(nodeId) {
    if (this._passedSet.has(nodeId)) return 'passed';
    if (this._failedSet.has(nodeId)) return 'failed';

    if (this._adventure === 'free') return 'available';

    // Sequential: current frontier is 'available'; everything after is 'locked'.
    const frontier = this._getSequentialFrontier();
    if (nodeId === frontier) return 'available';
    const idx = this._path.indexOf(nodeId);
    if (idx !== -1 && idx < this._currentIndex) return 'available'; // already visited but neither passed nor failed (shouldn't happen in normal flow)
    return 'locked';
  }

  /** Returns the full node object from the dataset. */
  getNodeData(nodeId) {
    return this._nodes[nodeId] || null;
  }

  /**
   * Returns the region (US mode) or continent (world mode) for a node.
   */
  getRegionForNode(nodeId) {
    const node = this._nodes[nodeId];
    if (!node) return null;
    return this._mode === 'us' ? node.region : node.continent;
  }

  // ---------------------------------------------------------------------------
  // Answer handlers
  // ---------------------------------------------------------------------------

  /**
   * Mark the given node as correctly answered, advance the sequential frontier
   * (if applicable), and return a result descriptor.
   *
   * In free mode, nodeId may be any node. In sequential mode, it should be the
   * current frontier node (revisits of passed/failed are also accepted).
   *
   * @param {string} [nodeId] - Node to mark. Defaults to getCurrentNode().
   * @returns {{
   *   result: 'right',
   *   prevNode: string,
   *   nextNode: string|null,
   *   regionChanged: boolean,
   *   newRegion: string|null,
   *   isPlaneHop: boolean,
   *   starEarned: string|null,
   *   allDone: boolean,
   * }}
   */
  markRightAndAdvance(nodeId) {
    const prevId = nodeId !== undefined ? nodeId : this.getCurrentNode();
    this._passedSet.add(prevId);
    this._failedSet.delete(prevId); // promote: no longer failed

    return this._advance(prevId, 'right');
  }

  /**
   * Mark the given node as incorrectly answered, advance the sequential frontier
   * (if applicable), and return a result descriptor.
   *
   * @param {string} [nodeId] - Node to mark. Defaults to getCurrentNode().
   * @returns {{
   *   result: 'wrong',
   *   prevNode: string,
   *   nextNode: string|null,
   *   regionChanged: boolean,
   *   newRegion: string|null,
   *   isPlaneHop: boolean,
   *   starEarned: string|null,
   *   allDone: boolean,
   * }}
   */
  markWrongAndAdvance(nodeId) {
    const prevId = nodeId !== undefined ? nodeId : this.getCurrentNode();
    if (!this._passedSet.has(prevId)) {
      // Only mark failed if not already passed.
      this._failedSet.add(prevId);
    }

    return this._advance(prevId, 'wrong');
  }

  /**
   * Backward-compatible alias: behaves like markRightAndAdvance().
   * @returns same shape as markRightAndAdvance()
   */
  completeCurrentNode() {
    return this.markRightAndAdvance();
  }

  // ---------------------------------------------------------------------------
  // Internal advance logic
  // ---------------------------------------------------------------------------

  /**
   * Shared logic for advancing after an answer.
   *
   * Sequential: advances _currentIndex to the next unvisited node.
   * Free: _currentIndex stays at prevId (last visited); nextNode is null.
   *
   * @param {string} prevId
   * @param {'right'|'wrong'} result
   * @returns {object}
   */
  _advance(prevId, result) {
    let nextId = null;
    let allDone = false;

    if (this._adventure === 'sequential') {
      // Advance frontier index if prevId is at or behind the frontier.
      const prevIdx = this._path.indexOf(prevId);
      if (prevIdx >= this._currentIndex) {
        // Normal forward progression.
        const nextIndex = this._currentIndex + 1;
        const hasNext = nextIndex < this._path.length;
        if (hasNext) {
          this._currentIndex = nextIndex;
          nextId = this._path[nextIndex];
          // Update displayed node to follow the frontier automatically.
          this._displayedNode = nextId;
        } else {
          allDone = this._checkAllDone();
        }
      } else {
        // Revisit of a past node. Frontier stays. nextNode = frontier.
        nextId = this._getSequentialFrontier();
      }
    } else {
      // Free mode: no sequential frontier. allDone when all nodes passed.
      allDone = this._checkAllDone();
      nextId = null; // caller decides where to go next
    }

    // Region change.
    let regionChanged = false;
    let newRegion = null;
    if (nextId && nextId !== prevId) {
      const prevRegion = this.getRegionForNode(prevId);
      const nextRegion = this.getRegionForNode(nextId);
      if (prevRegion !== nextRegion) {
        regionChanged = true;
        newRegion = nextRegion;
      }
    }

    // Plane hop.
    const isPlaneHop = nextId && nextId !== prevId
      ? this._detectPlaneHop(prevId, nextId)
      : false;

    // Star logic: stars only earned when all nodes in scope are passed (green).
    let starEarned = null;
    if (result === 'right') {
      starEarned = this._checkStarEarned(prevId);
    }

    return {
      result,
      prevNode: prevId,
      nextNode: nextId,
      regionChanged,
      newRegion,
      isPlaneHop,
      starEarned,
      allDone,
    };
  }

  /**
   * Check whether a star should be earned after passing prevId.
   *
   * US mode: single 'USA' star when ALL path nodes are passed.
   * World mode: no star logic implemented at node level yet (kept as null).
   *             Previously each country earned its own star on completion;
   *             now we require all nodes in the country to be green.
   *             For world mode (each node IS a country), earning passes immediately.
   *
   * @param {string} prevId
   * @returns {string|null}
   */
  _checkStarEarned(prevId) {
    if (this._mode === 'us') {
      // All 52 US path nodes must be passed.
      const allPassed = this._path.every(id => this._passedSet.has(id));
      if (allPassed && !this._starsEarned.includes('USA')) {
        this._starsEarned.push('USA');
        return 'USA';
      }
      return null;
    } else {
      // World mode: each node is its own country. A star is earned for a country
      // when it is passed (green). Consistent with "all nodes in country = green".
      if (!this._starsEarned.includes(prevId)) {
        this._starsEarned.push(prevId);
        return prevId;
      }
      return null;
    }
  }

  /**
   * Returns true when every path node is in the passedSet.
   * @returns {boolean}
   */
  _checkAllDone() {
    return this._path.every(id => this._passedSet.has(id));
  }

  // ---------------------------------------------------------------------------
  // Accessors
  // ---------------------------------------------------------------------------

  /** Returns array of passed node ids. */
  getPassedNodes() {
    return Array.from(this._passedSet);
  }

  /** Returns array of failed node ids. */
  getFailedNodes() {
    return Array.from(this._failedSet);
  }

  /**
   * Backward-compatible alias: returns passed nodes (previously 'completed').
   * @returns {string[]}
   */
  getCompletedNodes() {
    return this.getPassedNodes();
  }

  /** Returns array of country/game ids that have earned a star. */
  getStarsEarned() {
    return [...this._starsEarned];
  }

  // ---------------------------------------------------------------------------
  // Frontier navigation (sequential mode: move character to a revisit target)
  // ---------------------------------------------------------------------------

  /**
   * In sequential mode, returns the current frontier node (the lowest-index
   * node that has not been passed). In free mode, returns getCurrentNode().
   * @returns {string}
   */
  getFrontierNode() {
    if (this._adventure !== 'sequential') return this._displayedNode;
    // Find the lowest-index node that is still not passed.
    for (const id of this._path) {
      if (!this._passedSet.has(id)) return id;
    }
    // All passed: return last node.
    return this._path[this._path.length - 1];
  }

  // ---------------------------------------------------------------------------
  // Serialize / Deserialize
  // ---------------------------------------------------------------------------

  /**
   * Produce a serializable save object.
   * @returns {{
   *   mode: string,
   *   adventure: string,
   *   currentNode: string,
   *   passedNodes: string[],
   *   failedNodes: string[],
   *   starsEarned: string[],
   * }}
   */
  toSaveObj() {
    return {
      mode: this._mode,
      adventure: this._adventure,
      currentNode: this._getSequentialFrontier(),
      displayedNode: this._displayedNode,
      passedNodes: this.getPassedNodes(),
      failedNodes: this.getFailedNodes(),
      starsEarned: this.getStarsEarned(),
      // Backward-compat field so old loadFromSave calls still work.
      completedNodes: this.getPassedNodes(),
    };
  }

  /**
   * Restore engine state from a save object.
   * Accepts both new schema (passedNodes/failedNodes) and old schema (completedNodes).
   *
   * @param {{
   *   mode?: string,
   *   adventure?: string,
   *   currentNode: string,
   *   passedNodes?: string[],
   *   failedNodes?: string[],
   *   completedNodes?: string[],
   *   starsEarned?: string[],
   * }} saveObj
   */
  loadFromSave(saveObj) {
    if (!saveObj || typeof saveObj !== 'object') {
      throw new Error('WalkEngine.loadFromSave: saveObj must be an object.');
    }
    const { currentNode, displayedNode, passedNodes, failedNodes, completedNodes, starsEarned, adventure } = saveObj;

    // Apply adventure type from save if provided.
    if (adventure === 'free' || adventure === 'sequential') {
      this._adventure = adventure;
    }

    // Find currentNode in path (this is the sequential frontier).
    const idx = this._path.indexOf(currentNode);
    if (idx === -1) {
      throw new Error(
        `WalkEngine.loadFromSave: currentNode "${currentNode}" not found in path.`
      );
    }
    this._currentIndex = idx;

    // Restore displayed node (visual character position).
    // Fall back to currentNode if displayedNode is absent (old saves).
    const displayId = displayedNode || currentNode;
    if (this._nodes[displayId]) {
      this._displayedNode = displayId;
    } else {
      this._displayedNode = currentNode;
    }

    // Restore passed set (prefer passedNodes; fall back to completedNodes for compat).
    const toPass = Array.isArray(passedNodes) ? passedNodes
      : Array.isArray(completedNodes) ? completedNodes
      : [];
    this._passedSet = new Set();
    for (const id of toPass) {
      if (!this._nodes[id]) {
        throw new Error(
          `WalkEngine.loadFromSave: passedNode "${id}" not found in dataset.nodes.`
        );
      }
      this._passedSet.add(id);
    }

    // Restore failed set.
    this._failedSet = new Set();
    if (Array.isArray(failedNodes)) {
      for (const id of failedNodes) {
        if (!this._nodes[id]) {
          throw new Error(
            `WalkEngine.loadFromSave: failedNode "${id}" not found in dataset.nodes.`
          );
        }
        this._failedSet.add(id);
      }
    }

    // Restore stars.
    this._starsEarned = Array.isArray(starsEarned) ? [...starsEarned] : [];
  }

  // ---------------------------------------------------------------------------
  // Continent completion helper (world mode)
  // ---------------------------------------------------------------------------

  /**
   * After passing iso3, check whether its continent is now fully completed.
   * A continent is complete when every node on the path with that continent
   * value is in the passedSet.
   *
   * Safe to call in US mode; will return { continent: null, isContinentComplete: false }.
   *
   * @param {string} iso3 - The node id that was just passed.
   * @returns {{ continent: string|null, isContinentComplete: boolean }}
   */
  getContinentCompletionForCountry(iso3) {
    if (this._mode !== 'world') {
      return { continent: null, isContinentComplete: false };
    }

    const node = this._nodes[iso3];
    if (!node || !node.continent) {
      return { continent: null, isContinentComplete: false };
    }

    const continent = node.continent;

    // Collect all path nodes that belong to this continent.
    const continentNodes = this._path.filter(id => {
      const n = this._nodes[id];
      return n && n.continent === continent;
    });

    if (continentNodes.length === 0) {
      return { continent, isContinentComplete: false };
    }

    // All of them must be in passedSet.
    const isContinentComplete = continentNodes.every(id => this._passedSet.has(id));
    return { continent, isContinentComplete };
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  /**
   * Determine whether the hop from prevId to nextId is a plane hop.
   *
   * World mode: use transitions map directly.
   * US mode: plane hop if either node isIsland AND they are not in each other's
   *          adjacent lists. The AK->DC capstone special case is naturally covered
   *          because DC.adjacent is [] and AK.isIsland is true.
   *
   * @param {string} prevId
   * @param {string} nextId
   * @returns {boolean}
   */
  _detectPlaneHop(prevId, nextId) {
    if (this._mode === 'world' && this._transitions) {
      const key = `${prevId}->${nextId}`;
      return this._transitions[key] === 'fly';
    }

    // US mode.
    const prevNode = this._nodes[prevId];
    const nextNode = this._nodes[nextId];

    const eitherIsIsland = prevNode.isIsland || nextNode.isIsland;
    if (!eitherIsIsland) return false;

    // Check adjacency in both directions.
    const prevAdj = Array.isArray(prevNode.adjacent) ? prevNode.adjacent : [];
    const nextAdj = Array.isArray(nextNode.adjacent) ? nextNode.adjacent : [];
    const areAdjacent = prevAdj.includes(nextId) && nextAdj.includes(prevId);

    // Island + not mutually adjacent = plane hop.
    return !areAdjacent;
  }
}
