// 猜词决斗 · 双人 Wordle：同猜一个 5 字母词，黑板共享；先猜中者胜，8 次未中平局
const MAX_TRIES = 8;

export default {
  id: 'wordduel',
  create() {
    return {
      answer: WORDS5[Math.floor(Math.random() * WORDS5.length)],
      guesses: [], // {by, word, hints:[0灰|1黄|2绿]}
      tries: [0, 0],
      over: null, // {winner, answer}
      fx: [],
      rev: 0,
    };
  },
  move(st, seat, p) {
    if (st.over) return { error: 'over' };
    if (st.tries[seat] >= MAX_TRIES) return { error: 'no-tries' };
    const word = String(p?.word || '').toLowerCase().trim();
    if (!/^[a-z]{5}$/.test(word)) return { error: 'bad-word' };
    if (!WORDS5.includes(word)) return { error: 'not-in-list' };

    const hints = scoreGuess(word, st.answer);
    st.guesses.push({ by: seat, word, hints });
    st.tries[seat]++;
    st.fx.push({ type: 'guess', by: seat });
    st.rev++;
    if (word === st.answer) {
      st.over = { winner: seat, answer: st.answer };
      return { ok: true, win: true };
    }
    if (st.tries[0] >= MAX_TRIES && st.tries[1] >= MAX_TRIES) {
      st.over = { winner: null, answer: st.answer };
    }
    return { ok: true };
  },
  view(st) {
    // answer 绝不进视角（终局 over 里才揭示）
    const { answer, ...rest } = st;
    return { ...rest, maxTries: MAX_TRIES, wordLen: 5 };
  },
};

// Wordle 着色（含重复字母：先数绿、再发黄）
export function scoreGuess(guess, answer) {
  const hints = [0, 0, 0, 0, 0];
  const rest = {};
  for (let i = 0; i < 5; i++) {
    if (guess[i] === answer[i]) hints[i] = 2;
    else rest[answer[i]] = (rest[answer[i]] || 0) + 1;
  }
  for (let i = 0; i < 5; i++) {
    if (hints[i] === 2) continue;
    if (rest[guess[i]] > 0) { hints[i] = 1; rest[guess[i]]--; }
  }
  return hints;
}

// 常用 5 字母英语词（答案集 = 猜测集，破冰友好向）
export const WORDS5 = [
  // animals
  'otter', 'panda', 'zebra', 'horse', 'sheep', 'goose', 'mouse', 'shark', 'whale', 'camel',
  'eagle', 'raven', 'snail', 'crane', 'llama', 'koala', 'tiger', 'skunk', 'sloth', 'hyena',
  'hippo', 'moose', 'bunny', 'kitty', 'puppy', 'gecko',
  // food
  'apple', 'grape', 'lemon', 'melon', 'berry', 'mango', 'peach', 'olive', 'onion', 'chili',
  'bread', 'bagel', 'pasta', 'pizza', 'sushi', 'salad', 'sauce', 'syrup', 'honey', 'candy',
  'fudge', 'donut', 'cocoa', 'cream', 'sugar', 'spice', 'herbs', 'beans', 'wheat', 'grain',
  'toast', 'scone', 'crepe', 'trout', 'squid', 'prawn',
  // household
  'table', 'chair', 'couch', 'stool', 'shelf', 'cabin', 'house', 'villa', 'tower', 'piano',
  'flute', 'globe', 'clock', 'frame', 'knife', 'spoon', 'plate', 'brush', 'towel', 
  
  // weather & nature
  'sunny', 'cloud', 'rainy', 'storm', 'frost', 'snowy', 'chill', 'humid', 'misty', 'windy',
  'beach', 'coast', 'shore', 'ocean', 'river', 'creek', 'brook', 'delta', 'hills', 'ridge',
  'slope', 'cliff', 'grove', 'oasis', 'dunes', 'field', 'woods', 'plain', 'marsh', 'swamp',
  'stone', 'smoke', 'flame', 'blaze', 'ember', 'water', 'earth', 'light', 'torch', 'shade',
  'glare', 'flash', 'lunar', 'solar', 'comet', 'orbit', 'space',
  // feelings
  'smile', 'laugh', 'happy', 'merry', 'jolly', 'cheer', 'bliss', 'gleam', 'spark', 'shine',
  'glory', 'pride', 'valor', 'lucky', 'magic', 'fairy', 'dream', 'sleep', 'night', 'early',
  'sweet', 'tangy', 'salty', 'spicy', 'fresh', 'tasty', 'crisp', 'juicy', 'zesty',
  // people & roles
  'pilot', 'cadet', 'tutor', 'coach', 'nurse', 'baker', 'chief', 'guide', 'scout', 'guest',
  'buddy', 'mates', 'child', 'elder', 
  // music & sound
  'drums', 'chord', 'notes', 'tunes', 'album', 'organ', 'bells', 'chime', 'sound', 'voice',
  'tempo', 'opera', 'banjo', 'sitar', 'cello', 
  // games
  'chess', 'cards', 'pawns', 'queen', 'joker', 'spade', 'score', 'prize', 'champ', 'match',
  'sport', 'quest', 'racer', 'relay',
  // body
  'heart', 'brain', 'bones', 'blood', 'nerve', 'pulse', 'spine', 'chest', 'wrist', 'thumb',
  'tooth', 'cheek', 'elbow', 'ankle',
  // travel
  'train', 'plane', 'ferry', 'yacht', 'kayak', 'cargo', 'hotel', 'lobby', 'suite', 'trail',
  'paths', 'roads', 'route', 
  // color & material
  'green', 'amber', 'coral', 'pearl', 'beige', 'ivory', 'ebony', 'khaki', 'linen',
  'satin', 'denim', 'cloth', 'quilt', 
  // plants
  'plant', 'bloom', 'petal', 'thorn', 'mossy', 'pines', 'cedar', 'lilac', 'tulip', 'daisy',
  'poppy', 'lotus', 'seeds', 'roots', 'stems', 'sprig', 'leafy', 'cacti', 
  // clothes
  'shirt', 'pants', 'shoes', 'boots', 'socks', 'coats', 'scarf', 'glove', 'skirt', 
  // greeting & social
  'greet', 'hello', 'share', 'party', 'dance', 'music', 'songs', 'stage', 'crown', 'royal',
  'noble', 'brave', 'quiet', 'noisy', 'rapid', 'quick', 'swift', 'agile', 'jelly', 'fuzzy',
  'books', 'novel', 'essay', 'verse', 'prose', 'pages', 'quill', 'paper', 'story', 'drink',
  'cider', 'juice', 'mocha', 'latte', 'robot', 'alien', 'giant', 'dwarf', 'troll', 'sword',
  'armor',
];
