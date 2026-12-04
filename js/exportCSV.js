(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.Typora = root.Typora || {};
    root.Typora.ExportCSV = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /**
   * Escapes a single CSV field according to RFC 4180.
   */
  function escapeCsvField(value) {
    const str = value === null || value === undefined ? '' : String(value);
    if (/[",\r\n]/.test(str) || str.trim() !== str) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  function formatIncorrectWordSummary(incorrectWords) {
    if (!Array.isArray(incorrectWords) || incorrectWords.length === 0) {
      return '';
    }
    return incorrectWords
      .map((item) => {
        const entered = item && typeof item.entered === 'string' ? item.entered : '';
        const expected = item && typeof item.expected === 'string' ? item.expected : '';
        return entered + ' -> ' + expected;
      })
      .join('; ');
  }

  function formatCorrectWordSummary(correctWords) {
    if (!Array.isArray(correctWords) || correctWords.length === 0) {
      return '';
    }
    return correctWords.join('; ');
  }

  function formatDateForCsv(isoDate) {
    if (!isoDate) return '';
    const d = new Date(isoDate);
    if (Number.isNaN(d.getTime())) return String(isoDate);
    return d.toISOString();
  }

  /**
   * Converts saved test results into a valid RFC 4180 CSV string.
   */
  function buildResultsCsv(results) {
    const headers = [
      'Test ID',
      'Date & Time',
      'Duration (s)',
      'Raw WPM',
      'Actual WPM',
      'Accuracy (%)',
      'Correct Characters',
      'Incorrect Characters',
      'Correct Words',
      'Incorrect Words',
      'Correctly Typed Words',
      'Incorrectly Typed Words'
    ];

    const rows = [headers.map(escapeCsvField).join(',')];
    const list = Array.isArray(results) ? results : [];

    for (let i = 0; i < list.length; i++) {
      const r = list[i] || {};
      const row = [
        r.id || '',
        formatDateForCsv(r.date),
        r.duration ?? 0,
        r.rawWpm ?? 0,
        r.actualWpm ?? 0,
        r.accuracy ?? 0,
        r.correctChars ?? 0,
        r.incorrectChars ?? 0,
        r.correctWordCount ?? (Array.isArray(r.correctWords) ? r.correctWords.length : 0),
        r.incorrectWordCount ?? (Array.isArray(r.incorrectWords) ? r.incorrectWords.length : 0),
        formatCorrectWordSummary(r.correctWords),
        formatIncorrectWordSummary(r.incorrectWords)
      ];
      rows.push(row.map(escapeCsvField).join(','));
    }

    return rows.join('\r\n');
  }

  function downloadCsv(csvContent, filename = 'typing-test-results.csv') {
    if (typeof document === 'undefined' || typeof Blob === 'undefined') {
      return false;
    }

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  }

  function exportResultsToCsv(results, filename = 'typing-test-results.csv') {
    if (!Array.isArray(results) || results.length === 0) {
      return false;
    }
    const csv = buildResultsCsv(results);
    return downloadCsv(csv, filename);
  }

  return {
    escapeCsvField,
    buildResultsCsv,
    downloadCsv,
    exportResultsToCsv
  };
});
