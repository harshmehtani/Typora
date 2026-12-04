(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.Typora = root.Typora || {};
    root.Typora.WordList = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const COMMON_WORDS = Object.freeze([
    'the', 'be', 'to', 'of', 'and', 'a', 'in', 'that', 'have', 'it',
    'for', 'not', 'on', 'with', 'he', 'as', 'you', 'do', 'at', 'this',
    'but', 'his', 'by', 'from', 'they', 'we', 'say', 'her', 'she', 'or',
    'an', 'will', 'my', 'one', 'all', 'would', 'there', 'their', 'what', 'so',
    'up', 'out', 'if', 'about', 'who', 'get', 'which', 'go', 'me', 'when',
    'make', 'can', 'like', 'time', 'no', 'just', 'him', 'know', 'take', 'people',
    'into', 'year', 'your', 'good', 'some', 'could', 'them', 'see', 'other', 'than',
    'then', 'now', 'look', 'only', 'come', 'its', 'over', 'think', 'also', 'back',
    'after', 'use', 'two', 'how', 'our', 'work', 'first', 'well', 'way', 'even',
    'new', 'want', 'because', 'any', 'these', 'give', 'day', 'most', 'us', 'great',
    'between', 'need', 'large', 'often', 'hand', 'high', 'place', 'hold', 'turn', 'help',
    'start', 'might', 'story', 'far', 'sea', 'draw', 'left', 'late', 'run', 'while',
    'press', 'close', 'night', 'real', 'life', 'few', 'north', 'open', 'seem', 'together',
    'next', 'white', 'children', 'begin', 'got', 'walk', 'example', 'ease', 'paper', 'group',
    'always', 'music', 'those', 'both', 'mark', 'book', 'letter', 'until', 'mile', 'river',
    'car', 'feet', 'care', 'second', 'enough', 'plain', 'girl', 'usual', 'young', 'ready',
    'above', 'ever', 'red', 'list', 'though', 'feel', 'talk', 'bird', 'soon', 'body',
    'dog', 'family', 'direct', 'point', 'leave', 'song', 'measure', 'door', 'product', 'black',
    'short', 'light', 'class', 'wind', 'question', 'happen', 'complete', 'ship', 'area', 'half',
    'rock', 'order', 'fire', 'south', 'problem', 'piece', 'told', 'knew', 'pass', 'since'
  ]);

  const PUNCTUATION_MARKS = ['.', ',', ',', ',', ';', '?', '!'];

  /**
   * Returns a new array shuffled using the Fisher-Yates algorithm.
   */
  function fisherYatesShuffle(items, rng = Math.random) {
    const copy = Array.from(items);
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  /**
   * Generates a non-repeating word sequence backed by the 200-word pool.
   * Exhausts all 200 words in a shuffled cycle before reshuffling.
   */
  function createWordGenerator(options = {}) {
    const rng = typeof options.rng === 'function' ? options.rng : Math.random;
    let punctuation = Boolean(options.punctuation);
    let numbers = Boolean(options.numbers);
    let deck = fisherYatesShuffle(COMMON_WORDS, rng);
    let deckIndex = 0;
    let lastWord = null;
    let capitalizeNext = punctuation;

    function refillDeck() {
      deck = fisherYatesShuffle(COMMON_WORDS, rng);
      if (lastWord !== null && deck.length > 1 && deck[0] === lastWord) {
        const swapIdx = 1 + Math.floor(rng() * (deck.length - 1));
        const tmp = deck[0];
        deck[0] = deck[swapIdx];
        deck[swapIdx] = tmp;
      }
      deckIndex = 0;
    }

    function nextRawWord() {
      if (deckIndex >= deck.length) {
        refillDeck();
      }
      const word = deck[deckIndex++];
      lastWord = word;
      return word;
    }

    function decorateWord(baseWord) {
      if (numbers && rng() < 0.14) {
        const digits = 1 + Math.floor(rng() * 3);
        const min = digits === 1 ? 0 : Math.pow(10, digits - 1);
        const max = Math.pow(10, digits) - 1;
        const numStr = String(min + Math.floor(rng() * (max - min + 1)));
        capitalizeNext = false;
        return numStr;
      }

      let word = baseWord;
      if (!punctuation) {
        return word;
      }

      if (capitalizeNext) {
        word = word.charAt(0).toUpperCase() + word.slice(1);
        capitalizeNext = false;
      }

      const roll = rng();
      if (roll < 0.22) {
        const mark = PUNCTUATION_MARKS[Math.floor(rng() * PUNCTUATION_MARKS.length)];
        word += mark;
        if (mark === '.' || mark === '?' || mark === '!') {
          capitalizeNext = true;
        }
      }

      return word;
    }

    function nextBatch(count = 60) {
      const batch = [];
      for (let i = 0; i < count; i++) {
        const raw = nextRawWord();
        batch.push(decorateWord(raw));
      }
      return batch;
    }

    function reset(newOptions = {}) {
      if (typeof newOptions.punctuation === 'boolean') {
        punctuation = newOptions.punctuation;
      }
      if (typeof newOptions.numbers === 'boolean') {
        numbers = newOptions.numbers;
      }
      lastWord = null;
      capitalizeNext = punctuation;
      refillDeck();
    }

    return {
      nextBatch,
      reset
    };
  }

  return {
    COMMON_WORDS,
    fisherYatesShuffle,
    createWordGenerator
  };
});
