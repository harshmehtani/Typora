(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.Typora = root.Typora || {};
    root.Typora.Calculations = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /**
   * Raw WPM = Total characters typed / 5 / elapsed time in minutes
   */
  function calculateRawWpm(totalCharsTyped, elapsedSeconds) {
    if (!elapsedSeconds || elapsedSeconds <= 0 || !totalCharsTyped || totalCharsTyped <= 0) {
      return 0;
    }
    const elapsedMinutes = elapsedSeconds / 60;
    return Math.round((totalCharsTyped / 5) / elapsedMinutes);
  }

  /**
   * Actual WPM = Correctly typed characters / 5 / elapsed time in minutes
   */
  function calculateActualWpm(correctChars, elapsedSeconds) {
    if (!elapsedSeconds || elapsedSeconds <= 0 || !correctChars || correctChars <= 0) {
      return 0;
    }
    const elapsedMinutes = elapsedSeconds / 60;
    return Math.round((correctChars / 5) / elapsedMinutes);
  }

  /**
   * Accuracy = Correct characters / Total characters typed * 100
   */
  function calculateAccuracy(correctChars, totalCharsTyped, emptyFallback = 100) {
    if (!totalCharsTyped || totalCharsTyped <= 0) {
      return emptyFallback;
    }
    const safeCorrect = Math.max(0, Math.min(correctChars, totalCharsTyped));
    return Math.round((safeCorrect / totalCharsTyped) * 100);
  }

  /**
   * Evaluates a single word comparison character-by-character.
   */
  function evaluateWord(expected, entered) {
    const safeExpected = typeof expected === 'string' ? expected : '';
    const safeEntered = typeof entered === 'string' ? entered : '';

    let correctChars = 0;
    let incorrectChars = 0;

    for (let i = 0; i < safeEntered.length; i++) {
      if (i < safeExpected.length && safeEntered[i] === safeExpected[i]) {
        correctChars++;
      } else {
        incorrectChars++;
      }
    }

    return {
      expected: safeExpected,
      entered: safeEntered,
      correctChars,
      incorrectChars,
      isCorrect: safeEntered === safeExpected
    };
  }

  /**
   * Evaluates all submitted words plus a non-empty partially typed active word.
   * Untouched upcoming words are never evaluated or marked incorrect.
   */
  function evaluateTypingSession(expectedWords, submittedInputs, activeIndex, currentInput) {
    let correctChars = 0;
    let incorrectChars = 0;
    const correctWords = [];
    const incorrectWords = [];

    const limit = Math.min(activeIndex, expectedWords.length, submittedInputs.length);
    for (let i = 0; i < limit; i++) {
      const result = evaluateWord(expectedWords[i], submittedInputs[i]);
      correctChars += result.correctChars;
      incorrectChars += result.incorrectChars;
      if (result.isCorrect) {
        correctWords.push(result.expected);
      } else {
        incorrectWords.push({
          expected: result.expected,
          entered: result.entered
        });
      }
    }

    if (
      activeIndex < expectedWords.length &&
      typeof currentInput === 'string' &&
      currentInput.length > 0
    ) {
      const partialResult = evaluateWord(expectedWords[activeIndex], currentInput);
      correctChars += partialResult.correctChars;
      incorrectChars += partialResult.incorrectChars;
      if (partialResult.isCorrect) {
        correctWords.push(partialResult.expected);
      } else {
        incorrectWords.push({
          expected: partialResult.expected,
          entered: partialResult.entered
        });
      }
    }

    const totalCharsTyped = correctChars + incorrectChars;

    return {
      correctChars,
      incorrectChars,
      totalCharsTyped,
      correctWords,
      incorrectWords,
      correctWordCount: correctWords.length,
      incorrectWordCount: incorrectWords.length
    };
  }

  /**
   * Computes complete statistics from evaluated word counts and elapsed time.
   */
  function calculateSessionStats(evaluation, elapsedSeconds, options = {}) {
    const emptyAccuracy = typeof options.emptyAccuracy === 'number' ? options.emptyAccuracy : 100;
    const rawWpm = calculateRawWpm(evaluation.totalCharsTyped, elapsedSeconds);
    const actualWpm = calculateActualWpm(evaluation.correctChars, elapsedSeconds);
    const accuracy = calculateAccuracy(
      evaluation.correctChars,
      evaluation.totalCharsTyped,
      emptyAccuracy
    );

    return {
      rawWpm,
      actualWpm,
      accuracy,
      correctChars: evaluation.correctChars,
      incorrectChars: evaluation.incorrectChars,
      totalCharsTyped: evaluation.totalCharsTyped,
      correctWords: evaluation.correctWords,
      incorrectWords: evaluation.incorrectWords,
      correctWordCount: evaluation.correctWordCount,
      incorrectWordCount: evaluation.incorrectWordCount
    };
  }

  return {
    calculateRawWpm,
    calculateActualWpm,
    calculateAccuracy,
    evaluateWord,
    evaluateTypingSession,
    calculateSessionStats
  };
});
