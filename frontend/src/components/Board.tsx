import { useEffect, useRef, useState } from 'react';
import type { GamePlayerState, GameState } from '../api';
import {
  CENTER_POSITION,
  RING_TILES,
  SECTION_LENGTH,
  SECTIONS,
  SPOKE_LENGTH,
  destinationLetter,
  spokePosition,
  tileInfo,
  tileName,
} from '../board';

/* Geometría: coordenadas SVG con el centro del tablero en (0, 0). */
const RIM_R = 312;
const OUTER_R = 300;
const INNER_R = 236;
const HUB_R = 56;
const SPOKE_WIDTH = 60;
/** Las casillas de quesito son más anchas, como las bocas de los pasillos. */
const WEDGE_ANGLE = 13.2;
const TILE_ANGLE = (360 / SECTIONS - WEDGE_ANGLE) / (SECTION_LENGTH - 1);
const FIRST_ANGLE = 30;
const CELL = (INNER_R - HUB_R) / SPOKE_LENGTH;
const STEP_MS = 230;

type Point = { x: number; y: number };

function polar(radius: number, angleDeg: number): Point {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: radius * Math.cos(rad), y: radius * Math.sin(rad) };
}

const xy = ({ x, y }: Point) => `${x.toFixed(2)} ${y.toFixed(2)}`;

type Tile = {
  position: number;
  /** Orientación desde el centro. */
  angle: number;
  /** Punto donde se apoyan el icono y las fichas. */
  anchor: Point;
  /** Borde donde se pone la letra de destino si la casilla está ocupada. */
  edge: Point;
  path: string;
  isSpoke: boolean;
};

function ringTile(position: number): Tile {
  const inSection = position % SECTION_LENGTH;
  const width = inSection === 0 ? WEDGE_ANGLE : TILE_ANGLE;
  const angle =
    FIRST_ANGLE +
    Math.floor(position / SECTION_LENGTH) * (360 / SECTIONS) +
    (inSection === 0 ? 0 : WEDGE_ANGLE / 2 + (inSection - 0.5) * TILE_ANGLE);
  const [a, b] = [angle - width / 2, angle + width / 2];
  return {
    position,
    angle,
    anchor: polar((OUTER_R + INNER_R) / 2, angle),
    edge: polar(OUTER_R + 2, angle),
    path: `M${xy(polar(OUTER_R, a))} A${OUTER_R} ${OUTER_R} 0 0 1 ${xy(polar(OUTER_R, b))}
      L${xy(polar(INNER_R, b))} A${INNER_R} ${INNER_R} 0 0 0 ${xy(polar(INNER_R, a))}Z`,
    isSpoke: false,
  };
}

function spokeTile(spoke: number, index: number): Tile {
  const angle = FIRST_ANGLE + spoke * (360 / SECTIONS);
  const outer = INNER_R - index * CELL;
  const at = (radius: number, side: number): Point => {
    const p = polar(radius, angle);
    const s = polar(side, angle + 90);
    return { x: p.x + s.x, y: p.y + s.y };
  };
  const half = SPOKE_WIDTH / 2;
  const middle = outer - CELL / 2;
  return {
    position: spokePosition(spoke, index),
    angle,
    anchor: at(middle, 0),
    edge: at(middle, half + 4),
    path: `M${xy(at(outer, -half))} L${xy(at(outer, half))} L${xy(at(outer - CELL, half))} L${xy(at(outer - CELL, -half))}Z`,
    isSpoke: true,
  };
}

const RING = Array.from({ length: RING_TILES }, (_, position) => ringTile(position));
const SPOKE_TILES = Array.from({ length: SECTIONS }, (_, spoke) =>
  Array.from({ length: SPOKE_LENGTH }, (_, index) => spokeTile(spoke, index)),
);
const HUB_POINTS = Array.from({ length: SECTIONS }, (_, i) => polar(HUB_R / Math.cos(Math.PI / 6), i * 60));
const HUB_TILE: Tile = {
  position: CENTER_POSITION,
  angle: 0,
  anchor: { x: 0, y: 0 },
  edge: { x: 0, y: -HUB_R },
  path: `M${HUB_POINTS.map(xy).join(' L')}Z`,
  isSpoke: false,
};
const TILE_BY_POSITION = new Map(
  [...RING, ...SPOKE_TILES.flat(), HUB_TILE].map((tile) => [tile.position, tile]),
);

const ICONS: Record<string, string> = {
  geography: 'M0 -10a10 10 0 1 0 .01 0M-10 0H10M0 -10Q-9 0 0 10Q9 0 0 -10M-8 -5H8M-8 5H8',
  history: 'M-10 -4L0 -10L10 -4ZM-8 -1V6M-3 -1V6M3 -1V6M8 -1V6M-10 9H10',
  arts_and_literature: 'M0 -6Q-5 -10 -10 -8V7Q-5 5 0 9Q5 5 10 7V-8Q5 -10 0 -6V9',
  science: 'M-4 -10H4M-2 -10V-3L-9 8Q-9 10 -6 10H6Q9 10 9 8L2 -3V-10M-5 3H5',
  sport_and_leisure: 'M-6 -9H6V-3Q6 4 0 5Q-6 4 -6 -3ZM-6 -7H-10Q-10 0 -5 0M6 -7H10Q10 0 5 0M0 5V9M-5 10H5',
  entertainment: 'M-4 6V-7L9 -10V3M-4 6a3 2 -20 1 1 -6 2a3 2 -20 1 1 6 -2M9 3a3 2 -20 1 1 -6 2a3 2 -20 1 1 6 -2',
};

/** Sector de un quesito de radio `r`, de `from` a `to` grados. */
function slice(r: number, from: number, to: number): string {
  return `M0 0 L${xy(polar(r, from))} A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${xy(polar(r, to))}Z`;
}

/** Reparte las fichas que comparten casilla para que se vean todas. */
function tokenLayout(tile: Tile, index: number, count: number): Point & { r: number } {
  if (tile.position === CENTER_POSITION) {
    const p = count === 1 ? { x: 0, y: 0 } : polar(29, (index * 360) / count);
    return { ...p, r: count === 1 ? 23 : count <= 3 ? 18 : 14 };
  }
  const isWedge = !tile.isSpoke && tile.position % SECTION_LENGTH === 0;
  if (count === 1) return { ...tile.anchor, r: isWedge ? 20 : tile.isSpoke ? 16.5 : 17.5 };

  // Rejilla orientada con la casilla: `across` recorre el ancho y `along` va hacia fuera.
  const columns = tile.isSpoke ? Math.min(3, count) : isWedge || count > 3 ? 2 : 1;
  const rows = Math.ceil(count / columns);
  const row = Math.floor(index / columns);
  const inRow = row === rows - 1 ? count - row * columns : columns;
  let r: number;
  if (tile.isSpoke) r = rows > 1 ? 9 : count === 2 ? 14 : 10;
  else if (isWedge) r = rows > 2 ? 10.3 : 13.5;
  else r = columns > 1 ? 9 : count === 2 ? 15 : 10.5;
  const across = ((index % columns) - (inRow - 1) / 2) * r * 2;
  const along = ((rows - 1) / 2 - row) * r * 2;
  const u = polar(across, tile.angle + 90);
  const v = polar(along, tile.angle);
  return { x: tile.anchor.x + u.x + v.x, y: tile.anchor.y + u.y + v.y, r };
}

/** Inicial del jugador, o dos letras si otro empieza igual. */
function tokenLabel(player: GamePlayerState, players: GamePlayerState[]): string {
  const initial = player.displayName.charAt(0).toUpperCase();
  const repeated = players.some(
    (p) => p.id !== player.id && p.displayName.charAt(0).toUpperCase() === initial,
  );
  return repeated ? initial + (player.displayName.charAt(1) || String(player.seatOrder + 1)) : initial;
}

/** Posición visible de cada ficha: avanza casilla a casilla hasta la real. */
function useWalkingPositions(state: GameState): Record<string, number> {
  const [shown, setShown] = useState<Record<string, number>>(() =>
    Object.fromEntries(state.players.map((p) => [p.id, p.boardPosition])),
  );
  const shownRef = useRef(shown);
  const lastRoll = useRef<{ playerId: string; paths: Map<number, number[]> } | null>(null);
  const turn = state.currentTurn;
  if (turn && turn.moveOptions.length > 0) {
    lastRoll.current = {
      playerId: turn.playerId,
      paths: new Map(turn.moveOptions.map((option) => [option.position, option.path])),
    };
  }
  const actual = state.players.map((p) => `${p.id}:${p.boardPosition}`).join();

  useEffect(() => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pending = new Map<string, number[]>();
    for (const player of state.players) {
      const current = shownRef.current[player.id];
      if (current === player.boardPosition) continue;
      const roll = lastRoll.current;
      const path =
        !reduceMotion && current !== undefined && roll?.playerId === player.id
          ? roll.paths.get(player.boardPosition)
          : undefined;
      pending.set(player.id, path ? path.slice(path.indexOf(current!) + 1) : [player.boardPosition]);
    }
    if (pending.size === 0) return;

    const advance = () => {
      const next = { ...shownRef.current };
      for (const [id, path] of pending) {
        next[id] = path.shift()!;
        if (path.length === 0) pending.delete(id);
      }
      shownRef.current = next;
      setShown(next);
      if (pending.size === 0) clearInterval(timer);
    };
    const timer = setInterval(advance, STEP_MS);
    advance();
    return () => clearInterval(timer);
    // Solo debe reaccionar a cambios de posición, no a cada estado recibido.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actual]);

  return shown;
}

type Props = {
  state: GameState;
  meUserId: string;
  compact?: boolean;
  /** Si se indica, los destinos se pueden pulsar en el propio tablero. */
  onSelect?: (position: number) => void;
};

export function Board({ state, meUserId, compact = false, onSelect }: Props) {
  const [zoomed, setZoomed] = useState(false);
  const shown = useWalkingPositions(state);
  const positionOf = (player: GamePlayerState) => shown[player.id] ?? player.boardPosition;

  const categories = state.config.categories;
  const destinations =
    state.phase === 'TURN_MOVE' ? (state.currentTurn?.moveOptions ?? []).map((o) => o.position) : [];
  const occupied = new Set(state.players.map(positionOf));
  const active = state.players.find((p) => p.id === state.currentTurnPlayerId);
  const me = state.players.find((p) => p.userId === meUserId);
  const activeTile = active && TILE_BY_POSITION.get(positionOf(active));

  // La ampliación se centra en la ficha propia; al elegir casilla se ve todo el tablero.
  const zoomTile = zoomed && me && destinations.length === 0 ? TILE_BY_POSITION.get(positionOf(me)) : null;
  const viewBox = zoomTile
    ? `${zoomTile.anchor.x * 0.9 - 130} ${zoomTile.anchor.y * 0.9 - 130} 260 260`
    : '-320 -320 640 640';

  const renderTile = (tile: Tile) => {
    const { kind, categoryIndex } = tileInfo(tile.position, categories.length);
    const color = categories[categoryIndex]?.color;
    const place = `translate(${tile.anchor.x} ${tile.anchor.y}) rotate(${tile.angle})`;
    return (
      <g key={tile.position}>
        <title>{tileName(tile.position, categories)}</title>
        <path d={tile.path} fill={color ?? '#fff3d6'} stroke="#0b2733" strokeWidth="2.5" />
        {kind === 'wedge' && (
          <g transform={place}>
            <path d="M0 27L-24 -15Q0 -29 24 -15Z" fill="#fff8e6" stroke="#0b2733" strokeWidth="2" strokeLinejoin="round" />
            <path
              transform={`translate(0 -6) rotate(${-tile.angle}) scale(0.95)`}
              d={ICONS[categories[categoryIndex].id]}
              stroke={color}
              fill="none"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}
        {kind === 'roll' && (
          <g transform={place}>
            <rect x="-11" y="-11" width="22" height="22" rx="5" fill="#0b2733" />
            {[[-5, -5], [5, -5], [0, 0], [-5, 5], [5, 5]].map(([x, y]) => (
              <circle key={`${x},${y}`} cx={x} cy={y} r="2.3" fill="#fff3d6" />
            ))}
          </g>
        )}
      </g>
    );
  };

  return (
    <div className={`board-wrap ${compact ? 'board-compact' : ''}`}>
      <svg viewBox={viewBox} className={`board-svg ${zoomTile ? 'is-zoomed' : ''}`} role="img" aria-label="Tablero de Trivial" fontFamily="inherit">
        <circle r={RIM_R} fill="#0b2733" stroke="#d7ab69" strokeWidth="5" />

        {/* Un sector por jugador, con sus quesitos. */}
        {state.players.map((player) => {
          const { x, y } = polar(158, player.seatOrder * 60);
          const isActive = player.id === active?.id;
          const angle = 360 / categories.length;
          const name =
            player.displayName.length > 11 ? `${player.displayName.slice(0, 10)}…` : player.displayName;
          return (
            <g key={player.id} transform={`translate(${x} ${y})`} opacity={player.isConnected ? 1 : 0.5}>
              <title>{`Quesitos de ${player.displayName}`}</title>
              <circle cy="-8" r="31" fill={player.color} stroke={isActive ? '#ffd84d' : '#fff'} strokeWidth={isActive ? 5 : 2.5} />
              {categories.map((category, i) => (
                <path
                  key={category.id}
                  transform="translate(0 -8)"
                  d={slice(25, i * angle, (i + 1) * angle)}
                  fill={(player.wedgesMask >> i) & 1 ? category.color : '#12313e'}
                  stroke="#fff"
                  strokeWidth="1.6"
                />
              ))}
              <text y="40" textAnchor="middle" fontSize="14" fontWeight="800" fill={isActive ? '#ffd84d' : '#fff'}>
                {name}
              </text>
            </g>
          );
        })}

        {SPOKE_TILES.flat().map(renderTile)}
        {RING.map(renderTile)}

        <path d={HUB_TILE.path} fill="#12313e" stroke="#fff3d6" strokeWidth="3" />
        <circle r="42" fill="none" stroke="#d7ab69" strokeWidth="2" />
        {!occupied.has(CENTER_POSITION) && (
          <text y="15" textAnchor="middle" fontSize="44" fontWeight="800" fill="#ffe1aa">
            {state.phase === 'TURN_MOVE' ? state.currentTurn?.diceValue : '\u2605'}
          </text>
        )}

        {activeTile && destinations.length === 0 && (
          <path d={activeTile.path} fill="none" stroke="#ffd84d" strokeWidth="6" strokeLinejoin="round" />
        )}

        {destinations.map((position, index) => {
          const tile = TILE_BY_POSITION.get(position)!;
          const busy = occupied.has(position);
          const badge = busy ? tile.edge : tile.anchor;
          const label = `${destinationLetter(index)}: ${tileName(position, categories)}`;
          return (
            <g
              key={position}
              className={`board-destination ${onSelect ? 'is-clickable' : ''}`}
              {...(onSelect && {
                role: 'button',
                tabIndex: 0,
                'aria-label': `Mover a ${label}`,
                onClick: () => onSelect(position),
                onKeyDown: (event: { key: string }) => {
                  if (event.key === 'Enter') onSelect(position);
                },
              })}
            >
              <path d={tile.path} fill="transparent" stroke="#ffd84d" strokeWidth="7" strokeLinejoin="round" />
              <circle cx={badge.x} cy={badge.y} r={busy ? 13 : tile.isSpoke ? 16 : 19} fill="#ffd84d" stroke="#0b2733" strokeWidth="2.5" />
              <text x={badge.x} y={badge.y + (busy ? 5.5 : 6.5)} textAnchor="middle" fontSize={busy ? 15 : 18} fontWeight="900" fill="#0b2733">
                {destinationLetter(index)}
              </text>
            </g>
          );
        })}

        {[...state.players]
          .sort((a, b) => Number(a.id === active?.id) - Number(b.id === active?.id))
          .map((player) => {
            const position = positionOf(player);
            const sharing = state.players.filter((p) => positionOf(p) === position);
            const tile = TILE_BY_POSITION.get(position)!;
            const { x, y, r } = tokenLayout(tile, sharing.indexOf(player), sharing.length);
            const label = tokenLabel(player, state.players);
            return (
              <g key={player.id} className="board-token" style={{ transform: `translate(${x}px, ${y}px)` }}>
                <title>
                  {`${player.displayName}: ${tileName(position, categories)}`}
                </title>
                {player.id === active?.id && <circle className="board-token-halo" r={r + 3} fill="#ffd84d" />}
                <circle r={r} fill="#0b2733" />
                <circle r={r - 1.5} fill="#fff" />
                <circle r={r - 4} fill={player.color} />
                <text
                  y={r * 0.36}
                  textAnchor="middle"
                  fontSize={r * (label.length > 1 ? 0.8 : 1.05)}
                  fontWeight="900"
                  fill="#fff"
                  stroke="#0b2733"
                  strokeWidth="2"
                  paintOrder="stroke"
                >
                  {label}
                </text>
              </g>
            );
          })}
      </svg>

      {compact && me && (
        <button className="btn btn-secondary board-zoom" type="button" onClick={() => setZoomed(!zoomed)}>
          {zoomed ? 'Ver todo el tablero' : 'Ampliar mi ficha'}
        </button>
      )}
      <div className="board-legend">
        {categories.map((c) => (
          <span key={c.id} className="legend-item">
            <span className="legend-dot" style={{ background: c.color }} />
            {c.label}
          </span>
        ))}
        <span className="legend-item">🎲 Vuelve a tirar</span>
      </div>
    </div>
  );
}
