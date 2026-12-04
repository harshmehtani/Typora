(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) {
    root.Typora = root.Typora || {};
    root.Typora.Designs = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const PRESETS = Object.freeze([
    { id: 'midnight', name: 'Midnight', theme: 'dark' },
    { id: 'paper', name: 'Paper', theme: 'light' },
    { id: 'ocean', name: 'Ocean', theme: 'dark' },
    { id: 'forest', name: 'Forest', theme: 'dark' },
    { id: 'rose', name: 'Rose', theme: 'light' },
    { id: 'violet', name: 'Violet', theme: 'dark' }
  ]);

  function getPreset(id) {
    return PRESETS.find((preset) => preset.id === id) || PRESETS[0];
  }

  function apply(rootElement, id) {
    const preset = getPreset(id);
    rootElement.dataset.design = preset.id;
    return preset;
  }

  return { PRESETS, getPreset, apply };
});
