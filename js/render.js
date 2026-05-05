/**
 * render.js - Renderer class for State Capitals Quest v2.
 *
 * Owns the visible game surface: paints dot indicators, animates the character
 * avatar, displays region banners, handles zoom transitions in world mode.
 *
 * Does NOT own quiz UI, mode picker, or game logic. Reads WalkEngine state and paints.
 * All animation methods return Promises so callers can await them.
 *
 * No external dependencies. Vanilla DOM + SVG only. ES module syntax.
 */

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const DOT_RADIUS_US = 8;
const DOT_RADIUS_WORLD = 4;

// ---------------------------------------------------------------------------
// ISO 3166-1 alpha-3 to alpha-2 mapping (world mode flag emoji support)
// ---------------------------------------------------------------------------

const ISO3_TO_ISO2 = {
  ISL: 'IS', GBR: 'GB', IRL: 'IE', NOR: 'NO', SWE: 'SE', FIN: 'FI',
  EST: 'EE', LVA: 'LV', LTU: 'LT', BLR: 'BY', POL: 'PL', DEU: 'DE',
  DNK: 'DK', NLD: 'NL', BEL: 'BE', LUX: 'LU', FRA: 'FR', CHE: 'CH',
  AUT: 'AT', LIE: 'LI', CZE: 'CZ', SVK: 'SK', HUN: 'HU', SVN: 'SI',
  HRV: 'HR', BIH: 'BA', SRB: 'RS', XKX: 'XK', MNE: 'ME', ALB: 'AL',
  MKD: 'MK', GRC: 'GR', BGR: 'BG', ROU: 'RO', MDA: 'MD', UKR: 'UA',
  RUS: 'RU', GEO: 'GE', ARM: 'AM', AZE: 'AZ', TUR: 'TR', CYP: 'CY',
  MLT: 'MT', ITA: 'IT', SMR: 'SM', VAT: 'VA', MCO: 'MC', AND: 'AD',
  ESP: 'ES', PRT: 'PT', MAR: 'MA', DZA: 'DZ', TUN: 'TN', LBY: 'LY',
  EGY: 'EG', SDN: 'SD', SSD: 'SS', ERI: 'ER', ETH: 'ET', DJI: 'DJ',
  SOM: 'SO', KEN: 'KE', UGA: 'UG', RWA: 'RW', BDI: 'BI', TZA: 'TZ',
  MOZ: 'MZ', MWI: 'MW', ZMB: 'ZM', ZWE: 'ZW', BWA: 'BW', NAM: 'NA',
  ZAF: 'ZA', LSO: 'LS', SWZ: 'SZ', AGO: 'AO', COD: 'CD', COG: 'CG',
  GAB: 'GA', GNQ: 'GQ', CMR: 'CM', CAF: 'CF', TCD: 'TD', NER: 'NE',
  NGA: 'NG', BEN: 'BJ', TGO: 'TG', GHA: 'GH', CIV: 'CI', LBR: 'LR',
  SLE: 'SL', GIN: 'GN', GNB: 'GW', SEN: 'SN', GMB: 'GM', MLI: 'ML',
  BFA: 'BF', MRT: 'MR', ESH: 'EH', CPV: 'CV', STP: 'ST', COM: 'KM',
  MDG: 'MG', MUS: 'MU', SYC: 'SC', JOR: 'JO', ISR: 'IL', PSE: 'PS',
  LBN: 'LB', SYR: 'SY', IRQ: 'IQ', KWT: 'KW', SAU: 'SA', YEM: 'YE',
  OMN: 'OM', ARE: 'AE', QAT: 'QA', BHR: 'BH', IRN: 'IR', AFG: 'AF',
  PAK: 'PK', IND: 'IN', NPL: 'NP', BTN: 'BT', BGD: 'BD', LKA: 'LK',
  MDV: 'MV', KAZ: 'KZ', TKM: 'TM', UZB: 'UZ', KGZ: 'KG', TJK: 'TJ',
  CHN: 'CN', MNG: 'MN', PRK: 'KP', KOR: 'KR', JPN: 'JP', TWN: 'TW',
  PHL: 'PH', VNM: 'VN', LAO: 'LA', KHM: 'KH', THA: 'TH', MMR: 'MM',
  MYS: 'MY', BRN: 'BN', SGP: 'SG', IDN: 'ID', TLS: 'TL', PNG: 'PG',
  AUS: 'AU', NZL: 'NZ', SLB: 'SB', VUT: 'VU', FJI: 'FJ', WSM: 'WS',
  TON: 'TO', KIR: 'KI', TUV: 'TV', NRU: 'NR', MHL: 'MH', FSM: 'FM',
  PLW: 'PW', ARG: 'AR', CHL: 'CL', URY: 'UY', PRY: 'PY', BOL: 'BO',
  BRA: 'BR', PER: 'PE', ECU: 'EC', COL: 'CO', VEN: 'VE', GUY: 'GY',
  SUR: 'SR', PAN: 'PA', CRI: 'CR', NIC: 'NI', HND: 'HN', SLV: 'SV',
  GTM: 'GT', BLZ: 'BZ', MEX: 'MX', USA: 'US', CAN: 'CA', CUB: 'CU',
  JAM: 'JM', HTI: 'HT', DOM: 'DO', BHS: 'BS', TTO: 'TT', BRB: 'BB',
  LCA: 'LC', VCT: 'VC', GRD: 'GD', ATG: 'AG', DMA: 'DM', KNA: 'KN',
};

/**
 * Returns a flag emoji string for an ISO 3166-1 alpha-2 code.
 * Returns '' for unknown or invalid codes.
 * @param {string} iso2
 * @returns {string}
 */
function flagEmoji(iso2) {
  if (!iso2 || iso2.length !== 2) return '';
  return iso2.toUpperCase().replace(/./g, c =>
    String.fromCodePoint(0x1F1A5 + c.charCodeAt(0))
  );
}

/**
 * Returns flag emoji for an ISO3 country code, or '' if not mapped.
 * @param {string} iso3
 * @returns {string}
 */
function flagEmojiForIso3(iso3) {
  const iso2 = ISO3_TO_ISO2[iso3];
  return iso2 ? flagEmoji(iso2) : '';
}

// New dot color scheme.
const COLOR_LOCKED      = '#9ca3af'; // gray: locked (sequential only)
const COLOR_AVAILABLE   = '#93c5fd'; // pale blue: available/not yet attempted
const COLOR_PASSED      = '#22c55e'; // green: answered correctly
const COLOR_FAILED      = '#ef4444'; // red: answered incorrectly

// Text label thresholds (in SVG viewBox units).
const US_INLINE_THRESHOLD    = 60;   // bbox.width >= this -> label inside state
const WORLD_INLINE_THRESHOLD = 30;   // min(bbox.w, bbox.h) >= this -> label inside

// (Leader-line columns are now rendered as HTML elements over the map, not SVG.)

const WALK_DURATION_MS = 600;
const FLY_DURATION_MS  = 1200;
const BANNER_HOLD_MS   = 1500;
const BANNER_SLIDE_MS  = 400;
const STAR_HOLD_MS     = 2500;
const ZOOM_DURATION_MS = 800;
const TOAST_RIGHT_MS   = 800;
const TOAST_WRONG_MS   = 1500;
const TOAST_SLIDE_MS   = 250;

// Inline plane SVG path (small silhouette).
const PLANE_PATH_D = 'M0,-8 L5,4 L1,2 L0,8 L-1,2 L-5,4 Z';

// ---------------------------------------------------------------------------
// Timeout safety net for animation Promises
// ---------------------------------------------------------------------------

function withTimeout(promise, ms, label) {
  return new Promise((resolve) => {
    let resolved = false;
    const timer = setTimeout(() => {
      if (!resolved) {
        resolved = true;
        console.warn(`[Renderer] Timeout (${ms}ms) waiting for ${label}; force-resolving.`);
        resolve();
      }
    }, ms);
    promise.then(() => {
      if (!resolved) {
        resolved = true;
        clearTimeout(timer);
        resolve();
      }
    }).catch((err) => {
      if (!resolved) {
        resolved = true;
        clearTimeout(timer);
        console.warn(`[Renderer] ${label} rejected:`, err);
        resolve();
      }
    });
  });
}

// ---------------------------------------------------------------------------
// Easing helpers
// ---------------------------------------------------------------------------

function easeOutQuad(t)  { return 1 - (1 - t) * (1 - t); }
function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
function lerp(a, b, t)   { return a + (b - a) * t; }

// ---------------------------------------------------------------------------
// SVG namespace helper
// ---------------------------------------------------------------------------

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, v);
  }
  return el;
}

// ---------------------------------------------------------------------------
// Parse/format viewBox
// ---------------------------------------------------------------------------

function parseViewBox(str) {
  const parts = str.trim().split(/[\s,]+/).map(Number);
  return { minX: parts[0], minY: parts[1], width: parts[2], height: parts[3] };
}

function formatViewBox(vb) {
  return `${vb.minX} ${vb.minY} ${vb.width} ${vb.height}`;
}

// ---------------------------------------------------------------------------
// Renderer class
// ---------------------------------------------------------------------------

export class Renderer {
  /**
   * @param {object} options
   * @param {SVGSVGElement} options.svgElement - The inline SVG element in the DOM.
   * @param {SVGImageElement} options.characterImg - An <image> inside the SVG for the character.
   * @param {object} options.dataset - Parsed us.json or world.json.
   * @param {WalkEngine} options.walkEngine - The WalkEngine instance.
   * @param {Function} [options.onNodeClick] - Called with (nodeId) when a clickable dot is clicked.
   */
  constructor({ svgElement, characterImg, dataset, walkEngine, onNodeClick }) {
    if (!svgElement) throw new Error('Renderer: svgElement is required.');
    if (!characterImg) throw new Error('Renderer: characterImg is required.');
    if (!dataset) throw new Error('Renderer: dataset is required.');
    if (!walkEngine) throw new Error('Renderer: walkEngine is required.');

    this._svg = svgElement;
    this._characterImg = characterImg;
    this._dataset = dataset;
    this._engine = walkEngine;
    this._mode = dataset.mode === 'us' ? 'us' : 'world';
    this._onNodeClick = onNodeClick || null;

    // Store the native viewBox unchanged (no extension needed: labels are HTML).
    this._originalViewBox = parseViewBox(svgElement.getAttribute('viewBox') || '0 0 960 600');

    // Dot radius depends on mode.
    this._dotRadius = this._mode === 'us' ? DOT_RADIUS_US : DOT_RADIUS_WORLD;

    // Build centroid + bbox maps. Must be called after SVG is mounted in DOM.
    this._centroidById = {};
    this._bboxById = {};
    this._buildCentroids();

    // Create dot layer, text layer, and character layer inside the SVG.
    this._dotLayer  = svgEl('g', { class: 'dot-layer' });
    this._textLayer = svgEl('g', { class: 'text-layer' });
    this._charLayer = svgEl('g', { class: 'character-layer' });

    // Append layers - dots first, text, then character on top.
    this._svg.appendChild(this._dotLayer);
    this._svg.appendChild(this._textLayer);
    this._svg.appendChild(this._charLayer);

    // Create HTML label overlay as a sibling of the SVG inside #map-container.
    // This floats over the right side of the map without affecting the SVG viewBox.
    this._labelOverlay = document.createElement('div');
    this._labelOverlay.className = 'label-overlay';
    const mapContainer = svgElement.parentElement;
    if (mapContainer) {
      mapContainer.appendChild(this._labelOverlay);
    }

    // Move characterImg into the character layer so it renders on top.
    if (characterImg.parentNode !== this._charLayer) {
      this._charLayer.appendChild(characterImg);
    }

    // Avatar name (default: boy).
    this._avatarName = 'boy';

    // Bind resize handler so label positions stay accurate.
    this._onResize = () => this.paintNodeStates();
    window.addEventListener('resize', this._onResize);

    // Zoom animation tracking.
    this._currentViewBox = { ...this._originalViewBox };
    this._zoomAnimId = null;
    this._zoomResolve = null; // resolve callback for the current _animateViewBox Promise

    // Character size in SVG units; scaled to viewBox at all zoom levels.
    this._charSize = 32;
    this._applyCharSize();
  }

  // ---------------------------------------------------------------------------
  // Centroid computation
  // ---------------------------------------------------------------------------

  _buildCentroids() {
    const nodes = this._dataset.nodes;
    for (const nodeId of Object.keys(nodes)) {
      const pathId = this._getPathId(nodeId);
      const pathEl = this._svg.querySelector(`#${CSS.escape(pathId)}`);
      if (!pathEl) {
        console.warn(`Renderer: no SVG path found for id="${pathId}" (node=${nodeId})`);
        continue;
      }
      try {
        const bbox = pathEl.getBBox();
        this._bboxById[nodeId] = bbox;
        this._centroidById[nodeId] = {
          cx: bbox.x + bbox.width / 2,
          cy: bbox.y + bbox.height / 2,
        };
      } catch (e) {
        console.warn(`Renderer: getBBox() failed for "${pathId}":`, e);
      }
    }
  }

  /** Returns the SVG path id for a node. */
  _getPathId(nodeId) {
    if (this._mode === 'us') {
      return `state-${nodeId}`;
    }
    // World mode: use iso3 field.
    const node = this._dataset.nodes[nodeId];
    const iso3 = (node && node.iso3) ? node.iso3 : nodeId;
    return `country-${iso3}`;
  }

  /** Returns centroid or null. Logs warning if missing. */
  _getCentroid(nodeId) {
    const c = this._centroidById[nodeId];
    if (!c) {
      console.warn(`Renderer: no centroid for node "${nodeId}"`);
    }
    return c || null;
  }

  /** Returns bbox or null. */
  _getBbox(nodeId) {
    return this._bboxById[nodeId] || null;
  }

  // ---------------------------------------------------------------------------
  // Color helpers
  // ---------------------------------------------------------------------------

  _dotColorForState(state) {
    switch (state) {
      case 'passed':    return COLOR_PASSED;
      case 'failed':    return COLOR_FAILED;
      case 'available': return COLOR_AVAILABLE;
      default:          return COLOR_LOCKED;   // 'locked'
    }
  }

  // ---------------------------------------------------------------------------
  // Avatar
  // ---------------------------------------------------------------------------

  /**
   * Updates the character image href.
   * @param {'boy'|'girl'|'dog'|'robot'} name
   */
  setCharacterAvatar(name) {
    this._avatarName = name;
    const href = `assets/characters/${name}.svg`;
    this._characterImg.setAttribute('href', href);
    this._applyCharSize();
  }

  // ---------------------------------------------------------------------------
  // Character size helpers
  // ---------------------------------------------------------------------------

  /**
   * Computes character size based on the current viewBox diagonal.
   * Target: ~5% of diagonal, clamped to [2, 32] SVG units.
   * At full world zoom (~960x600) this yields ~55 units clamped to 32 (normal).
   * At Iceland zoom (~30x30) this yields ~2 units clamped to 2 (tiny but visible).
   */
  _computeCharSize() {
    const vbW = this._currentViewBox.width;
    const vbH = this._currentViewBox.height;
    const diagonal = Math.sqrt(vbW * vbW + vbH * vbH);
    const target = diagonal * 0.05;
    return Math.max(2, Math.min(32, target));
  }

  /**
   * Recomputes character size from the current viewBox and applies it to the
   * character image element. Also re-places the character at its current node
   * so it stays centered after a zoom change.
   */
  _applyCharSize() {
    const size = this._computeCharSize();
    this._charSize = size;
    this._characterImg.setAttribute('width', String(size));
    this._characterImg.setAttribute('height', String(size));
    // Re-center on current node if engine is available.
    if (this._engine) {
      const currentNode = this._engine.getCurrentNode();
      if (currentNode) this._placeCharacterAt(currentNode);
    }
  }

  // ---------------------------------------------------------------------------
  // paintNodeStates
  // ---------------------------------------------------------------------------

  /**
   * Reads walkEngine state for every node and paints dots, chain decorations,
   * click handlers, and capital text labels. Also places the character at
   * the currentNode's centroid.
   */
  paintNodeStates() {
    // Clear dot layer, text layer, and HTML label overlay.
    while (this._dotLayer.firstChild)  this._dotLayer.removeChild(this._dotLayer.firstChild);
    while (this._textLayer.firstChild) this._textLayer.removeChild(this._textLayer.firstChild);
    if (this._labelOverlay) {
      while (this._labelOverlay.firstChild) this._labelOverlay.removeChild(this._labelOverlay.firstChild);
    }

    const nodes = this._dataset.nodes;
    const currentNode = this._engine.getCurrentNode();
    const adventure = this._engine.getAdventure();

    // Collect small-state labels for the HTML leader column.
    const leaderItems = []; // { nodeId, cx, cy, nodeData }

    for (const nodeId of Object.keys(nodes)) {
      const centroid = this._getCentroid(nodeId);
      if (!centroid) continue;

      const state = this._engine.getNodeState(nodeId);
      const { cx, cy } = centroid;

      // Determine clickability.
      // Sequential: passed or failed nodes are clickable (revisit); available = current frontier.
      // Free: all available/passed/failed are clickable.
      const isCurrentFrontier = nodeId === currentNode;
      let clickable = false;
      if (adventure === 'free') {
        clickable = state !== 'locked';
      } else {
        // Sequential: passed and failed are revisitable; available frontier is handled by normal quiz flow.
        clickable = state === 'passed' || state === 'failed';
      }

      // Draw the dot.
      const r = this._dotRadius;
      const fillColor = this._dotColorForState(state);

      const circle = svgEl('circle', {
        id: `dot-${nodeId}`,
        class: `dot${clickable ? ' clickable' : ''}`,
        cx: String(cx),
        cy: String(cy),
        r: String(r),
        fill: fillColor,
        stroke: '#fff',
        'stroke-width': '0.8',
      });

      if (clickable && this._onNodeClick) {
        circle.addEventListener('click', () => this._onNodeClick(nodeId));
      }

      this._dotLayer.appendChild(circle);

      // Chain decoration for locked nodes.
      if (state === 'locked') {
        const chainGroup = this._buildChainIcon(cx, cy + r + 4, r * 1.2);
        chainGroup.setAttribute('id', `chain-${nodeId}`);
        chainGroup.setAttribute('class', 'chain-decoration');
        this._dotLayer.appendChild(chainGroup);
      }

      // Capital text labels for passed nodes.
      if (state === 'passed') {
        const nodeData = this._engine.getNodeData(nodeId);
        if (nodeData) {
          const bbox = this._getBbox(nodeId);
          const isInline = this._shouldRenderInline(bbox);

          if (this._mode === 'world') {
            // World mode: all labels are HTML overlays with flag + name + capital.
            // Use screen bbox to determine inline vs leader column.
            this._renderWorldHtmlLabel(nodeId, nodeData, bbox);
          } else {
            // US mode: keep SVG inline / leader-column approach.
            if (isInline) {
              this._renderInlineLabel(nodeId, cx, cy, nodeData, r);
            } else {
              leaderItems.push({ nodeId, cx, cy, nodeData });
            }
          }
        }
      }
    }

    // Render leader-line column for small US states.
    if (leaderItems.length > 0) {
      this._renderLeaderColumn(leaderItems);
    }

    // Place character at current node.
    this._placeCharacterAt(currentNode);
  }

  /**
   * Returns true if a state/country's bbox is large enough for an inline label.
   * @param {DOMRect|null} bbox
   * @returns {boolean}
   */
  _shouldRenderInline(bbox) {
    if (!bbox) return false;
    if (this._mode === 'us') {
      return bbox.width >= US_INLINE_THRESHOLD;
    }
    return Math.min(bbox.width, bbox.height) >= WORLD_INLINE_THRESHOLD;
  }

  /**
   * Render state name + capital inline, below the dot.
   * @param {string} nodeId
   * @param {number} cx
   * @param {number} cy
   * @param {object} nodeData
   * @param {number} r dot radius
   */
  _renderInlineLabel(nodeId, cx, cy, nodeData, r) {
    const nameText = svgEl('text', {
      x: String(cx),
      y: String(cy + r + 12),
      class: 'state-name',
      'text-anchor': 'middle',
    });
    nameText.textContent = nodeData.name;

    const capText = svgEl('text', {
      x: String(cx),
      y: String(cy + r + 22),
      class: 'state-capital',
      'text-anchor': 'middle',
    });
    capText.textContent = nodeData.capital;

    this._textLayer.appendChild(nameText);
    this._textLayer.appendChild(capText);
  }

  /**
   * Render a column of leader labels for small US states as HTML divs
   * positioned over the right portion of the map container.
   * @param {Array<{nodeId, cx, cy, nodeData}>} items
   */
  _renderLeaderColumn(items) {
    if (!this._labelOverlay) return;
    for (const item of items) {
      const div = document.createElement('div');
      div.className = 'leader-label';
      div.textContent = `${item.nodeData.name}: ${item.nodeData.capital}`;
      this._labelOverlay.appendChild(div);
    }
  }

  /**
   * Render a world-mode label for a passed country as an absolutely-positioned
   * HTML div over the map container. The label shows flag + name + capital.
   * Uses getBoundingClientRect to place the label at the country's screen centroid.
   * Falls back to leader column style if the country is too small to label inline.
   * @param {string} nodeId
   * @param {object} nodeData
   * @param {DOMRect|null} svgBbox - SVG-space bbox of the country path
   */
  _renderWorldHtmlLabel(nodeId, nodeData, svgBbox) {
    if (!this._labelOverlay) return;

    const pathId = this._getPathId(nodeId);
    const pathEl = this._svg.querySelector(`#${CSS.escape(pathId)}`);
    if (!pathEl) return;

    const iso3 = (nodeData && nodeData.iso3) ? nodeData.iso3 : nodeId;
    const flag = flagEmojiForIso3(iso3);
    const labelText = flag
      ? `${flag} ${nodeData.name}: ${nodeData.capital}`
      : `${nodeData.name}: ${nodeData.capital}`;

    let screenRect;
    try {
      screenRect = pathEl.getBoundingClientRect();
    } catch (e) {
      return;
    }

    const containerRect = this._labelOverlay.getBoundingClientRect
      ? this._labelOverlay.getBoundingClientRect()
      : null;
    if (!containerRect) return;

    const screenW = screenRect.width;
    const screenH = screenRect.height;

    // If the country is very small on screen, use a compact stacked-column label
    // at the top-right of the overlay so it doesn't overlap the map noise.
    if (screenW < 30 || screenH < 30) {
      const div = document.createElement('div');
      div.className = 'leader-label';
      div.textContent = labelText;
      this._labelOverlay.appendChild(div);
      return;
    }

    // Compute centroid in overlay-relative coordinates.
    const cx = screenRect.left + screenW / 2 - containerRect.left;
    const cy = screenRect.top + screenH / 2 - containerRect.top;

    const div = document.createElement('div');
    div.className = 'map-label';
    div.style.left = `${cx}px`;
    div.style.top = `${cy + 16}px`;
    div.innerHTML = `<span class="flag">${flag}</span><span class="name">${nodeData.name}</span>: <span class="capital">${nodeData.capital}</span>`;
    this._labelOverlay.appendChild(div);
  }

  /**
   * Builds a simple lock+chain SVG group centered at (cx, cy).
   */
  _buildChainIcon(cx, cy, size) {
    const s = size * 0.8;
    const group = svgEl('g', {
      transform: `translate(${cx},${cy})`,
      class: 'chain-decoration',
    });

    // Lock body.
    const body = svgEl('rect', {
      x: String(-s / 2),
      y: String(-s / 3),
      width: String(s),
      height: String(s * 0.7),
      rx: String(s * 0.15),
      fill: '#6b7280',
      opacity: '0.85',
    });

    // Lock shackle (arc).
    const shackle = svgEl('path', {
      d: `M${-s * 0.25},${-s * 0.33} a${s * 0.25},${s * 0.35} 0 0,1 ${s * 0.5},0`,
      fill: 'none',
      stroke: '#6b7280',
      'stroke-width': String(s * 0.18),
      opacity: '0.85',
    });

    group.appendChild(shackle);
    group.appendChild(body);
    return group;
  }

  // ---------------------------------------------------------------------------
  // Highlight helpers
  // ---------------------------------------------------------------------------

  /**
   * Adds a pulsing yellow stroke to the map path for nodeId.
   * @param {string} nodeId
   */
  highlightNode(nodeId) {
    const pathId = this._getPathId(nodeId);
    const pathEl = this._svg.querySelector(`#${CSS.escape(pathId)}`);
    if (!pathEl) {
      console.warn(`Renderer.highlightNode: no path for "${pathId}"`);
      return;
    }
    pathEl.classList.add('path-highlight');
  }

  /**
   * Removes highlight from a node's map path.
   * @param {string} nodeId
   */
  unhighlightNode(nodeId) {
    const pathId = this._getPathId(nodeId);
    const pathEl = this._svg.querySelector(`#${CSS.escape(pathId)}`);
    if (!pathEl) return;
    pathEl.classList.remove('path-highlight');
  }

  // ---------------------------------------------------------------------------
  // Character placement
  // ---------------------------------------------------------------------------

  /**
   * Positions the character image centered at the node's centroid.
   * @param {string} nodeId
   */
  _placeCharacterAt(nodeId) {
    const centroid = this._getCentroid(nodeId);
    if (!centroid) return;
    const { cx, cy } = centroid;
    const half = this._charSize / 2;
    this._characterImg.setAttribute('x', String(cx - half));
    this._characterImg.setAttribute('y', String(cy - half));
    this._characterImg.removeAttribute('transform');
  }

  // ---------------------------------------------------------------------------
  // walkCharacterTo
  // ---------------------------------------------------------------------------

  /**
   * Animates the character walking from fromId's centroid to toId's centroid.
   * @param {string} fromId
   * @param {string} toId
   * @returns {Promise<void>}
   */
  walkCharacterTo(fromId, toId) {
    return withTimeout(
      this._walkCharacterToImpl(fromId, toId),
      WALK_DURATION_MS * 2 + 500,
      `walkCharacterTo(${fromId}->${toId})`
    );
  }

  _walkCharacterToImpl(fromId, toId) {
    return new Promise((resolve) => {
      const from = this._getCentroid(fromId);
      const to   = this._getCentroid(toId);

      if (!from || !to) {
        this._placeCharacterAt(toId);
        return resolve();
      }

      const half = this._charSize / 2;
      const startX = from.cx - half;
      const startY = from.cy - half;
      const endX   = to.cx - half;
      const endY   = to.cy - half;

      const startTime = performance.now();
      this._characterImg.classList.add('character-walking');

      const tick = (now) => {
        const elapsed = now - startTime;
        const t = Math.min(elapsed / WALK_DURATION_MS, 1);
        const eased = easeOutQuad(t);

        this._characterImg.setAttribute('x', String(lerp(startX, endX, eased)));
        this._characterImg.setAttribute('y', String(lerp(startY, endY, eased)));

        if (t < 1) {
          requestAnimationFrame(tick);
        } else {
          this._characterImg.classList.remove('character-walking');
          resolve();
        }
      };

      requestAnimationFrame(tick);
    });
  }

  // ---------------------------------------------------------------------------
  // flyCharacterTo
  // ---------------------------------------------------------------------------

  /**
   * Animates a plane hop from fromId to toId. Character fades out, plane travels
   * a curved bezier path, character fades back in.
   * @param {string} fromId
   * @param {string} toId
   * @returns {Promise<void>}
   */
  flyCharacterTo(fromId, toId) {
    return withTimeout(
      this._flyCharacterToImpl(fromId, toId),
      FLY_DURATION_MS * 2 + 500,
      `flyCharacterTo(${fromId}->${toId})`
    );
  }

  _flyCharacterToImpl(fromId, toId) {
    return new Promise((resolve) => {
      const from = this._getCentroid(fromId);
      const to   = this._getCentroid(toId);

      if (!from || !to) {
        this._placeCharacterAt(toId);
        return resolve();
      }

      this._characterImg.style.opacity = '0';

      const planeGroup = svgEl('g', { class: 'plane-sprite' });
      const planePath  = svgEl('path', {
        d: PLANE_PATH_D,
        fill: '#374151',
        stroke: '#6b7280',
        'stroke-width': '0.5',
      });
      planeGroup.appendChild(planePath);
      this._charLayer.appendChild(planeGroup);

      const midX = (from.cx + to.cx) / 2;
      const midY = (from.cy + to.cy) / 2;
      const dx   = to.cx - from.cx;
      const dy   = to.cy - from.cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const liftAmount = Math.max(30, dist * 0.3);
      const cpX  = midX;
      const cpY  = midY - liftAmount;

      const startTime  = performance.now();
      const flightStart = 150;
      const flightEnd   = FLY_DURATION_MS - 150;

      const tick = (now) => {
        const elapsed = now - startTime;
        const totalT  = Math.min(elapsed / FLY_DURATION_MS, 1);

        const flightT = Math.min(
          Math.max((elapsed - flightStart) / (flightEnd - flightStart), 0),
          1
        );
        const et = easeOutQuad(flightT);

        const bx = Math.pow(1 - et, 2) * from.cx + 2 * (1 - et) * et * cpX + Math.pow(et, 2) * to.cx;
        const by = Math.pow(1 - et, 2) * from.cy + 2 * (1 - et) * et * cpY + Math.pow(et, 2) * to.cy;

        const dtx = 2 * (1 - et) * (cpX - from.cx) + 2 * et * (to.cx - cpX);
        const dty = 2 * (1 - et) * (cpY - from.cy) + 2 * et * (to.cy - cpY);
        const angle = Math.atan2(dty, dtx) * (180 / Math.PI) + 90;

        planeGroup.setAttribute('transform', `translate(${bx},${by}) rotate(${angle})`);

        if (elapsed >= flightEnd) {
          const fadeT = Math.min((elapsed - flightEnd) / 150, 1);
          this._characterImg.style.opacity = String(fadeT);
        }

        if (totalT < 1) {
          requestAnimationFrame(tick);
        } else {
          this._charLayer.removeChild(planeGroup);
          this._characterImg.style.opacity = '1';
          this._placeCharacterAt(toId);
          resolve();
        }
      };

      requestAnimationFrame(tick);
    });
  }

  // ---------------------------------------------------------------------------
  // showBanner
  // ---------------------------------------------------------------------------

  /**
   * Shows a celebration banner overlay (slides in from top, holds, slides out).
   * @param {string} text
   * @returns {Promise<void>}
   */
  showBanner(text) {
    const totalMs = BANNER_HOLD_MS + BANNER_SLIDE_MS * 2;
    return withTimeout(
      this._showBannerImpl(text),
      totalMs * 2 + 500,
      `showBanner("${text}")`
    );
  }

  _showBannerImpl(text) {
    return new Promise((resolve) => {
      const banner = document.createElement('div');
      banner.className = 'banner';
      banner.textContent = text;
      document.body.appendChild(banner);

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          banner.classList.add('show');
        });
      });

      setTimeout(() => {
        banner.classList.remove('show');
        setTimeout(() => {
          if (banner.parentNode) banner.parentNode.removeChild(banner);
          resolve();
        }, BANNER_SLIDE_MS);
      }, BANNER_HOLD_MS + BANNER_SLIDE_MS);
    });
  }

  // ---------------------------------------------------------------------------
  // showToast
  // ---------------------------------------------------------------------------

  /**
   * Shows a lightweight top-center toast notification, then fades out.
   * Non-blocking visually: low z-index so the quiz panel can appear underneath.
   * @param {string} text - Message to display.
   * @param {'right'|'wrong'} type - Controls color tint.
   * @returns {Promise<void>} - Resolves when the toast is fully removed.
   */
  showToast(text, type) {
    const holdMs = type === 'wrong' ? TOAST_WRONG_MS : TOAST_RIGHT_MS;
    return new Promise((resolve) => {
      const toast = document.createElement('div');
      toast.className = `toast ${type === 'wrong' ? 'wrong' : 'right'}`;
      toast.textContent = text;
      document.body.appendChild(toast);

      // Trigger slide-in on next frame.
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          toast.classList.add('show');
        });
      });

      setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => {
          if (toast.parentNode) toast.parentNode.removeChild(toast);
          resolve();
        }, TOAST_SLIDE_MS);
      }, holdMs + TOAST_SLIDE_MS);
    });
  }

  // ---------------------------------------------------------------------------
  // showStarEarned
  // ---------------------------------------------------------------------------

  /**
   * Shows a large star-earned overlay.
   * @param {string} countryName
   * @returns {Promise<void>}
   */
  showStarEarned(countryName) {
    return withTimeout(
      this._showStarEarnedImpl(countryName),
      (STAR_HOLD_MS + 400) * 2 + 500,
      `showStarEarned("${countryName}")`
    );
  }

  _showStarEarnedImpl(countryName) {
    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.className = 'star-overlay';
      overlay.innerHTML = `<div class="star-overlay-inner">
        <div class="star-emoji">&#127775;</div>
        <div class="star-text">You earned a star for<br><strong>${countryName}</strong>!</div>
      </div>`;
      document.body.appendChild(overlay);

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          overlay.classList.add('show');
        });
      });

      setTimeout(() => {
        overlay.classList.remove('show');
        setTimeout(() => {
          if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
          resolve();
        }, 400);
      }, STAR_HOLD_MS);
    });
  }

  // ---------------------------------------------------------------------------
  // showHint / hideHint (persistent hint banner for Free Explorer mode)
  // ---------------------------------------------------------------------------

  /**
   * Shows the free-mode hint banner with the given text.
   * Stays visible until hideHint() is called (does not auto-dismiss).
   * @param {string} text
   */
  showHint(text) {
    const el = document.getElementById('free-mode-hint');
    if (!el) return;
    el.textContent = text;
    // Force a reflow so the transition fires even if element was already shown.
    el.classList.remove('show');
    // eslint-disable-next-line no-unused-expressions
    el.offsetHeight; // trigger reflow
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        el.classList.add('show');
      });
    });
  }

  /**
   * Hides the free-mode hint banner.
   */
  hideHint() {
    const el = document.getElementById('free-mode-hint');
    if (!el) return;
    el.classList.remove('show');
  }

  // ---------------------------------------------------------------------------
  // zoomToCountry / zoomOutToGlobe
  // ---------------------------------------------------------------------------

  /**
   * World mode: animates SVG viewBox to fit the country's bounding box.
   * No-op for US mode.
   * @param {string} countryId
   * @returns {Promise<void>}
   */
  zoomToCountry(countryId) {
    if (this._mode === 'us') return Promise.resolve();

    const pathId = this._getPathId(countryId);
    const pathEl = this._svg.querySelector(`#${CSS.escape(pathId)}`);
    if (!pathEl) {
      console.warn(`Renderer.zoomToCountry: no path for "${pathId}"`);
      return Promise.resolve();
    }

    let bbox;
    try {
      bbox = pathEl.getBBox();
    } catch (e) {
      console.warn(`Renderer.zoomToCountry: getBBox failed for "${pathId}":`, e);
      return Promise.resolve();
    }

    const padding = Math.max(bbox.width, bbox.height) * 0.1 + 5;
    let targetW = bbox.width + padding * 2;
    let targetH = bbox.height + padding * 2;

    const minSize = 30;
    if (targetW < minSize) targetW = minSize;
    if (targetH < minSize) targetH = minSize;

    const targetVB = {
      minX: bbox.x + bbox.width / 2 - targetW / 2,
      minY: bbox.y + bbox.height / 2 - targetH / 2,
      width: targetW,
      height: targetH,
    };

    return this._animateViewBox(targetVB, ZOOM_DURATION_MS);
  }

  /**
   * World mode: animates viewBox back to original full-world bounds.
   * No-op for US mode.
   * @returns {Promise<void>}
   */
  zoomOutToGlobe() {
    if (this._mode === 'us') return Promise.resolve();
    return this._animateViewBox(this._originalViewBox, ZOOM_DURATION_MS);
  }

  /**
   * Interpolates the SVG viewBox from current to target over durationMs.
   * @param {{minX, minY, width, height}} target
   * @param {number} durationMs
   * @returns {Promise<void>}
   */
  _animateViewBox(target, durationMs) {
    return withTimeout(
      this._animateViewBoxImpl(target, durationMs),
      durationMs * 2 + 500,
      `_animateViewBox`
    );
  }

  _animateViewBoxImpl(target, durationMs) {
    // Cancel any in-flight animation and resolve its promise immediately so
    // any awaiter is unblocked before we start the new animation.
    if (this._zoomAnimId) {
      cancelAnimationFrame(this._zoomAnimId);
      this._zoomAnimId = null;
    }
    if (this._zoomResolve) {
      const prevResolve = this._zoomResolve;
      this._zoomResolve = null;
      prevResolve(); // unblock the previous awaiter
    }

    return new Promise((resolve) => {
      this._zoomResolve = resolve;
      const from = { ...this._currentViewBox };
      const startTime = performance.now();

      const tick = (now) => {
        const elapsed = now - startTime;
        const t = Math.min(elapsed / durationMs, 1);
        const eased = easeOutCubic(t);

        const vb = {
          minX:   lerp(from.minX,   target.minX,   eased),
          minY:   lerp(from.minY,   target.minY,   eased),
          width:  lerp(from.width,  target.width,  eased),
          height: lerp(from.height, target.height, eased),
        };

        this._svg.setAttribute('viewBox', formatViewBox(vb));
        this._currentViewBox = vb;

        if (t < 1) {
          this._zoomAnimId = requestAnimationFrame(tick);
        } else {
          this._zoomAnimId = null;
          this._zoomResolve = null;
          // Rescale character to fit new viewBox.
          this._applyCharSize();
          resolve();
        }
      };

      this._zoomAnimId = requestAnimationFrame(tick);
    });
  }
}
