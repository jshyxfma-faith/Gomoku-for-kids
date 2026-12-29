'use strict';

(function (root) {
  var Wuziqi = root.Wuziqi = root.Wuziqi || {};
  var C = Wuziqi.Constants;
  var EMPTY = C.EMPTY;
  var BLACK = C.BLACK;
  var WHITE = C.WHITE;
  var DIRS = C.DIRS;

  var MAX_BOARD_SIZE = 15;
  var ZOBRIST_LEN = MAX_BOARD_SIZE * MAX_BOARD_SIZE * 3;
  var ZOBRIST_LO = new Int32Array(ZOBRIST_LEN);
  var ZOBRIST_HI = new Int32Array(ZOBRIST_LEN);

  // Deterministic xorshift32 PRNG so Zobrist hashes match across main thread & Worker
  (function initZobrist() {
    var seedLo = 0x6D2B79F5;
    var seedHi = 0x9E3779B9;

    function nextLo() {
      seedLo ^= seedLo << 13;
      seedLo ^= seedLo >>> 17;
      seedLo ^= seedLo << 5;
      return seedLo | 0;
    }

    function nextHi() {
      seedHi ^= seedHi << 13;
      seedHi ^= seedHi >>> 17;
      seedHi ^= seedHi << 5;
      return seedHi | 0;
    }

    for (var i = 0; i < ZOBRIST_LEN; i++) {
      ZOBRIST_LO[i] = nextLo();
      ZOBRIST_HI[i] = nextHi();
    }
  })();

  function Board(size) {
    if (size === undefined) {
      size = 15;
    }
    if (typeof size !== 'number' || (size | 0) !== size || size < 5 || size > MAX_BOARD_SIZE) {
      throw new RangeError('Invalid board size: ' + size);
    }

    this.size = size;
    this.cells = new Int8Array(size * size);
    this.history = [];
    this.hashLo = 0;
    this.hashHi = 0;
    this.moveCount = 0;
  }

  Board.prototype.inBounds = function (r, c) {
    return r >= 0 && r < this.size && c >= 0 && c < this.size;
  };

  Board.prototype.get = function (r, c) {
    if (!this.inBounds(r, c)) {
      return -1;
    }
    return this.cells[r * this.size + c];
  };

  Board.prototype.isEmpty = function (r, c) {
    return this.inBounds(r, c) && this.cells[r * this.size + c] === EMPTY;
  };

  Board.prototype.place = function (r, c, color) {
    if (!this.inBounds(r, c) || (color !== BLACK && color !== WHITE)) {
      return { ok: false, win: false, winLine: null, draw: false };
    }
    var idx = r * this.size + c;
    if (this.cells[idx] !== EMPTY) {
      return { ok: false, win: false, winLine: null, draw: false };
    }

    this.cells[idx] = color;
    this.history.push({ row: r, col: c, color: color });
    this.moveCount++;

    var zIdx = (r * MAX_BOARD_SIZE + c) * 3 + color;
    this.hashLo ^= ZOBRIST_LO[zIdx];
    this.hashHi ^= ZOBRIST_HI[zIdx];

    var winLine = this.checkWinAt(r, c, color);
    var win = winLine !== null;
    var draw = !win && this.moveCount === this.size * this.size;

    return {
      ok: true,
      win: win,
      winLine: winLine,
      draw: draw
    };
  };

  Board.prototype.undo = function () {
    if (this.history.length === 0) {
      return null;
    }
    var last = this.history.pop();
    var r = last.row;
    var c = last.col;
    var color = last.color;

    this.cells[r * this.size + c] = EMPTY;
    this.moveCount--;

    var zIdx = (r * MAX_BOARD_SIZE + c) * 3 + color;
    this.hashLo ^= ZOBRIST_LO[zIdx];
    this.hashHi ^= ZOBRIST_HI[zIdx];

    return last;
  };

  Board.prototype.checkWinAt = function (r, c, color) {
    if (!this.inBounds(r, c)) {
      return null;
    }
    if (color === undefined) {
      color = this.cells[r * this.size + c];
    }
    if ((color !== BLACK && color !== WHITE) || this.cells[r * this.size + c] !== color) {
      return null;
    }

    var size = this.size;
    var cells = this.cells;

    for (var d = 0; d < DIRS.length; d++) {
      var dr = DIRS[d][0];
      var dc = DIRS[d][1];
      var back = [];
      var front = [];

      var nr = r - dr;
      var nc = c - dc;
      while (nr >= 0 && nr < size && nc >= 0 && nc < size && cells[nr * size + nc] === color) {
        back.push([nr, nc]);
        nr -= dr;
        nc -= dc;
      }

      nr = r + dr;
      nc = c + dc;
      while (nr >= 0 && nr < size && nc >= 0 && nc < size && cells[nr * size + nc] === color) {
        front.push([nr, nc]);
        nr += dr;
        nc += dc;
      }

      if (back.length + 1 + front.length >= 5) {
        var line = [];
        for (var i = back.length - 1; i >= 0; i--) {
          line.push(back[i]);
        }
        line.push([r, c]);
        for (var j = 0; j < front.length; j++) {
          line.push(front[j]);
        }
        return line;
      }
    }

    return null;
  };

  Board.prototype.clone = function () {
    var copy = new Board(this.size);
    copy.cells.set(this.cells);
    copy.hashLo = this.hashLo;
    copy.hashHi = this.hashHi;
    copy.moveCount = this.moveCount;
    for (var i = 0; i < this.history.length; i++) {
      var m = this.history[i];
      copy.history.push({ row: m.row, col: m.col, color: m.color });
    }
    return copy;
  };

  Board.prototype.serialize = function () {
    var moves = [];
    for (var i = 0; i < this.history.length; i++) {
      var m = this.history[i];
      moves.push({ row: m.row, col: m.col, color: m.color });
    }
    return {
      size: this.size,
      moves: moves
    };
  };

  Board.fromMoves = function (size, moves) {
    var board = new Board(size);
    if (!moves) {
      return board;
    }
    for (var i = 0; i < moves.length; i++) {
      var m = moves[i];
      var r, c, color;
      if (Array.isArray(m)) {
        r = m[0];
        c = m[1];
        color = m[2];
      } else {
        r = m.row;
        c = m.col;
        color = m.color;
      }
      if (color === undefined || color === null) {
        color = (i % 2 === 0) ? BLACK : WHITE;
      }
      board.place(r, c, color);
    }
    return board;
  };

  Board.toCoordLabel = function (r, c, size) {
    if (size === undefined) {
      size = 15;
    }
    var colChar = String.fromCharCode(65 + c);
    var rowNum = size - r;
    return colChar + rowNum;
  };

  Board.ZOBRIST_LO = ZOBRIST_LO;
  Board.ZOBRIST_HI = ZOBRIST_HI;

  Wuziqi.Board = Board;
})(globalThis);
