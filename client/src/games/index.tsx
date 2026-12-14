// 注册全部游戏（Room 从本入口导入，确保注册副作用生效）
import Gomoku from './Gomoku';
import Connect4 from './Connect4';
import UTTT from './UTTT';
import Battleship from './Battleship';
import Memory from './Memory';
import DrawGuess from './DrawGuess';
import Reaction from './Reaction';
import Puzzle from './Puzzle';
import { registerGame, GAME_COMPONENTS } from './registry';

registerGame('gomoku', Gomoku);
registerGame('connect4', Connect4);
registerGame('uttt', UTTT);
registerGame('battleship', Battleship);
registerGame('memory', Memory);
registerGame('drawguess', DrawGuess);
registerGame('reaction', Reaction);
registerGame('puzzle', Puzzle);

export { GAME_COMPONENTS };
