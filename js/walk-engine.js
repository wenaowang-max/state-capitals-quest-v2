/**
 * walk-engine.js - Node-state machine for State Capitals Quest v2.
 *
 * Tracks player position along the quiz path, completed nodes,
 * region transitions, plane hops, and star awards.
 *
 * Works with both us.json (mode:'us') and world.json (mode:'world').
 * No DOM access. No external dependencies.
 */

export class WalkEngine {
  /**
   * @param {object} dataset - Parsed JSON from data/us.json or data/world.json.
   */
  constructor(dataset) {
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

    // Validate all path nodes exist in nodes map.
    for (const id of this._path) {
      if (!this._nodes[id]) {
        throw new Error(`WalkEngine: path node "${id}" not found in dataset.nodes.`);
      }
    }

    // Mutable state.
    this._currentIndex = 0; // index into _path
    this._completedSet = new Set();
    this._starsEarned = [];
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------

  /** Returns the current node id (string). */
  getCurrentNode() {
    return this._path[this._currentIndex];
  }

  /**
   * Returns 'locked' | 'unlocked' | 'completed'.
   * The currentNode is 'unlocked'. Completed nodes are 'completed'. Everything else 'locked'.
   */
  getNodeState(nodeId) {
    if (this._completedSet.has(nodeId)) return 'completed';
    if (nodeId === this.getCurrentNode()) return 'unlocked';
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

  /**
   * Marks the currentNode as completed and advances to the next node.
   *
   * Returns:
   *   prevNode      {string}       - the node we just completed
   *   nextNode      {string|null}  - the next node, or null if game complete
   *   regionChanged {boolean}      - true if next node's region differs from prev's
   *   newRegion     {string|null}  - new region name if regionChanged, else null
   *   isPlaneHop    {boolean}      - true if transition is 'fly' or island-based
   *   starEarned    {string|null}  - country/game id if a star was earned this step
   *   allDone       {boolean}      - true when path is fully exhausted
   */
  completeCurrentNode() {
    const prevIndex = this._currentIndex;
    const prevId = this._path[prevIndex];

    // Mark as completed.
    this._completedSet.add(prevId);

    const nextIndex = prevIndex + 1;
    const hasNext = nextIndex < this._path.length;
    const nextId = hasNext ? this._path[nextIndex] : null;

    // Advance current index only if there is a next node.
    if (hasNext) {
      this._currentIndex = nextIndex;
    }

    const allDone = !hasNext;

    // Region change: compare prev region to next region (if next exists).
    let regionChanged = false;
    let newRegion = null;
    if (nextId) {
      const prevRegion = this.getRegionForNode(prevId);
      const nextRegion = this.getRegionForNode(nextId);
      if (prevRegion !== nextRegion) {
        regionChanged = true;
        newRegion = nextRegion;
      }
    }

    // Plane hop detection.
    const isPlaneHop = nextId ? this._detectPlaneHop(prevId, nextId) : false;

    // Star logic.
    let starEarned = null;
    if (this._mode === 'world') {
      // Each completed country earns its own star immediately.
      starEarned = prevId;
      this._starsEarned.push(prevId);
    } else {
      // US mode: single USA star when all nodes are completed (path exhausted).
      if (allDone) {
        starEarned = 'USA';
        this._starsEarned = ['USA'];
      }
    }

    return {
      prevNode: prevId,
      nextNode: nextId,
      regionChanged,
      newRegion,
      isPlaneHop,
      starEarned,
      allDone,
    };
  }

  /** Returns array of completed node ids. */
  getCompletedNodes() {
    return Array.from(this._completedSet);
  }

  /** Returns array of country/game ids that have earned a star. */
  getStarsEarned() {
    return [...this._starsEarned];
  }

  /**
   * Produce a serializable save object.
   * @returns {{mode:string, currentNode:string, completedNodes:string[], starsEarned:string[]}}
   */
  toSaveObj() {
    return {
      mode: this._mode,
      currentNode: this.getCurrentNode(),
      completedNodes: this.getCompletedNodes(),
      starsEarned: this.getStarsEarned(),
    };
  }

  /**
   * Restore engine state from a save object.
   * @param {{mode:string, currentNode:string, completedNodes:string[], starsEarned:string[]}} saveObj
   */
  loadFromSave(saveObj) {
    if (!saveObj || typeof saveObj !== 'object') {
      throw new Error('WalkEngine.loadFromSave: saveObj must be an object.');
    }
    const { currentNode, completedNodes, starsEarned } = saveObj;

    // Find currentNode in path.
    const idx = this._path.indexOf(currentNode);
    if (idx === -1) {
      throw new Error(
        `WalkEngine.loadFromSave: currentNode "${currentNode}" not found in path.`
      );
    }

    this._currentIndex = idx;

    // Restore completed set.
    this._completedSet = new Set();
    if (Array.isArray(completedNodes)) {
      for (const id of completedNodes) {
        if (!this._nodes[id]) {
          throw new Error(
            `WalkEngine.loadFromSave: completedNode "${id}" not found in dataset.nodes.`
          );
        }
        this._completedSet.add(id);
      }
    }

    // Restore stars.
    this._starsEarned = Array.isArray(starsEarned) ? [...starsEarned] : [];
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
