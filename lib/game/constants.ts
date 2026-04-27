export const C = {
  CANVAS_W: 480,
  CANVAS_H: 560,
  GRID_N: 5,
  CELL: 72,
  WALL_GAP: 9,
  WALL_THICK: 9,
  BOARD_OFFSET_X: 54,
  BOARD_OFFSET_Y: 105,
  CELL_DRAW: 72 - 9, // CELL - WALL_GAP
};

export function cx(col: number)          { return C.BOARD_OFFSET_X + col * C.CELL + C.CELL / 2; }
export function cy(row: number)          { return C.BOARD_OFFSET_Y + row * C.CELL + C.CELL / 2; }
export function cellOriginX(col: number) { return C.BOARD_OFFSET_X + col * C.CELL + C.WALL_GAP / 2; }
export function cellOriginY(row: number) { return C.BOARD_OFFSET_Y + row * C.CELL + C.WALL_GAP / 2; }

export const PAL = {
  bg:           0x0d1b2a,
  cell:         0x1e2d3d,
  cellBorder:   0x2a3f55,
  highlight:    0x4fc3f7,
  highlightBad: 0xef5350,
  human:        0x42a5f5,
  humanWall:    0x1976d2,
  ai:           0xef5350,
  aiWall:       0xc62828,
  p2:           0xff9800,
  p2Wall:       0xe65100,
  wallPreview:  0xffffff,
  wallInvalid:  0xef5350,
  uiText:       0xe0e0e0,
  accent:       0xffd54f,
  panel:        0x162535,
  panelBorder:  0x2a3f55,
  online:       0x66bb6a,
};
