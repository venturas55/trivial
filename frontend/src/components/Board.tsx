import type { GameState, GamePlayerState } from '../api';

const SIZE = 600;
const CENTER = SIZE / 2;
const OUTER_R = 278;
const INNER_R = 178;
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

function tokenPosition(player: GamePlayerState, peers: GamePlayerState[]): { x: number; y: number } {
  if (player.boardPosition === CENTER_POSITION) {
    const centerPeers = peers.filter((p) => p.boardPosition === CENTER_POSITION);
    const idx = centerPeers.findIndex((p) => p.id === player.id);
    const angle = (idx * 360) / Math.max(1, centerPeers.length);
    const p = polar(52, angle);
    return p;
  }
  if (player.boardPosition >= SPOKE_BASE && player.boardPosition < SPOKE_BASE + 12) {
    const spoke = Math.floor((player.boardPosition - SPOKE_BASE) / SPOKE_LENGTH);
    const distance = ((player.boardPosition - SPOKE_BASE) % SPOKE_LENGTH) + 1;
    const angle = SPOKE_ENTRIES[spoke] * (360 / TILES) + 360 / TILES / 2;
    const p = polar(OUTER_R - distance * 48, angle);
    return p;
  }
  const sameTile = peers.filter((p) => p.boardPosition === player.boardPosition);
  const idx = sameTile.findIndex((p) => p.id === player.id);
  const step = 360 / TILES;
  const radius = (INNER_R + OUTER_R) / 2;
  const angle = player.boardPosition * step + step / 2 + (idx - (sameTile.length - 1) / 2) * 4;
  return polar(radius, angle);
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
  const winner = state.players.find((p) => p.id === state.winnerPlayerId);

  return (
    <div className={`board-wrap ${compact ? 'board-compact' : ''}`}>
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="board-svg" role="img" aria-label="Tablero de Trivial">
        <circle cx={CENTER} cy={CENTER} r={OUTER_R + 10} fill="#efe7d8" stroke="#d5c8b2" strokeWidth="3" />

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
            {tile.index % 6 === 3 && (
              <text
                x={polar((INNER_R + OUTER_R) / 2, tile.index * (360 / TILES) + 360 / TILES / 2).x}
                y={polar((INNER_R + OUTER_R) / 2, tile.index * (360 / TILES) + 360 / TILES / 2).y + 5}
                textAnchor="middle"
                className="board-roll-again"
              >
                ↻
              </text>
            )}
          </g>
        ))}

        {SPOKE_ENTRIES.map((entry, spoke) => {
          const angle = entry * (360 / TILES) + 360 / TILES / 2;
          const start = polar(INNER_R - 2, angle);
          const end = polar(OUTER_R + 1, angle);
          return (
            <g key={`spoke-${spoke}`}>
              <line
                x1={start.x}
                y1={start.y}
                x2={end.x}
                y2={end.y}
                stroke="#fffaf0"
                strokeWidth="42"
                strokeLinecap="round"
              />
              {[1, 2].map((distance) => {
                const p = polar(OUTER_R - distance * 48, angle);
                return (
                  <circle
                    key={distance}
                    cx={p.x}
                    cy={p.y}
                    r="20"
                    fill="#efe7d8"
                    stroke="#d5c8b2"
                    strokeWidth="2"
                  />
                );
              })}
            </g>
          );
        })}

        <circle cx={CENTER} cy={CENTER} r={INNER_R - 8} fill="#1f2a2e" stroke="#f1b616" strokeWidth="5" />
        <circle cx={CENTER} cy={CENTER} r={INNER_R - 22} fill="none" stroke="#f1b616" strokeOpacity="0.45" strokeWidth="1.5" strokeDasharray="6 6" />

        <text x={CENTER} y={CENTER - 34} textAnchor="middle" className="board-center-title">
          TRIVIAL
        </text>
        <text x={CENTER} y={CENTER - 6} textAnchor="middle" className="board-center-sub">
          {winner ? `GANA ${winner.displayName}` : activePlayer ? `TURNO · ${activePlayer.displayName}` : 'SALA DE ESPERA'}
        </text>
        <text x={CENTER} y={CENTER + 28} textAnchor="middle" className="board-center-sub">
          {state.config.targetWedges} quesitos + central
        </text>
        {state.currentTurn?.diceValue != null && !state.currentTurn.question && (
          <text x={CENTER} y={CENTER + 70} textAnchor="middle" className="board-dice">
            🎲 {state.currentTurn.diceValue}
          </text>
        )}

        {state.players.map((player) => {
          const { x, y } = tokenPosition(player, state.players);
          const isActive = player.id === state.currentTurnPlayerId;
          return (
            <g key={player.id}>
              <circle
                cx={x}
                cy={y}
                r={isActive ? 20 : 16}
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
