// Runs before the first paint, so the page does not flash the other theme.
// A classic script on purpose: a module would run only after the page is drawn.
try {
  var saved = localStorage.getItem('matlens.theme');
  if (saved === 'light' || saved === 'dark') document.documentElement.dataset.theme = saved;
} catch (e) { /* storage is off: follow the system */ }
