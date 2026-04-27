export interface Pos { row: number; col: number; }
export interface Wall { row: number; col: number; orientation: 'H' | 'V'; }
export interface WallIndex { H: Set<string>; V: Set<string>; }

export interface GameState {
  human: Pos;
  ai: Pos;
  p2?: Pos;
  humanWalls: Wall[];
  aiWalls: Wall[];
  p2Walls?: Wall[];
  humanWallsLeft: number;
  aiWallsLeft: number;
  p2WallsLeft?: number;
  turn: 'human' | 'ai' | 'p2';
  phase: 'playing' | 'human_wins' | 'ai_wins' | 'p2_wins';
}

export const wallIndex: WallIndex = { H: new Set(), V: new Set() };

export function rebuildWallIndex(state: GameState) {
  wallIndex.H.clear();
  wallIndex.V.clear();
  const allWalls = ([] as Wall[]).concat(
    state.humanWalls || [],
    state.aiWalls    || [],
    state.p2Walls    || []
  );
  for (const w of allWalls) {
    if (w.orientation === 'H') {
      wallIndex.H.add(`${w.row},${w.col}`);
    } else {
      wallIndex.V.add(`${w.row},${w.col}`);
    }
  }
}

export function initialState(): GameState {
  return {
    human:          { row: 4, col: 2 },
    ai:             { row: 0, col: 2 },
    humanWalls:     [],
    aiWalls:        [],
    humanWallsLeft: 5,
    aiWallsLeft:    5,
    turn:           'human',
    phase:          'playing',
  };
}

export function isPassageBlocked(r1: number, c1: number, r2: number, c2: number, idx?: WallIndex): boolean {
  const H = idx ? idx.H : wallIndex.H;
  const V = idx ? idx.V : wallIndex.V;

  if (r2 === r1 + 1) return H.has(`${r1},${c1}`) || H.has(`${r1},${c1 - 1}`);
  if (r2 === r1 - 1) return H.has(`${r2},${c1}`) || H.has(`${r2},${c1 - 1}`);
  if (c2 === c1 + 1) return V.has(`${r1},${c1}`) || V.has(`${r1 - 1},${c1}`);
  if (c2 === c1 - 1) return V.has(`${r1},${c2}`) || V.has(`${r1 - 1},${c2}`);
  return false;
}

export function getValidMoves(state: GameState): Pos[] {
  const N = 5;
  const mover = state[state.turn as keyof GameState] as Pos;
  let opponent: Pos | undefined;
  if (state.turn === 'human') {
    opponent = state.p2 ? state.p2 : state.ai;
  } else if (state.turn === 'ai') {
    opponent = state.human;
  } else {
    opponent = state.human;
  }

  const { row: r, col: c } = mover;
  const moves: Pos[] = [];
  const dirs: [number, number][] = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  for (const [dr, dc] of dirs) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr < 0 || nr >= N || nc < 0 || nc >= N) continue;
    if (isPassageBlocked(r, c, nr, nc)) continue;

    if (opponent && nr === opponent.row && nc === opponent.col) {
      const jr = nr + dr;
      const jc = nc + dc;
      if (jr >= 0 && jr < N && jc >= 0 && jc < N && !isPassageBlocked(nr, nc, jr, jc)) {
        moves.push({ row: jr, col: jc });
      } else {
        const perpDirs: [number, number][] = dc === 0 ? [[0, -1], [0, 1]] : [[-1, 0], [1, 0]];
        for (const [pdr, pdc] of perpDirs) {
          const pr = nr + pdr;
          const pc = nc + pdc;
          if (pr >= 0 && pr < N && pc >= 0 && pc < N && !isPassageBlocked(nr, nc, pr, pc)) {
            moves.push({ row: pr, col: pc });
          }
        }
      }
    } else {
      moves.push({ row: nr, col: nc });
    }
  }

  return moves;
}

export function pathExistsWithWalls(startPos: Pos, goalRow: number, walls: Wall[]): boolean {
  const H = new Set<string>();
  const V = new Set<string>();
  for (const w of walls) {
    if (w.orientation === 'H') H.add(`${w.row},${w.col}`);
    else V.add(`${w.row},${w.col}`);
  }
  const idx = { H, V };
  const N = 5;
  const visited = new Set<string>();
  const queue: Pos[] = [{ row: startPos.row, col: startPos.col }];
  visited.add(`${startPos.row},${startPos.col}`);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.row === goalRow) return true;
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as [number,number][]) {
      const nr = cur.row + dr;
      const nc = cur.col + dc;
      if (nr < 0 || nr >= N || nc < 0 || nc >= N) continue;
      const key = `${nr},${nc}`;
      if (visited.has(key)) continue;
      if (isPassageBlocked(cur.row, cur.col, nr, nc, idx)) continue;
      visited.add(key);
      queue.push({ row: nr, col: nc });
    }
  }
  return false;
}

export function isWallOverlapping(wall: Wall, allWalls: Wall[]): boolean {
  for (const w of allWalls) {
    if (wall.orientation === w.orientation) {
      if (wall.orientation === 'H') {
        if (wall.row === w.row && Math.abs(wall.col - w.col) <= 1) return true;
      } else {
        if (wall.col === w.col && Math.abs(wall.row - w.row) <= 1) return true;
      }
    } else {
      if (wall.row === w.row && wall.col === w.col) return true;
    }
  }
  return false;
}

export function isWallPlacementValid(wall: Wall, state: GameState): boolean {
  const placer = state.turn;
  const wallsLeftKey = `${placer}WallsLeft` as keyof GameState;
  if ((state[wallsLeftKey] as number) <= 0) return false;
  if (wall.row < 0 || wall.row > 3 || wall.col < 0 || wall.col > 3) return false;

  const allWalls = ([] as Wall[]).concat(
    state.humanWalls || [],
    state.aiWalls    || [],
    state.p2Walls    || []
  );
  if (isWallOverlapping(wall, allWalls)) return false;

  const newWalls = allWalls.concat([wall]);
  if (!pathExistsWithWalls(state.human, 0, newWalls)) return false;
  if (!pathExistsWithWalls(state.ai, 4, newWalls)) return false;
  if (state.p2 && !pathExistsWithWalls(state.p2, 0, newWalls)) return false;
  return true;
}

export function checkWinCondition(state: GameState): string | null {
  if (state.human && state.human.row === 0) return 'human_wins';
  if (state.ai && state.ai.row === 4) return 'ai_wins';
  if (state.p2 && state.p2.row === 0) return 'p2_wins';
  return null;
}

export function applyPawnMove(state: GameState, dest: Pos) {
  (state as any)[state.turn] = { row: dest.row, col: dest.col };
  const winner = checkWinCondition(state);
  if (winner) { state.phase = winner as GameState['phase']; return; }

  if (state.turn === 'human') state.turn = state.p2 ? 'p2' : 'ai';
  else if (state.turn === 'ai') state.turn = 'human';
  else if (state.turn === 'p2') state.turn = 'human';
}

export function applyWallPlacement(state: GameState, wall: Wall) {
  const placer = state.turn;
  (state as any)[`${placer}Walls`].push(wall);
  (state as any)[`${placer}WallsLeft`] -= 1;
  rebuildWallIndex(state);

  if (state.turn === 'human') state.turn = state.p2 ? 'p2' : 'ai';
  else if (state.turn === 'ai') state.turn = 'human';
  else if (state.turn === 'p2') state.turn = 'human';
}
