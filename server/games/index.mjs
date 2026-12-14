import gomoku from './gomoku.mjs';
import connect4 from './connect4.mjs';
import uttt from './uttt.mjs';
import battleship from './battleship.mjs';
import memory from './memory.mjs';
import drawguess from './drawguess.mjs';
import reaction from './reaction.mjs';
import puzzle from './puzzle.mjs';

export const GAMES = {
  gomoku,
  connect4,
  uttt,
  battleship,
  memory,
  drawguess,
  reaction,
  puzzle,
};

// 客户端大厅需要的服务端侧元信息（时长/类型标签供 UI 排序，文案在客户端 i18n）
export const GAME_META = {
  gomoku: { id: 'gomoku', turnBased: true, minutes: 5 },
  connect4: { id: 'connect4', turnBased: true, minutes: 3 },
  uttt: { id: 'uttt', turnBased: true, minutes: 6 },
  battleship: { id: 'battleship', turnBased: true, minutes: 8 },
  memory: { id: 'memory', turnBased: true, minutes: 4 },
  drawguess: { id: 'drawguess', turnBased: false, minutes: 8 },
  reaction: { id: 'reaction', turnBased: false, minutes: 2 },
  puzzle: { id: 'puzzle', turnBased: false, minutes: 3 },
};
