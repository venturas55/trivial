import type { GameState, GamePlayerState } from '../api';

const SIZE = 600;
const CENTER = SIZE / 2;
const OUTER_R = 282;
const INNER_R = 233;
const HUB_R = 51;
const TILES = 36;
const SPOKE_BASE = 37;
const SPOKE_LENGTH = 5;
const CENTER_POSITION = 36;
const SPOKE_ENTRIES = [0, 6, 12, 18, 24, 30];

function polar(radius: number, angleDeg: number): { x: number; y: number } {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: CENTER + radius * Math.cos(rad), y: CENTER + radius * Math.sin(rad) };
}

const STEP = 360 / TILES;
const CELL = (INNER_R - HUB_R) / SPOKE_LENGTH;
const SPOKES = SPOKE_ENTRIES.map((entry, spoke) => ({
  angle: entry * STEP + 30,
  positions: Array.from({ length: SPOKE_LENGTH }, (_, i) =>
    SPOKE_BASE + (i < 2 ? spoke * 2 + i : i * SPOKE_ENTRIES.length + spoke)),
}));

function tilePath(index: number) {
  const angle = index * STEP + 30;
  const a = polar(OUTER_R, angle - STEP / 2);
  const b = polar(OUTER_R, angle + STEP / 2);
  const c = polar(INNER_R, angle + STEP / 2);
  const d = polar(INNER_R, angle - STEP / 2);
  return `M${a.x} ${a.y} A${OUTER_R} ${OUTER_R} 0 0 1 ${b.x} ${b.y}
    L${c.x} ${c.y} A${INNER_R} ${INNER_R} 0 0 0 ${d.x} ${d.y}Z`;
}

const ICONS: Record<string, string> = {
  geography: 'M0 -10a10 10 0 1 0 .01 0M-10 0H10M0 -10Q-9 0 0 10Q9 0 0 -10M-8 -5H8M-8 5H8',
  history: 'M-10 -4L0 -10L10 -4ZM-8 -1V6M-3 -1V6M3 -1V6M8 -1V6M-10 9H10',
  arts_and_literature: 'M0 -6Q-5 -10 -10 -8V7Q-5 5 0 9Q5 5 10 7V-8Q5 -10 0 -6V9',
  science: 'M-4 -10H4M-2 -10V-3L-9 8Q-9 10 -6 10H6Q9 10 9 8L2 -3V-10M-5 3H5',
  sport_and_leisure: 'M-6 -9H6V-3Q6 4 0 5Q-6 4 -6 -3ZM-6 -7H-10Q-10 0 -5 0M6 -7H10Q10 0 5 0M0 5V9M-5 10H5',
  entertainment: 'M-4 6V-7L9 -10V3M-4 6a3 2 -20 1 1 -6 2a3 2 -20 1 1 6 -2M9 3a3 2 -20 1 1 -6 2a3 2 -20 1 1 6 -2',
};

function Emblem({ id, position }: { id: string; position: number }) {
  const { x, y } = tileCenter(position);
  return <path transform={`translate(${x} ${y})`} d={ICONS[id]} stroke="#101c24" fill="none"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />;
}

function buildBoardTiles(categoryIds: string[]) {
  const n = categoryIds.length;
  return Array.from({ length: TILES }, (_, index) => {
    const band = Math.floor(index / 12);
    const offset = index % 12;
    const categoryIndex = (index + band) % n;
    return {
      index,
      categoryId: categoryIds[categoryIndex],
      isWedge: offset >= 4 && offset < 4 + n,
    };
  });
}

function tileCenter(position: number) {
  if (position === CENTER_POSITION) return { x: CENTER, y: CENTER };
  if (position >= SPOKE_BASE) {
    for (const spoke of SPOKES) {
      const index = spoke.positions.indexOf(position);
      if (index >= 0) return polar(INNER_R - (index + 0.5) * CELL, spoke.angle);
    }
  }
  return polar((INNER_R + OUTER_R) / 2, position * STEP + 30);
}

function tokenPosition(player: GamePlayerState, peers: GamePlayerState[]) {
  const position = player.boardPosition;
  const sameTile = peers.filter((p) => p.boardPosition === position);
  const index = sameTile.findIndex((p) => p.id === player.id);
  const angle = (index * 360) / sameTile.length;
  if (position === CENTER_POSITION) return polar(32, angle);
  const point = tileCenter(position);
  if (sameTile.length === 1) return point;
  const offset = polar(15, angle);
  return { x: point.x + offset.x - CENTER, y: point.y + offset.y - CENTER };
}

type Props = {
  state: GameState;
  compact?: boolean;
};

export function Board({ state, compact = false }: Props) {
  const categories = state.config.categories;
  const categoryIds = categories.map((c) => c.id);
  const colorOf = (id: string) => categories.find((c) => c.id === id)?.color ?? '#888';
  const tiles = buildBoardTiles(categoryIds);
  const activePlayer = state.players.find((p) => p.id === state.currentTurnPlayerId);
  const destinations = new Set(
    state.phase === 'TURN_MOVE' ? state.currentTurn?.moveOptions.map((option) => option.position) : [],
  );
  const winner = state.players.find((p) => p.id === state.winnerPlayerId);

  return (
    <div className={`board-wrap ${compact ? 'board-compact' : ''}`}>
      <div className="board-caption">
        {winner ? `Gana ${winner.displayName}` : activePlayer ? `Turno de ${activePlayer.displayName}` : 'Sala de espera'}
        {' · '}{state.config.targetWedges} quesitos + central
      </div>
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="board-svg" role="img" aria-label="Tablero de Trivial">
        <rect x="3" y="3" width="594" height="594" rx="8" fill="#062432" stroke="#bc925b" strokeWidth="4" />
        <rect x="11" y="11" width="578" height="578" rx="4" fill="none" stroke="#dfbd83" />
        <circle cx={CENTER} cy={CENTER} r={OUTER_R + 3} fill="none" stroke="#edcd93" strokeWidth="3" />

        {SPOKES.map(({ angle, positions }, spoke) => (
          <g key={angle}>
            {positions.map((position, index) => {
              const category = categories[(spoke + index) % categories.length];
              return (
                <g key={position}>
                  <title>{`Casilla ${position + 1} - ${category.label}`}</title>
                  <rect transform={`rotate(${angle} 300 300)`} x="271" y={CENTER - INNER_R + index * CELL}
                    width="58" height={CELL} fill={category.color} stroke="#ffe1aa" strokeWidth="3" />
                  <Emblem id={category.id} position={position} />
                </g>
              );
            })}
          </g>
        ))}

        {tiles.map(({ index, categoryId, isWedge }) => {
          const repeat = index % 6 === 3;
          const point = tileCenter(index);
          return (
            <g key={index}>
              <path d={tilePath(index)} fill={repeat || isWedge ? '#f5dcba' : colorOf(categoryId)}
                stroke="#ffedc7" strokeWidth="2" />
              {isWedge ? (
                <path transform={`translate(${point.x} ${point.y}) rotate(${index * STEP + 30})`}
                  d="M0 15L-14 -10Q0 -17 14 -10Z" fill={colorOf(categoryId)} stroke="#442e21" strokeWidth="2" />
              ) : repeat ? (
                <text {...point} dy="9" textAnchor="middle" fontSize="28" fill="#392719">{'\u21bb'}</text>
              ) : <Emblem id={categoryId} position={index} />}
            </g>
          );
        })}

        <polygon points={SPOKES.map(({ angle }) => {
          const p = polar(HUB_R / Math.cos(Math.PI / 6), angle - 30);
          return `${p.x},${p.y}`;
        }).join(' ')} fill="#062432" stroke="#ffe1aa" strokeWidth="3" />
        <circle cx={CENTER} cy={CENTER} r="37" fill="none" stroke="#d7ab69" strokeWidth="3" />
        {SPOKES.map(({ angle }) => {
          const p = polar(36, angle);
          return <line key={angle} x1={CENTER} y1={CENTER} x2={p.x} y2={p.y} stroke="#d7ab69" strokeWidth="4" />;
        })}
        <circle cx={CENTER} cy={CENTER} r="19" fill="#062432" stroke="#d7ab69" strokeWidth="2" />
        <text x={CENTER} y={CENTER + 8} textAnchor="middle" fontSize="23" fill="#ffe1aa">
          {state.phase === 'TURN_MOVE' ? state.currentTurn?.diceValue : '\u2726'}
        </text>

        {Array.from(destinations, (position) => {
          const point = tileCenter(position);
          return (
            <g key={position}>
              <circle cx={point.x} cy={point.y} r="16" fill="#ffda59" stroke="#142d39" strokeWidth="2" />
              <text {...point} dy="7" textAnchor="middle" fontSize="20" fontWeight="900" fill="#142d39">
                {position + 1}
              </text>
            </g>
          );
        })}

        {state.players.map((player) => {
          const { x, y } = tokenPosition(player, state.players);
          const isActive = player.id === state.currentTurnPlayerId;
          return (
            <g key={player.id}>
              <circle
                cx={x}
                cy={y}
                r={isActive ? 15 : 13}
                fill={player.color}
                stroke="#fff"
                strokeWidth={isActive ? 4 : 2.5}
              />
              <text x={x} y={y + 5} textAnchor="middle" className="board-token-text">
                {player.displayName.charAt(0).toUpperCase()}
              </text>
            </g>
          );
        })}
      </svg>

      {destinations.size > 0 && <div className="board-caption">En amarillo · destinos disponibles</div>}
      <div className="board-legend">
        {categories.map((c) => (
          <span key={c.id} className="legend-item">
            <span className="legend-dot" style={{ background: c.color }} />
            {c.label}
          </span>
        ))}
      </div>
    </div>
  );
}
