import type { GameState, GamePlayerState } from '../api';

const SIZE = 600;
const CENTER = SIZE / 2;
const OUTER_R = 278;
const INNER_R = 210;
const HUB_R = 76;
const TILES = 36;
const SPOKE_BASE = 37;
const SPOKE_LENGTH = 2;
const CENTER_POSITION = 36;
const SPOKE_ENTRIES = [0, 6, 12, 18, 24, 30];

function polar(radius: number, angleDeg: number): { x: number; y: number } {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: CENTER + radius * Math.cos(rad), y: CENTER + radius * Math.sin(rad) };
}

function tilePath(index: number): string {
  const step = 360 / TILES;
  const a0 = index * step + 0.6;
  const a1 = (index + 1) * step - 0.6;
  const p0 = polar(OUTER_R, a0);
  const p1 = polar(OUTER_R, a1);
  const p2 = polar(INNER_R, a1);
  const p3 = polar(INNER_R, a0);
  return [
    `M ${p0.x.toFixed(1)} ${p0.y.toFixed(1)}`,
    `A ${OUTER_R} ${OUTER_R} 0 0 1 ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`,
    `L ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`,
    `A ${INNER_R} ${INNER_R} 0 0 0 ${p3.x.toFixed(1)} ${p3.y.toFixed(1)}`,
    'Z',
  ].join(' ');
}

function wedgePath(index: number): string {
  const step = 360 / TILES;
  const a0 = index * step + 1.4;
  const a1 = (index + 1) * step - 1.4;
  const r0 = INNER_R + 4;
  const r1 = INNER_R + 30;
  const p0 = polar(r0, a0);
  const p1 = polar(r0, a1);
  const p2 = polar(r1, a1);
  const p3 = polar(r1, a0);
  return [
    `M ${p0.x.toFixed(1)} ${p0.y.toFixed(1)}`,
    `A ${r0} ${r0} 0 0 1 ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`,
    `L ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`,
    `A ${r1} ${r1} 0 0 0 ${p3.x.toFixed(1)} ${p3.y.toFixed(1)}`,
    'Z',
  ].join(' ');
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
  const step = 360 / TILES;
  if (position === CENTER_POSITION) return { x: CENTER, y: CENTER };
  if (position >= SPOKE_BASE) {
    const offset = position - SPOKE_BASE;
    const entry = SPOKE_ENTRIES[Math.floor(offset / SPOKE_LENGTH)];
    const spacing = (INNER_R - HUB_R) / SPOKE_LENGTH;
    return polar(INNER_R - (offset % SPOKE_LENGTH + 0.5) * spacing, (entry + 0.5) * step);
  }
  return polar((INNER_R + OUTER_R) / 2, (position + 0.5) * step);
}

function tokenPosition(player: GamePlayerState, peers: GamePlayerState[]) {
  const position = player.boardPosition;
  const sameTile = peers.filter((p) => p.boardPosition === position);
  const index = sameTile.findIndex((p) => p.id === player.id);
  const angle = (index * 360) / sameTile.length;
  if (position === CENTER_POSITION) return polar(55, angle);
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
        <circle cx={CENTER} cy={CENTER} r={OUTER_R + 10} fill="#142d39" stroke="#c39047" strokeWidth="5" />
        <circle cx={CENTER} cy={CENTER} r={INNER_R - 6} fill="none" stroke="#ddb974" strokeWidth="2" />
        <circle cx={CENTER} cy={CENTER} r={(INNER_R + HUB_R) / 2} fill="none" stroke="#72929a" strokeDasharray="2 8" strokeWidth="2" />

        {tiles.map((tile) => (
          <g key={tile.index}>
            <path
              d={tilePath(tile.index)}
              fill={colorOf(tile.categoryId)}
              fillOpacity={tile.isWedge ? 0.95 : 0.72}
              stroke="#fffaf0"
              strokeWidth="1.4"
            />
            {tile.isWedge && (
              <path d={wedgePath(tile.index)} fill="#fffaf0" fillOpacity="0.92" stroke="#d5c8b2" strokeWidth="1" />
            )}
            {tile.index % 6 === 3 && !destinations.has(tile.index) && (
              <text {...tileCenter(tile.index)} dy="6" textAnchor="middle" className="board-roll-again">↻</text>
            )}
          </g>
        ))}

        {SPOKE_ENTRIES.map((entry, spoke) => {
          const angle = (entry + 0.5) * (360 / TILES);
          const color = categories[spoke % categories.length]?.color;
          return (
            <g key={entry}>
              <rect x={CENTER - 28} y={CENTER - INNER_R} width="56" height={INNER_R - HUB_R + 6}
                transform={`rotate(${angle} ${CENTER} ${CENTER})`}
                fill="#fff4d9" stroke="#ddb974" strokeWidth="3" rx="8" />
              {Array.from({ length: SPOKE_LENGTH }, (_, index) => {
                const position = SPOKE_BASE + spoke * SPOKE_LENGTH + index;
                const point = tileCenter(position);
                return (
                  <g key={position}>
                    <title>{`Casilla ${position + 1} · ${categories[spoke % categories.length]?.label}`}</title>
                    <circle cx={point.x} cy={point.y} r="25" fill={color} stroke="#142d39" strokeWidth="2" />
                    {!destinations.has(position) && (
                      <text {...point} dy="7" textAnchor="middle" className="board-step">{position + 1}</text>
                    )}
                  </g>
                );
              })}
            </g>
          );
        })}

        <circle cx={CENTER} cy={CENTER} r={HUB_R} fill="#10222e" stroke="#efc775" strokeWidth="6" />
        <circle cx={CENTER} cy={CENTER} r={HUB_R - 9} fill="none" stroke="#efc775" />
        {!destinations.has(CENTER_POSITION) && (
          <>
            <text x={CENTER} y={CENTER - 6} textAnchor="middle" className="board-center-title">CENTRAL</text>
            <text x={CENTER} y={CENTER + 26} textAnchor="middle" className="board-dice">
              {state.currentTurn?.diceValue != null && !state.currentTurn.question ? `🎲 ${state.currentTurn.diceValue}` : '✦'}
            </text>
          </>
        )}

        {Array.from(destinations, (position) => {
          const point = tileCenter(position);
          return (
            <g key={position}>
              <circle cx={point.x} cy={point.y} r="21" fill="#ffda59" stroke="#142d39" strokeWidth="4" />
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
                r={isActive ? 17 : 14}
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
